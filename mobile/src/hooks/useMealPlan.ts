/**
 * useMealPlan Hook
 *
 * Reads the current user's active meal plan assignment and its items,
 * plus which of today's items have already been checked off (logged
 * to nutrition_entries). checkOff/unCheck write/delete a diary entry
 * linked via meal_plan_item_id so diary totals and the plan checklist
 * stay in sync.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase';
import { MealPlan, MealPlanItem } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';
import { emitNutritionChanged } from '../services/nutritionEvents';

const todayWeekday = () => (new Date().getDay() + 6) % 7; // Monday = 0

export const useMealPlan = () => {
  const { user } = useAuthContext();
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [items, setItems] = useState<MealPlanItem[]>([]);
  const [checkedItemIds, setCheckedItemIds] = useState<Set<string>>(new Set());
  // Item ids with an in-flight checkOff/unCheck request · guards against
  // rapid double-taps inserting duplicate diary rows (no unique constraint
  // exists on user/date/item in nutrition_entries).
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  // Ref mirror of pendingIds: setState is async, so two taps in the same
  // tick would both read the stale (empty) state Set · the ref gives a
  // synchronous guard while the state drives the disabled/dimmed UI.
  const pendingRef = useRef<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const markPending = (id: string) => {
    pendingRef.current.add(id);
    setPendingIds(new Set(pendingRef.current));
  };

  const clearPending = (id: string) => {
    pendingRef.current.delete(id);
    setPendingIds(new Set(pendingRef.current));
  };

  // Returns false when a fetch failed (offline, RLS, ...) so callers can
  // surface feedback; previous plan state is kept instead of being wiped.
  const refetch = useCallback(async (): Promise<boolean> => {
    if (!user) return true;
    setLoading(true);
    const { data: assignment, error: assignmentError } = await supabase
      .from('meal_plan_assignments')
      .select('plan_id')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .maybeSingle();
    if (assignmentError) {
      console.error('❌ Error fetching meal plan assignment:', assignmentError);
      setLoading(false);
      return false;
    }
    if (!assignment) {
      setPlan(null);
      setItems([]);
      setCheckedItemIds(new Set());
      setLoading(false);
      return true;
    }
    const [planRes, itemsRes, entriesRes] = await Promise.all([
      supabase.from('meal_plans').select('*').eq('id', assignment.plan_id).single(),
      supabase
        .from('meal_plan_items')
        .select('*')
        .eq('plan_id', assignment.plan_id)
        .order('weekday')
        .order('sort_order'),
      supabase
        .from('nutrition_entries')
        .select('meal_plan_item_id')
        .eq('user_id', user.id)
        .eq('eaten_at', localDateString())
        .not('meal_plan_item_id', 'is', null),
    ]);
    if (planRes.error || itemsRes.error || entriesRes.error) {
      console.error(
        '❌ Error fetching meal plan data:',
        planRes.error ?? itemsRes.error ?? entriesRes.error
      );
      setLoading(false);
      return false;
    }
    setPlan(planRes.data ?? null);
    setItems(itemsRes.data ?? []);
    setCheckedItemIds(new Set((entriesRes.data ?? []).map((e) => e.meal_plan_item_id as string)));
    setLoading(false);
    return true;
  }, [user]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const checkOff = async (item: MealPlanItem): Promise<{ success: boolean; ignored?: boolean }> => {
    if (!user) return { success: false };
    // Guard-blocked duplicate tap: not an error, just ignored.
    if (pendingRef.current.has(item.id)) return { success: false, ignored: true };
    markPending(item.id);
    try {
      const { error } = await supabase.from('nutrition_entries').insert({
        user_id: user.id,
        eaten_at: localDateString(),
        name: item.name,
        calories: item.calories,
        protein_g: item.protein_g,
        carbs_g: item.carbs_g,
        fat_g: item.fat_g,
        meal_plan_item_id: item.id,
      });
      if (!error) {
        setCheckedItemIds((prev) => new Set(prev).add(item.id));
        emitNutritionChanged();
      }
      return { success: !error };
    } finally {
      clearPending(item.id);
    }
  };

  const unCheck = async (item: MealPlanItem): Promise<{ success: boolean; ignored?: boolean }> => {
    if (!user) return { success: false };
    // Guard-blocked duplicate tap: not an error, just ignored.
    if (pendingRef.current.has(item.id)) return { success: false, ignored: true };
    markPending(item.id);
    try {
      const { error } = await supabase
        .from('nutrition_entries')
        .delete()
        .eq('user_id', user.id)
        .eq('eaten_at', localDateString())
        .eq('meal_plan_item_id', item.id);
      if (!error) {
        setCheckedItemIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
        emitNutritionChanged();
      }
      return { success: !error };
    } finally {
      clearPending(item.id);
    }
  };

  const todayItems = items.filter((i) => i.weekday === todayWeekday());

  return { plan, items, todayItems, checkedItemIds, pendingIds, checkOff, unCheck, loading, refetch };
};
