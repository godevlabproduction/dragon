/**
 * useUserGoals · custom personal goals (user_goals table, RLS: own rows).
 * Simple manual tracking: title + target + period (weekly/monthly) with a
 * progress counter the user bumps by hand (+1) or edits via the sheet.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { toUserMessage } from '../utils/errors';

export type UserGoalPeriod = 'weekly' | 'monthly';

export interface UserGoal {
  id: string;
  user_id: string;
  title: string;
  period: UserGoalPeriod;
  target: number;
  progress: number;
  created_at: string;
}

export interface UserGoalMutationResult {
  success: boolean;
  error?: string;
}

export const useUserGoals = () => {
  const { user } = useAuthContext();
  const [goals, setGoals] = useState<UserGoal[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('user_goals')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });
    if (!error) setGoals((data as UserGoal[]) ?? []);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const addGoal = async (input: {
    title: string;
    target: number;
    period: UserGoalPeriod;
  }): Promise<UserGoalMutationResult> => {
    if (!user) return { success: false, error: 'Не сте најавени.' };
    const { data, error } = await supabase
      .from('user_goals')
      .insert({
        user_id: user.id,
        title: input.title,
        target: input.target,
        period: input.period,
        progress: 0,
      })
      .select()
      .single();
    if (error || !data) return { success: false, error: error?.message };
    setGoals(prev => [...prev, data as UserGoal]);
    return { success: true };
  };

  const updateGoal = async (
    id: string,
    patch: Partial<Pick<UserGoal, 'title' | 'target' | 'period' | 'progress'>>
  ): Promise<UserGoalMutationResult> => {
    if (!user) return { success: false, error: 'Не сте најавени.' };
    const { data, error } = await supabase
      .from('user_goals')
      .update(patch)
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();
    if (error || !data) return { success: false, error: error?.message };
    setGoals(prev => prev.map(g => (g.id === id ? (data as UserGoal) : g)));
    return { success: true };
  };

  /** Bump progress by +1 (optimistic, reverted on failure). */
  const incrementGoal = async (goal: UserGoal): Promise<UserGoalMutationResult> => {
    if (!user) return { success: false, error: 'Не сте најавени.' };
    const next = goal.progress + 1;
    setGoals(prev => prev.map(g => (g.id === goal.id ? { ...g, progress: next } : g)));
    const { error } = await supabase
      .from('user_goals')
      .update({ progress: next })
      .eq('id', goal.id)
      .eq('user_id', user.id);
    if (error) {
      setGoals(prev =>
        prev.map(g => (g.id === goal.id ? { ...g, progress: goal.progress } : g))
      );
      return { success: false, error: toUserMessage(error) };
    }
    return { success: true };
  };

  const deleteGoal = async (id: string): Promise<UserGoalMutationResult> => {
    if (!user) return { success: false, error: 'Не сте најавени.' };
    const { error } = await supabase
      .from('user_goals')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);
    if (error) return { success: false, error: toUserMessage(error) };
    setGoals(prev => prev.filter(g => g.id !== id));
    return { success: true };
  };

  return { goals, loading, refetch, addGoal, updateGoal, incrementGoal, deleteGoal };
};

export default useUserGoals;
