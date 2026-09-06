/**
 * useFoods Hook
 * Debounced search over the `foods` reference table (name_mk ilike).
 */

import { useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase';
import { Food } from '../types/database';
import { toUserMessage } from '../utils/errors';

export const useFoods = () => {
  const [results, setResults] = useState<Food[]>([]);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const search = (q: string) => {
    if (timer.current) clearTimeout(timer.current);
    const query = q.trim();
    if (query.length < 2) {
      setResults([]);
      return;
    }
    timer.current = setTimeout(async () => {
      setLoading(true);
      const { data } = await supabase
        .from('foods')
        .select('*')
        .ilike('name_mk', `%${query}%`)
        .order('name_mk')
        .limit(15);
      setResults(data ?? []);
      setLoading(false);
    }, 250);
  };

  return { results, search, loading };
};

export interface FoodInput {
  name_mk: string;
  category: string;
  kcal_per_100: number;
  protein_per_100: number;
  carbs_per_100: number;
  fat_per_100: number;
}

/** Quick-create a one-off ingredient (e.g. from the meal-template builder's
 * "add as new ingredient" flow) · category defaults to "друго" there since
 * the trainer isn't asked to classify it. */
export const createFood = async (
  input: FoodInput,
  createdBy: string
): Promise<{ success: boolean; error?: string; food?: Food }> => {
  const { data, error } = await supabase
    .from('foods')
    .insert({
      name_mk: input.name_mk.trim(),
      category: input.category.trim(),
      kcal_per_100: input.kcal_per_100,
      protein_per_100: input.protein_per_100,
      carbs_per_100: input.carbs_per_100,
      fat_per_100: input.fat_per_100,
      created_by: createdBy,
    })
    .select()
    .single();
  if (error) return { success: false, error: toUserMessage(error) };
  return { success: true, food: data as Food };
};
