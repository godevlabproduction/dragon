/**
 * mealTemplates.ts · CRUD over `meal_templates`, the coach's reusable
 * "whole meals" library.
 *
 * A template is a named dish composed from ingredient `foods` (each with grams
 * and its own computed macros). Totals are stored alongside so a template can
 * be listed and dragged into a plan cheaply; `components` preserves the
 * breakdown for later editing. Owned per-coach (RLS on created_by).
 */

import { supabase } from '../services/supabase';
import { toUserMessage } from './errors';

export interface MealComponent {
  food_id: string | null; // null = a one-off ingredient not in the foods table
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface MealTemplate {
  id: string;
  created_by: string;
  name: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  components: MealComponent[];
  prep_notes: string | null;
  image_url: string | null;
  /** Freeform label ("Пред тренинг" etc.) grouping the client-facing Food
   * tab's library into sub-sections. See migrations/023_personal_recipes.sql. */
  category: string | null;
  created_at: string;
}

export interface MealTemplateInput {
  name: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  components: MealComponent[];
  prep_notes: string | null;
  image_url: string | null;
  category?: string | null;
}

interface MutationResult {
  success: boolean;
  error?: string;
}

export async function listMealTemplates(): Promise<MealTemplate[]> {
  const { data } = await supabase
    .from('meal_templates')
    .select('id, created_by, name, calories, protein_g, carbs_g, fat_g, components, prep_notes, image_url, category, created_at, updated_at')
    .order('name');
  return (data ?? []) as MealTemplate[];
}

export async function createMealTemplate(
  input: MealTemplateInput,
  createdBy: string,
): Promise<MutationResult & { meal?: MealTemplate }> {
  const { data, error } = await supabase
    .from('meal_templates')
    .insert({
      created_by: createdBy,
      name: input.name.trim(),
      calories: input.calories,
      protein_g: input.protein_g,
      carbs_g: input.carbs_g,
      fat_g: input.fat_g,
      components: input.components,
      prep_notes: input.prep_notes,
      image_url: input.image_url,
      category: input.category?.trim() || null,
    })
    .select()
    .single();
  if (error) return { success: false, error: toUserMessage(error) };
  return { success: true, meal: data as MealTemplate };
}

export async function updateMealTemplate(
  id: string,
  patch: MealTemplateInput,
): Promise<MutationResult> {
  const { error } = await supabase
    .from('meal_templates')
    .update({
      name: patch.name.trim(),
      calories: patch.calories,
      protein_g: patch.protein_g,
      carbs_g: patch.carbs_g,
      fat_g: patch.fat_g,
      components: patch.components,
      prep_notes: patch.prep_notes,
      image_url: patch.image_url,
      category: patch.category?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  return { success: !error, error: toUserMessage(error) };
}

export async function deleteMealTemplate(id: string): Promise<MutationResult> {
  const { error } = await supabase.from('meal_templates').delete().eq('id', id);
  return { success: !error, error: toUserMessage(error) };
}
