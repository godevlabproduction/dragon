/**
 * workoutDays.ts · move a workout to another day of the same week.
 */

import { supabase } from './supabase';

interface DaySlot {
  id: string;
  workout_id?: string | null;
  is_rest_day: boolean;
}

const writeDay = (id: string, content: DaySlot) =>
  supabase
    .from('workout_days')
    .update({ workout_id: content.workout_id ?? null, is_rest_day: content.is_rest_day })
    .eq('id', id);

/**
 * Swap the content of two days. The moved workout is written to its new day
 * first and the target is put back if the second write fails, so a dropped
 * connection can't make a workout disappear from the week.
 */
export const swapWorkoutDays = async (from: DaySlot, to: DaySlot): Promise<void> => {
  const { error: targetError } = await writeDay(to.id, from);
  if (targetError) throw targetError;

  const { error: sourceError } = await writeDay(from.id, to);
  if (sourceError) {
    await writeDay(to.id, to);
    throw sourceError;
  }
};
