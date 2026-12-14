/**
 * mealPlans.ts · useMealPlanBuilder hook (web port of the mobile hook).
 *
 * Trainer-side CRUD over meal_plans / meal_plan_items / meal_plan_assignments.
 * Trainer RLS covers every write. assign()/assignToClients() deactivate any
 * existing active assignment for a user BEFORE inserting the new one · a
 * partial unique index enforces one active assignment per user, so insert-
 * before-deactivate would violate it.
 *
 * Weekday convention: 0 = Monday … 6 = Sunday.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { toUserMessage } from './errors';
import { useAuth } from '../contexts/AuthContext';
import type { MealComponent } from './mealTemplates';

export type MealSlot = 'појадок' | 'ручек' | 'ужина' | 'вечера';
export const MEAL_SLOTS: MealSlot[] = ['појадок', 'ручек', 'ужина', 'вечера'];

export const DAYS_FULL_MK = [
  'Понеделник',
  'Вторник',
  'Среда',
  'Четврток',
  'Петок',
  'Сабота',
  'Недела',
];
export const DAYS_SHORT_MK = ['Пон', 'Вто', 'Сре', 'Чет', 'Пет', 'Саб', 'Нед'];
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

export interface MealPlan {
  id: string;
  name: string;
  description: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MealPlanItem {
  id: string;
  plan_id: string;
  weekday: number; // 0 = Monday
  slot: MealSlot;
  name: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  notes: string | null;
  prep_notes: string | null;
  image_url: string | null;
  components?: MealComponent[] | null;
  sort_order: number;
  created_at: string;
}

interface MutationResult {
  success: boolean;
  error?: string;
}

export interface AddItemInput {
  plan_id: string;
  weekday: number;
  slot: MealSlot;
  name: string;
  calories?: number | null;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
  notes?: string | null;
  prep_notes?: string | null;
  image_url?: string | null;
  components?: MealComponent[];
}

/**
 * Every plan item, read page by page: the server returns at most 1000 rows per
 * request and drops the rest without an error, which cut off weekend meals.
 */
const fetchAllItems = async (): Promise<MealPlanItem[]> => {
  const PAGE = 1000;
  const all: MealPlanItem[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('meal_plan_items')
      .select('*')
      .order('weekday')
      .order('sort_order')
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...((data ?? []) as MealPlanItem[]));
    if (!data || data.length < PAGE) return all;
  }
};

