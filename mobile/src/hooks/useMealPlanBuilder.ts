/**
 * useMealPlanBuilder Hook
 *
 * Trainer-side CRUD over meal_plans / meal_plan_items / meal_plan_assignments.
 * Trainer RLS covers all writes. assign() deactivates any existing active
 * assignment for the user before inserting the new one · a partial unique
 * index enforces exactly one active assignment per user, so insert-before-
 * deactivate would violate it.
 */

import { useCallback, useEffect, useState } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from '../services/supabase';
import { MealComponent, MealPlan, MealPlanItem, MealSlot } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';
import { toUserMessage } from '../utils/errors';

const MEAL_IMAGES_BUCKET = 'meal-images';

/** Upload a meal photo picked by the trainer · same streaming-upload
 * pattern as feed images (RN's fetch() can't reliably send Blob bodies). */
export const uploadMealImage = async (
  trainerId: string,
  uri: string,
  mimeType?: string
): Promise<string> => {
  const mime = mimeType || 'image/jpeg';
  const ext = mime.includes('png') ? 'png' : 'jpg';
  const path = `${trainerId}/${Date.now()}.${ext}`;
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Не сте најавени.');
  const endpoint = `${SUPABASE_URL}/storage/v1/object/${MEAL_IMAGES_BUCKET}/${path}`;
  const task = FileSystem.createUploadTask(
    endpoint,
    uri,
    {
      httpMethod: 'POST',
      uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY, 'Content-Type': mime, 'x-upsert': 'false' },
    }
  );
  const up = await task.uploadAsync();
  if (!up || up.status < 200 || up.status >= 300) throw new Error(`Прикачувањето не успеа (${up?.status ?? 0}).`);
  const { data } = supabase.storage.from(MEAL_IMAGES_BUCKET).getPublicUrl(path);
  return data.publicUrl;
};

