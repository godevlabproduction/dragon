/**
 * useWeeklyPlan Hook
 * Fetch current week's workout plan
 */

import { useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { WeeklyPlanWithDays } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { startOfWeek, addWeeks } from 'date-fns';

/**
 * @param weekOffset 0 = current week, negative = past weeks, positive = future weeks.
 *   Defaults to 0 so existing callers (e.g. HomeScreen) keep fetching the current week.
 */
export const useWeeklyPlan = (weekOffset: number = 0) => {
  const { user } = useAuthContext();
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyPlanWithDays | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchWeeklyPlan();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, weekOffset]);

  const fetchWeeklyPlan = async () => {
    if (!user) return;

    try {
      setLoading(true);
      setError(null);

      // Get target week dates (Monday of current week + offset)
      const today = new Date();
      const targetDate = addWeeks(today, weekOffset);
      const weekStart = startOfWeek(targetDate, { weekStartsOn: 1 }); // Monday

      // Fetch weekly plan for the target week
      const { data, error: fetchError } = await supabase
        .from('weekly_plans')
        .select(`
          *,
          workout_days (
            *,
            workout:workouts (
              *,
              workout_exercises (
                *,
                exercise:exercises (*)
              )
            )
          )
        `)
        .eq('user_id', user.id)
        .eq('start_date', weekStart.toISOString().split('T')[0])
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (fetchError && fetchError.code !== 'PGRST116') {
        // PGRST116 = not found
        throw fetchError;
      }

      setWeeklyPlan(data || null);
    } catch (err: any) {
      console.error('❌ Error fetching weekly plan:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return {
    weeklyPlan,
    loading,
    error,
    refetch: fetchWeeklyPlan,
  };
};
