/**
 * useMealTemplates Hook
 *
 * Trainer-side CRUD over `meal_templates`, the coach's reusable "whole
 * meals" library — same table the web Meals screen reads/writes. Owned
 * per-coach (RLS: created_by = auth.uid()).
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { MealTemplate, MealComponent } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { toUserMessage } from '../utils/errors';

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

export const useMealTemplates = () => {
  const { user } = useAuthContext();
  const [templates, setTemplates] = useState<MealTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('meal_templates').select('*').order('name');
    if (data) setTemplates(data as MealTemplate[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const createTemplate = async (input: MealTemplateInput) => {
    if (!user) return { success: false, error: 'Не сте најавени.' };
    const { data, error } = await supabase
      .from('meal_templates')
      .insert({
        created_by: user.id,
        name: input.name.trim(),
        calories: input.calories,
        protein_g: input.protein_g,
        carbs_g: input.carbs_g,
        fat_g: input.fat_g,
        components: input.components,
        prep_notes: input.prep_notes,
        image_url: input.image_url,
        category: input.category ?? null,
      })
      .select()
      .single();
    if (error) return { success: false, error: toUserMessage(error) };
    await refetch();
    return { success: true, template: data as MealTemplate };
  };

  const updateTemplate = async (id: string, patch: MealTemplateInput) => {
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
        category: patch.category ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
    if (error) return { success: false, error: toUserMessage(error) };
    await refetch();
    return { success: true };
  };

  const deleteTemplate = async (id: string) => {
    const { error } = await supabase.from('meal_templates').delete().eq('id', id);
    if (error) return { success: false, error: toUserMessage(error) };
    setTemplates(prev => prev.filter(t => t.id !== id));
    return { success: true };
  };

  return { templates, loading, refetch, createTemplate, updateTemplate, deleteTemplate };
};

export default useMealTemplates;