export const useMealPlanBuilder = () => {
  const { user } = useAuthContext();
  const [plans, setPlans] = useState<MealPlan[]>([]);
  const [items, setItems] = useState<MealPlanItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    setLoading(true);
    const [{ data: planRows }, { data: itemRows }] = await Promise.all([
      supabase.from('meal_plans').select('*').order('created_at', { ascending: false }),
      supabase.from('meal_plan_items').select('*').order('weekday').order('sort_order'),
    ]);
    setPlans(planRows ?? []);
    setItems(itemRows ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { refetch(); }, [refetch]);

  const itemsFor = (planId: string) => items.filter((i) => i.plan_id === planId);

  const createPlan = async (name: string) => {
    if (!user) return { success: false };
    const { error } = await supabase.from('meal_plans').insert({ name, created_by: user.id });
    if (!error) await refetch();
    return { success: !error, error: error?.message };
  };

  const deletePlan = async (id: string) => {
    const { error } = await supabase.from('meal_plans').delete().eq('id', id);
    if (!error) await refetch();
    return { success: !error };
  };

  const addItem = async (input: {
    plan_id: string; weekday: number; slot: MealSlot; name: string;
    calories?: number | null; protein_g?: number | null; carbs_g?: number | null; fat_g?: number | null; notes?: string;
    prep_notes?: string | null; image_url?: string | null; components?: MealComponent[];
  }) => {
    const sort_order = itemsFor(input.plan_id).filter(
      (i) => i.weekday === input.weekday && i.slot === input.slot
    ).length;
    // calories is NOT NULL DEFAULT 0 in the DB · a name-only meal stores 0.
    // protein_g/carbs_g/fat_g are nullable, so undefined is left absent.
    const { error } = await supabase.from('meal_plan_items').insert({
      ...input,
      calories: input.calories ?? 0,
      sort_order,
    });
    if (!error) await refetch();
    return { success: !error, error: error?.message };
  };

  const updateItem = async (id: string, patch: Partial<MealPlanItem>) => {
    const { error } = await supabase.from('meal_plan_items').update(patch).eq('id', id);
    if (!error) await refetch();
    return { success: !error };
  };

  const deleteItem = async (id: string) => {
    const { error } = await supabase.from('meal_plan_items').delete().eq('id', id);
    if (!error) await refetch();
    return { success: !error };
  };

  const copyDay = async (planId: string, fromWeekday: number, toWeekday: number) => {
    const source = itemsFor(planId).filter((i) => i.weekday === fromWeekday);
    await supabase.from('meal_plan_items').delete().eq('plan_id', planId).eq('weekday', toWeekday);
    if (source.length) {
      const { error } = await supabase.from('meal_plan_items').insert(
        source.map(({ id, created_at, ...rest }) => ({ ...rest, weekday: toWeekday }))
      );
      if (error) {
        // The delete above already emptied the target day server-side;
        // refetch so the UI doesn't keep showing the stale items.
        await refetch();
        return { success: false, error: toUserMessage(error) };
      }
    }
    await refetch();
    return { success: true };
  };

  /** Deep-copy a plan and all its items into a brand-new plan owned by the trainer. */
  const duplicatePlan = async (planId: string, name?: string) => {
    if (!user) return { success: false, error: 'Не сте најавени.' };
    const source = plans.find((p) => p.id === planId);
    const newName = name?.trim() || `${source?.name ?? 'План'} (копија)`;
    const { data: created, error: createError } = await supabase
      .from('meal_plans')
      .insert({ name: newName, created_by: user.id })
      .select('id')
      .single();
    if (createError || !created) {
      return { success: false, error: createError?.message ?? 'Не успеа копирањето.' };
    }
    const sourceItems = itemsFor(planId);
    if (sourceItems.length) {
      const { error: copyError } = await supabase.from('meal_plan_items').insert(
        sourceItems.map(({ id, created_at, plan_id, ...rest }) => ({ ...rest, plan_id: created.id }))
      );
      if (copyError) {
        await refetch();
        return { success: false, planId: created.id, error: copyError.message };
      }
    }
    await refetch();
    return { success: true, planId: created.id };
  };

  /** Copy one weekday's items onto all other 6 weekdays, replacing whatever was there. */
  const copyDayToAll = async (planId: string, fromWeekday: number) => {
    const source = itemsFor(planId).filter((i) => i.weekday === fromWeekday);
    const targets = [0, 1, 2, 3, 4, 5, 6].filter((wd) => wd !== fromWeekday);
    for (const wd of targets) {
      const { error: deleteError } = await supabase
        .from('meal_plan_items')
        .delete()
        .eq('plan_id', planId)
        .eq('weekday', wd);
      if (deleteError) {
        await refetch();
        return { success: false, error: deleteError.message };
      }
      if (source.length) {
        const { error: insertError } = await supabase.from('meal_plan_items').insert(
          source.map(({ id, created_at, ...rest }) => ({ ...rest, weekday: wd }))
        );
        if (insertError) {
          await refetch();
          return { success: false, error: insertError.message };
        }
      }
    }
    await refetch();
    return { success: true };
  };

  /** Assign a plan to many clients at once, deactivating each one's current active plan first. */
  const assignToClients = async (planId: string, userIds: string[]) => {
    if (!user) return { success: false, assigned: 0, error: 'Не сте најавени.' };
    let assigned = 0;
    for (const userId of userIds) {
      const { error: deactivateError } = await supabase.from('meal_plan_assignments')
        .update({ is_active: false })
        .eq('user_id', userId).eq('is_active', true);
      if (deactivateError) return { success: false, assigned, error: deactivateError.message };
      const { error } = await supabase.from('meal_plan_assignments').insert({
        plan_id: planId, user_id: userId, assigned_by: user.id,
      });
      if (error) return { success: false, assigned, error: toUserMessage(error) };
      assigned += 1;
    }
    return { success: true, assigned };
  };

  const assign = async (planId: string, userId: string) => {
    if (!user) return { success: false };
    const { error: deactivateError } = await supabase.from('meal_plan_assignments')
      .update({ is_active: false })
      .eq('user_id', userId).eq('is_active', true);
    // Bail out before the insert · otherwise it would hit the one-active-
    // assignment-per-user unique index and surface a raw Postgres error.
    if (deactivateError) return { success: false, error: deactivateError.message };
    const { error } = await supabase.from('meal_plan_assignments').insert({
      plan_id: planId, user_id: userId, assigned_by: user.id,
    });
    return { success: !error, error: error?.message };
  };

  const unassign = async (userId: string) => {
    const { error } = await supabase.from('meal_plan_assignments').update({ is_active: false })
      .eq('user_id', userId).eq('is_active', true);
    return { success: !error };
  };

  /** eaten vs planned meals for the current week (Mon..today) */
  const complianceFor = async (userId: string) => {
    const { data: assignment } = await supabase.from('meal_plan_assignments')
      .select('plan_id').eq('user_id', userId).eq('is_active', true).maybeSingle();
    if (!assignment) return { eaten: 0, planned: 0 };
    const todayWd = (new Date().getDay() + 6) % 7;
    const monday = new Date();
    monday.setDate(monday.getDate() - todayWd);
    const { data: planItems } = await supabase.from('meal_plan_items')
      .select('id, weekday').eq('plan_id', assignment.plan_id).lte('weekday', todayWd);
    const itemIds = (planItems ?? []).map((i) => i.id);
    if (itemIds.length === 0) return { eaten: 0, planned: 0 };
    // Scope "eaten" to the ACTIVE plan's items · check-offs against a
    // previously assigned plan must not inflate the compliance ratio.
    const { data: eatenRows } = await supabase.from('nutrition_entries')
      .select('id').eq('user_id', userId)
      .gte('eaten_at', localDateString(monday))
      .in('meal_plan_item_id', itemIds);
    return { eaten: (eatenRows ?? []).length, planned: itemIds.length };
  };

  return { plans, itemsFor, createPlan, deletePlan, addItem, updateItem, deleteItem, copyDay, copyDayToAll, duplicatePlan, assignToClients, assign, unassign, complianceFor, loading, refetch };
};
