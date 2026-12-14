/**
 * useExerciseHistory / usePrs
 *
 * Strength history + personal records, backed by the `get_exercise_history`
 * and `get_prs` SECURITY INVOKER RPCs (RLS-scoped to the caller unless
 * p_user_id is passed, e.g. a trainer viewing a client).
 *
 * Numerics note: supabase-js can return Postgres NUMERIC columns as strings
 * in RPC results, so every numeric field is coerced with Number() when
 * mapping rows · the raw RPC row shape is treated as untyped.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { ExerciseHistoryPoint, PrRecord } from '../types/database';

export const useExerciseHistory = (exerciseId: string, userId?: string) => {
  const [history, setHistory] = useState<ExerciseHistoryPoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase.rpc('get_exercise_history', {
          p_exercise_id: exerciseId,
          p_user_id: userId ?? null,
        });
        if (error) throw error;

        const mapped: ExerciseHistoryPoint[] = (data ?? []).map((row: any) => ({
          logged_at: row.logged_at,
          top_weight_kg: Number(row.top_weight_kg),
          top_reps: Number(row.top_reps),
        }));

        if (!cancelled) setHistory(mapped);
      } catch (err) {
        console.error('❌ Error fetching exercise history:', err);
        if (!cancelled) setHistory([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [exerciseId, userId]);

  const best = history.reduce<ExerciseHistoryPoint | null>(
    (acc, p) =>
      !acc ||
      p.top_weight_kg > acc.top_weight_kg ||
      (p.top_weight_kg === acc.top_weight_kg && p.top_reps > acc.top_reps)
        ? p
        : acc,
    null
  );

  return { history, best, loading };
};

export const usePrs = (userId?: string) => {
  const [prs, setPrs] = useState<PrRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const refetch = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const { data, error } = await supabase.rpc('get_prs', { p_user_id: userId ?? null });
      if (error) throw error;

      const mapped: PrRecord[] = (data ?? []).map((row: any) => ({
        exercise_id: row.exercise_id,
        exercise_name: row.exercise_name,
        best_weight_kg: Number(row.best_weight_kg),
        best_reps: Number(row.best_reps),
        achieved_at: row.achieved_at,
      }));

      setPrs(mapped);
    } catch (err) {
      console.error('❌ Error fetching PRs:', err);
      // Keep the records already shown · a failed refresh is not "no records".
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { prs, loading, failed, refetch };
};
