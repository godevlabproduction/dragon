import { useEffect, useState } from 'react';
import { differenceInMinutes } from 'date-fns';
import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import type { WorkoutLog } from '../types/database';
import { toUserMessage } from '../utils/errors';

// Partial row: only the columns the stats query selects
interface WorkoutLogWithWorkout
  extends Pick<WorkoutLog, 'id' | 'started_at' | 'completed_at' | 'created_at'> {
  workout?: {
    estimated_duration_minutes: number | null;
  } | null;
}

export interface WorkoutStats {
  sessions: number;
  totalMinutes: number;
  avgMinutes: number;
  distanceKm: number;
  pace: string;
  calories: number;
  latestDuration: number;
  totalSets: number;
}

const minutesToPace = (minPerKm: number): string => {
  if (!minPerKm || !Number.isFinite(minPerKm)) return '--';
  const minutes = Math.floor(minPerKm);
  const seconds = Math.round((minPerKm - minutes) * 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

export const useWorkoutStats = () => {
  const { user } = useAuthContext();
  const [stats, setStats] = useState<WorkoutStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = async () => {
    if (!user) return;
    setLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('workout_logs')
        .select('id, started_at, completed_at, created_at, workout:workouts(estimated_duration_minutes)')
        .eq('user_id', user.id)
        .order('started_at', { ascending: false });

      if (fetchError) throw fetchError;

      const logs = (data || []) as unknown as WorkoutLogWithWorkout[];
      if (!logs.length) {
        setStats({
          sessions: 0,
          totalMinutes: 0,
          avgMinutes: 0,
          distanceKm: 0,
          pace: '--',
          calories: 0,
          latestDuration: 0,
          totalSets: 0,
        });
        return;
      }

      const durations = logs.map(log => {
        if (log.started_at && log.completed_at) {
          return Math.max(
            0,
            differenceInMinutes(new Date(log.completed_at), new Date(log.started_at))
          );
        }
        return log.workout?.estimated_duration_minutes || 30;
      });

      const totalMinutes = durations.reduce((sum, minutes) => sum + minutes, 0);
      const sessions = durations.length;
      const avgMinutes = sessions ? totalMinutes / sessions : 0;
      const distanceKm = totalMinutes / 6; // assume 6 min/km pace
      const pace = minutesToPace(distanceKm ? totalMinutes / distanceKm : 0);
      const calories = Math.round(totalMinutes * 8.5); // MET approximation

      // Total completed sets across every logged exercise.
      let totalSets = 0;
      const logIds = logs.map(log => log.id);
      if (logIds.length) {
        const { data: exerciseLogs, error: exerciseError } = await supabase
          .from('workout_log_exercises')
          .select('sets_completed')
          .in('workout_log_id', logIds);

        if (exerciseError) throw exerciseError;

        totalSets = (exerciseLogs || []).reduce((sum, row: any) => {
          const sets = Array.isArray(row.sets_completed) ? row.sets_completed : [];
          return sum + sets.length;
        }, 0);
      }

      setStats({
        sessions,
        totalMinutes,
        avgMinutes,
        distanceKm,
        pace,
        calories,
        latestDuration: durations[0] || 0,
        totalSets,
      });
    } catch (err: any) {
      setError(toUserMessage(err, 'Неуспешно вчитување на статистика'));
      setStats(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchStats();
    }
  }, [user?.id]);

  return {
    stats,
    loading,
    error,
    refetch: fetchStats,
  };
};
