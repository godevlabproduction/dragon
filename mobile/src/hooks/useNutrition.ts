/**
 * useNutrition Hook
 * Track manual meal log entries (nutrition_entries)
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import * as Crypto from 'expo-crypto';
import { supabase } from '../services/supabase';
import { NutritionEntry } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';
import { isOnline, queueOfflineAction, getPendingActions } from '../services/offline';
import { toUserMessage } from '../utils/errors';

export interface NutritionMutationResult {
  success: boolean;
  error?: string;
  /** true when the entry was queued for later sync (no network). */
  offline?: boolean;
}

/** Locally-generated ids for optimistic entries queued while offline. */
export const isOfflineEntryId = (id: string) => id.startsWith('offline_');

export const useNutrition = (date?: string) => {
  const { user } = useAuthContext();
  const [entries, setEntries] = useState<NutritionEntry[]>([]);
  const [totalCalories, setTotalCalories] = useState(0);
  const [macroTotals, setMacroTotals] = useState({ protein: 0, carbs: 0, fat: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const targetDate = date ?? localDateString();

  // Only the newest request may write to the screen: flipping through days
  // quickly must not let a slow answer for another day land on this one.
  const requestRef = useRef(0);
  // Server rows currently shown and the day they belong to.
  const loadedRef = useRef<{ date: string; rows: NutritionEntry[] } | null>(null);

  /** Meals for this day that are saved on the phone and still waiting to be sent. */
  const loadQueued = async (userId: string): Promise<NutritionEntry[]> =>
    (await getPendingActions('meal_log', userId))
      .filter((a) => a.payload.eaten_at === targetDate)
      .map((a) => ({
        created_at: new Date(a.timestamp).toISOString(),
        meal_plan_item_id: null,
        ...a.payload,
        id: `offline_${a.payload.id ?? a.id}`,
      }));

  // Single place that keeps entries + calorie/macro totals in sync.
  const applyEntries = (list: NutritionEntry[]) => {
    setEntries(list);
    setTotalCalories(list.reduce((sum, entry) => sum + entry.calories, 0));
    setMacroTotals(
      list.reduce(
        (acc, e) => ({
          protein: acc.protein + (e.protein_g ?? 0),
          carbs: acc.carbs + (e.carbs_g ?? 0),
          fat: acc.fat + (e.fat_g ?? 0),
        }),
        { protein: 0, carbs: 0, fat: 0 }
      )
    );
  };

  // Memoized so focus-refetch consumers (home cards) get a stable callback.
  const fetchNutritionEntries = useCallback(async () => {
    if (!user) return;
    const request = ++requestRef.current;

    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('nutrition_entries')
        .select('*')
        .eq('user_id', user.id)
        .eq('eaten_at', targetDate)
        .order('created_at', { ascending: true });

      if (fetchError) throw fetchError;

      const rows: NutritionEntry[] = data || [];
      const queued = (await loadQueued(user.id)).filter(
        (q) => !rows.some((row) => `offline_${row.id}` === q.id)
      );
      if (request !== requestRef.current) return;
      loadedRef.current = { date: targetDate, rows };
      applyEntries([...rows, ...queued]);
    } catch (err: any) {
      console.error('❌ Error fetching nutrition entries:', err);
      const queued = await loadQueued(user.id);
      if (request !== requestRef.current) return;
      const known = loadedRef.current?.date === targetDate ? loadedRef.current.rows : [];
      applyEntries([...known, ...queued]);
      if (known.length + queued.length === 0) setError(toUserMessage(err));
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, targetDate]);

  useEffect(() => {
    if (user) {
      fetchNutritionEntries();
    }
  }, [user, fetchNutritionEntries]);

  const addEntry = async (input: {
    name: string;
    calories: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
  }): Promise<NutritionMutationResult> => {
    if (!user) return { success: false, error: 'Not authenticated' };

    const payload = {
      // Made on the device so sending the same meal twice can't double it.
      id: Crypto.randomUUID(),
      user_id: user.id,
      eaten_at: targetDate,
      name: input.name,
      calories: input.calories,
      protein_g: input.protein_g ?? null,
      carbs_g: input.carbs_g ?? null,
      fat_g: input.fat_g ?? null,
    };

    try {
      const { error: insertError } = await supabase.from('nutrition_entries').insert(payload);

      if (insertError) throw insertError;

      await fetchNutritionEntries();
      return { success: true };
    } catch (err: any) {
      console.error('❌ Error adding nutrition entry:', err);

      // No network: queue the insert for later sync and show the entry
      // optimistically so the diary/totals reflect it right away.
      const online = await isOnline().catch(() => true);
      if (!online) {
        try {
          await queueOfflineAction('meal_log', payload);
        } catch {
          return { success: false, error: toUserMessage(err) };
        }
        const optimistic: NutritionEntry = {
          created_at: new Date().toISOString(),
          meal_plan_item_id: null,
          ...payload,
          id: `offline_${payload.id}`,
        };
        applyEntries([...entries, optimistic]);
        return { success: true, offline: true };
      }

      return { success: false, error: toUserMessage(err) };
    }
  };

  const updateEntry = async (
    id: string,
    input: {
      name: string;
      calories: number;
      protein_g: number | null;
      carbs_g: number | null;
      fat_g: number | null;
    }
  ): Promise<NutritionMutationResult> => {
    if (!user) return { success: false, error: 'Not authenticated' };

    try {
      const { error: updateError } = await supabase
        .from('nutrition_entries')
        .update({
          name: input.name,
          calories: input.calories,
          protein_g: input.protein_g,
          carbs_g: input.carbs_g,
          fat_g: input.fat_g,
        })
        .eq('id', id)
        .eq('user_id', user.id);

      if (updateError) throw updateError;

      await fetchNutritionEntries();
      return { success: true };
    } catch (err: any) {
      console.error('❌ Error updating nutrition entry:', err);
      return { success: false, error: toUserMessage(err) };
    }
  };

  const deleteEntry = async (id: string): Promise<NutritionMutationResult> => {
    if (!user) return { success: false, error: 'Not authenticated' };

    try {
      const { error: deleteError } = await supabase
        .from('nutrition_entries')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);

      if (deleteError) throw deleteError;

      await fetchNutritionEntries();
      return { success: true };
    } catch (err: any) {
      console.error('❌ Error deleting nutrition entry:', err);
      return { success: false, error: toUserMessage(err) };
    }
  };

  const getRecentMeals = async (): Promise<NutritionEntry[]> => {
    if (!user) return [];

    try {
      const fromDate = (() => {
        const d = new Date();
        d.setDate(d.getDate() - 14);
        return localDateString(d);
      })();

      const { data, error: fetchError } = await supabase
        .from('nutrition_entries')
        .select('*')
        .eq('user_id', user.id)
        .gte('eaten_at', fromDate)
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;

      const seen = new Set<string>();
      const distinct: NutritionEntry[] = [];
      for (const entry of data || []) {
        const key = entry.name.trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        distinct.push(entry);
        if (distinct.length >= 6) break;
      }

      return distinct;
    } catch (err: any) {
      console.error('❌ Error fetching recent meals:', err);
      return [];
    }
  };

  return {
    entries,
    totalCalories,
    totals: macroTotals,
    loading,
    error,
    addEntry,
    updateEntry,
    deleteEntry,
    getRecentMeals,
    refetch: fetchNutritionEntries,
  };
};
