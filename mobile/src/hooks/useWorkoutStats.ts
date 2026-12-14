import { useCallback, useEffect, useState } from 'react';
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
  exercises?: { sets_completed: unknown }[] | null;
}

// The API returns at most 1000 rows per request, so longer histories are read
// in pages. Sets come nested under their workout: a separate lookup by every
// workout id stops working once the list of ids no longer fits in the URL.
const PAGE = 1000;

const fetchAllLogs = async (userId: string): Promise<WorkoutLogWithWorkout[]> => {
  const all: WorkoutLogWithWorkout[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('workout_logs')
      .select(
        'id, started_at, completed_at, created_at, workout:workouts(estimated_duration_minutes), exercises:workout_log_exercises(sets_completed)'
      )
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      // Tie-breaker, so a row can't repeat or go missing between pages.
      .order('id', { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    const page = (data || []) as unknown as WorkoutLogWithWorkout[];
    all.push(...page);
    if (page.length < PAGE) return all;
  }
};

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

  const userId = user?.id;

  // Resolves to false when the fetch failed; the last known numbers stay.
  const fetchStats = useCallback(async (): Promise<boolean> => {
    if (!userId) return true;
    setLoading(true);
    setError(null);

    try {
      const logs = await fetchAllLogs(userId);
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
        return true;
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
      const totalSets = logs
        .flatMap(log => log.exercises ?? [])
        .reduce(
          (sum, row) => sum + (Array.isArray(row.sets_completed) ? row.sets_completed.length : 0),
          0
        );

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
      return true;
    } catch (err: any) {
      setError(toUserMessage(err, 'Неуспешно вчитување на статистика'));
      return false;
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return {
    stats,
    loading,
    error,
    refetch: fetchStats,
  };
};
