/**
 * useNutrition Hook
 * Track manual meal log entries (nutrition_entries)
 */

import { useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { NutritionEntry } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';

export const useNutrition = (date?: string) => {
  const { user } = useAuthContext();
  const [entries, setEntries] = useState<NutritionEntry[]>([]);
  const [totalCalories, setTotalCalories] = useState(0);
  const [macroTotals, setMacroTotals] = useState({ protein: 0, carbs: 0, fat: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const targetDate = date ?? localDateString();

  useEffect(() => {
    if (user) {
      fetchNutritionEntries();
    }
  }, [user, date]);

  const fetchNutritionEntries = async () => {
    if (!user) return;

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

      setEntries(data || []);
      setTotalCalories((data || []).reduce((sum, entry) => sum + entry.calories, 0));
      setMacroTotals(
        (data || []).reduce(
          (acc, e) => ({
            protein: acc.protein + (e.protein_g ?? 0),
            carbs: acc.carbs + (e.carbs_g ?? 0),
            fat: acc.fat + (e.fat_g ?? 0),
          }),
          { protein: 0, carbs: 0, fat: 0 }
        )
      );
    } catch (err: any) {
      console.error('❌ Error fetching nutrition entries:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const addEntry = async (input: {
    name: string;
    calories: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
  }) => {
    if (!user) return { success: false, error: 'Not authenticated' };

    try {
      const { error: insertError } = await supabase.from('nutrition_entries').insert({
        user_id: user.id,
        eaten_at: targetDate,
        name: input.name,
        calories: input.calories,
        protein_g: input.protein_g,
        carbs_g: input.carbs_g,
        fat_g: input.fat_g,
      });

      if (insertError) throw insertError;

      await fetchNutritionEntries();
      return { success: true };
    } catch (err: any) {
      console.error('❌ Error adding nutrition entry:', err);
      return { success: false, error: err.message };
    }
  };

  const deleteEntry = async (id: string) => {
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
      return { success: false, error: err.message };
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
    deleteEntry,
    getRecentMeals,
    refetch: fetchNutritionEntries,
  };
};
