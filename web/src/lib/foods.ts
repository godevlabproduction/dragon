/**
 * foods.ts · search + CRUD over the `foods` reference table.
 *
 * `foods` holds per-100g macros used to auto-compute a meal's calories/macros
 * from grams. Trainers can add custom foods (created_by = coach id); the seed
 * catalogue has created_by = null. Search is a name_mk ilike, mirroring the
 * mobile useFoods hook.
 */

import { supabase } from '../services/supabase';
import { toUserMessage } from './errors';

export interface Food {
  id: string;
  name_mk: string;
  category: string;
  kcal_per_100: number;
  protein_per_100: number;
  carbs_per_100: number;
  fat_per_100: number;
  created_by: string | null;
  created_at: string;
}

interface MutationResult {
  success: boolean;
  error?: string;
}

/** Debounce-free name_mk ilike search (≤ limit rows). Empty query → []. */
export async function searchFoods(query: string, limit = 20): Promise<Food[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const { data } = await supabase
    .from('foods')
    .select('id, name_mk, category, kcal_per_100, protein_per_100, carbs_per_100, fat_per_100, created_by, created_at')
    .ilike('name_mk', `%${q}%`)
    .order('name_mk')
    .limit(limit);
  return (data ?? []) as Food[];
}

/** Full catalogue (or the trainer's own foods first). Used by the Foods manager. */
export async function listFoods(): Promise<Food[]> {
  const { data } = await supabase.from('foods').select('id, name_mk, category, kcal_per_100, protein_per_100, carbs_per_100, fat_per_100, created_by, created_at').order('name_mk');
  return (data ?? []) as Food[];
}

export interface FoodInput {
  name_mk: string;
  category: string;
  kcal_per_100: number;
  protein_per_100: number;
  carbs_per_100: number;
  fat_per_100: number;
}

export async function createFood(
  input: FoodInput,
  createdBy: string,
): Promise<MutationResult & { food?: Food }> {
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
}

export async function updateFood(id: string, patch: FoodInput): Promise<MutationResult> {
  const { error } = await supabase
    .from('foods')
    .update({
      name_mk: patch.name_mk.trim(),
      category: patch.category.trim(),
      kcal_per_100: patch.kcal_per_100,
      protein_per_100: patch.protein_per_100,
      carbs_per_100: patch.carbs_per_100,
      fat_per_100: patch.fat_per_100,
    })
    .eq('id', id);
  return { success: !error, error: toUserMessage(error) };
}

export async function deleteFood(id: string): Promise<MutationResult> {
  const { error } = await supabase.from('foods').delete().eq('id', id);
  return { success: !error, error: toUserMessage(error) };
}