export const useMealPlanBuilder = () => {
  const { session } = useAuth();
  const userId = session?.user?.id ?? null;

  const [plans, setPlans] = useState<MealPlan[]>([]);
  const [items, setItems] = useState<MealPlanItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    setLoading(true);
    const [{ data: planRows }, itemRows] = await Promise.all([
      supabase.from('meal_plans').select('id, name, description, created_by, created_at, updated_at').order('created_at', { ascending: false }),
      fetchAllItems().catch(() => null),
    ]);
    setPlans((planRows ?? []) as MealPlan[]);
    if (itemRows) setItems(itemRows);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const itemsFor = useCallback(
    (planId: string) => items.filter((i) => i.plan_id === planId),
    [items],
  );

  const createPlan = async (name: string): Promise<MutationResult> => {
    if (!userId) return { success: false, error: 'Не сте најавени.' };
    const { error } = await supabase
      .from('meal_plans')
      .insert({ name: name.trim(), created_by: userId });
    if (!error) await refetch();
    return { success: !error, error: toUserMessage(error) };
  };

  const renamePlan = async (id: string, name: string): Promise<MutationResult> => {
    const { error } = await supabase.from('meal_plans').update({ name: name.trim() }).eq('id', id);
    if (!error) await refetch();
    return { success: !error, error: toUserMessage(error) };
  };

  const deletePlan = async (id: string): Promise<MutationResult> => {
    const { error } = await supabase.from('meal_plans').delete().eq('id', id);
    if (!error) await refetch();
    return { success: !error, error: toUserMessage(error) };
  };

  const addItem = async (input: AddItemInput): Promise<MutationResult> => {
    // sort_order = count of existing items in the same day+slot.
    const sort_order = itemsFor(input.plan_id).filter(
      (i) => i.weekday === input.weekday && i.slot === input.slot,
    ).length;
    // calories is NOT NULL DEFAULT 0 · a name-only meal stores 0.
    const { error } = await supabase.from('meal_plan_items').insert({
      plan_id: input.plan_id,
      weekday: input.weekday,
      slot: input.slot,
      name: input.name.trim(),
      calories: input.calories ?? 0,
      protein_g: input.protein_g ?? null,
      carbs_g: input.carbs_g ?? null,
      fat_g: input.fat_g ?? null,
      notes: input.notes?.trim() || null,
      prep_notes: input.prep_notes ?? null,
      image_url: input.image_url ?? null,
      ...(input.components ? { components: input.components } : {}),
      sort_order,
    });
    if (!error) await refetch();
    return { success: !error, error: toUserMessage(error) };
  };

  const updateItem = async (
    id: string,
    patch: Partial<MealPlanItem>,
  ): Promise<MutationResult> => {
    const { error } = await supabase.from('meal_plan_items').update(patch).eq('id', id);
    if (!error) await refetch();
    return { success: !error, error: toUserMessage(error) };
  };

  const deleteItem = async (id: string): Promise<MutationResult> => {
    const { error } = await supabase.from('meal_plan_items').delete().eq('id', id);
    if (!error) await refetch();
    return { success: !error, error: toUserMessage(error) };
  };

  /** Copies one day over another. The old meals go last, so a failed copy never
   * leaves the target day empty. Returns the error, or null. */
  const replaceDay = async (planId: string, fromWeekday: number, toWeekday: number) => {
    const source = itemsFor(planId).filter((i) => i.weekday === fromWeekday);
    const { data: old, error: oldError } = await supabase
      .from('meal_plan_items')
      .select('id')
      .eq('plan_id', planId)
      .eq('weekday', toWeekday);
    if (oldError) return oldError;

    if (source.length) {
      const { error } = await supabase.from('meal_plan_items').insert(
        source.map(({ id, created_at, ...rest }) => ({ ...rest, weekday: toWeekday })),
      );
      if (error) return error;
    }
    if (old?.length) {
      const { error } = await supabase
        .from('meal_plan_items')
        .delete()
        .in('id', old.map((row) => row.id));
      if (error) return error;
    }
    return null;
  };

  /** Replace every item of `toWeekday` with a copy of `fromWeekday`'s items. */
  const copyDay = async (
    planId: string,
    fromWeekday: number,
    toWeekday: number,
  ): Promise<MutationResult> => {
    const error = await replaceDay(planId, fromWeekday, toWeekday);
    await refetch();
    return error ? { success: false, error: toUserMessage(error) } : { success: true };
  };

  /** Copy one weekday onto all other 6, replacing whatever was there. */
  const copyDayToAll = async (
    planId: string,
    fromWeekday: number,
  ): Promise<MutationResult> => {
    const targets = WEEKDAYS.filter((wd) => wd !== fromWeekday);
    for (const wd of targets) {
      const error = await replaceDay(planId, fromWeekday, wd);
      if (error) {
        await refetch();
        return { success: false, error: toUserMessage(error) };
      }
    }
    await refetch();
    return { success: true };
  };

  /** Deep-copy a plan + all its items into a new plan owned by the trainer. */
  const duplicatePlan = async (
    planId: string,
    name?: string,
  ): Promise<MutationResult & { planId?: string }> => {
    if (!userId) return { success: false, error: 'Не сте најавени.' };
    const source = plans.find((p) => p.id === planId);
    const newName = name?.trim() || `${source?.name ?? 'План'} (копија)`;
    const { data: created, error: createError } = await supabase
      .from('meal_plans')
      .insert({ name: newName, created_by: userId })
      .select('id')
      .single();
    if (createError || !created) {
      return { success: false, error: toUserMessage(createError, 'Не успеа копирањето.') };
    }
    const sourceItems = itemsFor(planId);
    if (sourceItems.length) {
      const { error: copyError } = await supabase.from('meal_plan_items').insert(
        sourceItems.map(({ id, created_at, plan_id, ...rest }) => ({
          ...rest,
          plan_id: created.id as string,
        })),
      );
      if (copyError) {
        await refetch();
        return { success: false, planId: created.id as string, error: toUserMessage(copyError) };
      }
    }
    await refetch();
    return { success: true, planId: created.id as string };
  };

  /** Assign one plan to one client, deactivating their current active plan first. */
  const assign = async (planId: string, targetUserId: string): Promise<MutationResult> => {
    if (!userId) return { success: false, error: 'Не сте најавени.' };
    const { error: deactivateError } = await supabase
      .from('meal_plan_assignments')
      .update({ is_active: false })
      .eq('user_id', targetUserId)
      .eq('is_active', true);
    if (deactivateError) return { success: false, error: toUserMessage(deactivateError) };
    const { error } = await supabase.from('meal_plan_assignments').insert({
      plan_id: planId,
      user_id: targetUserId,
      assigned_by: userId,
    });
    return { success: !error, error: toUserMessage(error) };
  };

  /** Assign a plan to many clients at once. */
  const assignToClients = async (
    planId: string,
    userIds: string[],
  ): Promise<MutationResult & { assigned: number }> => {
    if (!userId) return { success: false, assigned: 0, error: 'Не сте најавени.' };
    let assigned = 0;
    for (const targetUserId of userIds) {
      const { error: deactivateError } = await supabase
        .from('meal_plan_assignments')
        .update({ is_active: false })
        .eq('user_id', targetUserId)
        .eq('is_active', true);
      if (deactivateError) return { success: false, assigned, error: toUserMessage(deactivateError) };
      const { error } = await supabase.from('meal_plan_assignments').insert({
        plan_id: planId,
        user_id: targetUserId,
        assigned_by: userId,
      });
      if (error) return { success: false, assigned, error: toUserMessage(error) };
      assigned += 1;
    }
    return { success: true, assigned };
  };

  return {
    plans,
    items,
    itemsFor,
    loading,
    refetch,
    createPlan,
    renamePlan,
    deletePlan,
    duplicatePlan,
    addItem,
    updateItem,
    deleteItem,
    copyDay,
    copyDayToAll,
    assign,
    assignToClients,
  };
};
