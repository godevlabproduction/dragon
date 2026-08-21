/**
 * useNutritionWeek Hook
 * Last 7 local calendar days of nutrition totals, zero-filled for days
 * with no entries · powers the "Оваа недела" weekly bars.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';

export interface DayTotals { date: string; calories: number; protein: number; carbs: number; fat: number }

export const useNutritionWeek = () => {
  const { user } = useAuthContext();
  const [days, setDays] = useState<DayTotals[]>([]);
  const [loading, setLoading] = useState(true);

  // Returns false when the fetch failed (offline, RLS, ...) so callers can
  // surface feedback; previous bars are kept instead of zero-filling.
  const refetch = useCallback(async (): Promise<boolean> => {
    if (!user) return true;
    const dates: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      dates.push(localDateString(d));
    }
    const { data, error } = await supabase
      .from('nutrition_entries')
      .select('eaten_at, calories, protein_g, carbs_g, fat_g')
      .eq('user_id', user.id)
      .gte('eaten_at', dates[0]);
    if (error) {
      console.error('❌ Error fetching nutrition week:', error);
      setLoading(false);
      return false;
    }
    const byDate = new Map(dates.map((dt) => [dt, { date: dt, calories: 0, protein: 0, carbs: 0, fat: 0 }]));
    (data ?? []).forEach((e) => {
      const day = byDate.get(e.eaten_at);
      if (!day) return;
      day.calories += e.calories;
      day.protein += e.protein_g ?? 0;
      day.carbs += e.carbs_g ?? 0;
      day.fat += e.fat_g ?? 0;
    });
    setDays([...byDate.values()]);
    setLoading(false);
    return true;
  }, [user]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { days, loading, refetch };
};
