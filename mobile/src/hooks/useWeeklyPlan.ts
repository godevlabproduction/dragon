/**
 * useWeeklyPlan Hook
 * Fetch current week's workout plan
 */

import { useState, useEffect, useRef } from 'react';
import { supabase } from '../services/supabase';
import { WeeklyPlanWithDays } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { startOfWeek, addWeeks } from 'date-fns';
import { localDateString } from '../utils/formatters';
import { toUserMessage } from '../utils/errors';
import { syncWorkoutReminders } from '../services/notifications';

/**
 * @param weekOffset 0 = current week, negative = past weeks, positive = future weeks.
 *   Defaults to 0 so existing callers (e.g. HomeScreen) keep fetching the current week.
 */
export const useWeeklyPlan = (weekOffset: number = 0) => {
  const { user } = useAuthContext();
  /** Every program currently assigned for the target week · a client can
   * have several concurrent plans now. */
  const [weeklyPlans, setWeeklyPlans] = useState<WeeklyPlanWithDays[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Only the newest request may write · switching weeks quickly must not show
  // one week's workouts under another week's dates.
  const requestRef = useRef(0);

  useEffect(() => {
    if (user) {
      fetchWeeklyPlan();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, weekOffset]);

  const fetchWeeklyPlan = async () => {
    if (!user) return;
    const request = ++requestRef.current;

    try {
      setLoading(true);
      setError(null);

      // Get target week dates (Monday of current week + offset)
      const today = new Date();
      const targetDate = addWeeks(today, weekOffset);
      const weekStart = startOfWeek(targetDate, { weekStartsOn: 1 }); // Monday

      // Fetch every weekly plan for the target week (one per assigned program)
      const { data, error: fetchError } = await supabase
        .from('weekly_plans')
        .select(`
          *,
          program:programs (name),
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
        .eq('start_date', localDateString(weekStart))
        .order('created_at', { ascending: false });

      if (request !== requestRef.current) return;
      if (fetchError) {
        throw fetchError;
      }

      setWeeklyPlans(data || []);
      // A moved workout or a newly activated plan changes the rest days.
      if (weekOffset === 0) void syncWorkoutReminders(user.id, data || []);
    } catch (err: any) {
      if (request !== requestRef.current) return;
      console.error('❌ Error fetching weekly plan:', err);
      setError(toUserMessage(err));
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  };

  return {
    /** First assigned plan · kept for callers (e.g. the home workout card)
     * that only ever show a single "today's workout" regardless of how
     * many programs are running. */
    weeklyPlan: weeklyPlans[0] ?? null,
    weeklyPlans,
    loading,
    error,
    refetch: fetchWeeklyPlan,
  };
};
