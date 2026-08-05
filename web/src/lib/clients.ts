/**
 * clients.ts · data hooks + queries for the Clients / Client-detail pages.
 *
 * Reuses the SAME Supabase tables / RLS / RPCs as the mobile trainer mode
 * (weekly_plans, workout_days, programs, meal_plan_assignments, meal_plans,
 * meal_plan_items, nutrition_entries, progress_entries, body_measurements,
 * progress_photos, workout_logs, workout_log_exercises, get_prs).
 *
 * Weekday convention: Monday = 0 (matches meal_plan_items.weekday on mobile).
 * Dates: local YYYY-MM-DD strings.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';

/* ------------------------------------------------------------------ *
 * Types (kept local so this file stays self-contained)
 * ------------------------------------------------------------------ */

export interface ClientRow {
  id: string;
  email: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  subscription_tier: string;
  is_trainer: boolean;
  created_at: string;
  /** Last completed workout (ISO) · undefined if never trained. */
  lastWorkoutAt?: string;
  hasProgram: boolean;
  hasMealPlan: boolean;
  /** Onboarding profile fields · loaded only on the detail page. */
  fitness_goal?: string | null;
  experience_level?: string | null;
  gender?: 'male' | 'female' | null;
  /** YYYY-MM-DD */
  birth_date?: string | null;
}

export interface ProgramOption {
  id: string;
  name: string;
  duration_weeks: number;
  days_per_week: number;
  difficulty: string;
}

export interface MealPlanOption {
  id: string;
  name: string;
  description: string | null;
}

export interface CurrentWeeklyPlanDay {
  day_number: number;
  day_name: string;
  is_rest_day: boolean;
  workout: { id: string; name: string } | null;
}

export interface CurrentWeeklyPlan {
  id: string;
  user_id: string;
  program_id: string | null;
  week_number: number;
  start_date: string;
  end_date: string;
  coach_notes: string | null;
  program: { name: string } | null;
  workout_days: CurrentWeeklyPlanDay[];
}

export interface CurrentMealAssignment {
  id: string;
  plan_id: string;
  meal_plan: { name: string } | null;
}

export interface Compliance {
  eaten: number;
  planned: number;
}

export interface ProgressEntryRow {
  id: string;
  date: string;
  weight_kg: number;
  created_at: string;
}

export interface BodyMeasurementRow {
  id: string;
  date: string;
  chest_cm: number | null;
  waist_cm: number | null;
  hips_cm: number | null;
  left_arm_cm: number | null;
  right_arm_cm: number | null;
  left_leg_cm: number | null;
  right_leg_cm: number | null;
  created_at: string;
}

export interface ProgressPhotoRow {
  id: string;
  photo_type: string;
  taken_at: string;
  storage_path: string;
  /** Freshly-signed URL for the private bucket (may be null on failure). */
  signedUrl: string | null;
}

export interface PrRow {
  exercise_id: string;
  exercise_name: string;
  best_weight_kg: number;
  best_reps: number;
  achieved_at: string;
}

export interface LoggedSet {
  set?: number;
  weight_kg: number;
  reps: number;
}

export interface LoggedExercise {
  name: string;
  sets: LoggedSet[];
}

export interface RecentWorkoutRow {
  id: string;
  completedAt: string;
  workoutName: string;
  /** Number of completed sets across all exercises in the log. */
  totalSets: number;
  /** Per-exercise drill-down: every logged set (weight × reps). */
  exercises: LoggedExercise[];
}

export interface NutritionEntryRow {
  id: string;
  name: string;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  eaten_at: string;
  meal_plan_item_id: string | null;
  created_at: string;
}

export interface NutritionDayTotals {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface NutritionDayRow {
  /** YYYY-MM-DD */
  date: string;
  entries: NutritionEntryRow[];
  totals: NutritionDayTotals;
}

export const MEASUREMENT_FIELDS: { key: keyof BodyMeasurementRow; label: string }[] = [
  { key: 'chest_cm', label: 'Гради' },
  { key: 'waist_cm', label: 'Половина' },
  { key: 'hips_cm', label: 'Колкови' },
  { key: 'left_arm_cm', label: 'Лева рака' },
  { key: 'right_arm_cm', label: 'Десна рака' },
  { key: 'left_leg_cm', label: 'Лева нога' },
  { key: 'right_leg_cm', label: 'Десна нога' },
];

const PHOTO_TYPE_LABELS_MK: Record<string, string> = {
  front: 'Спреди',
  side: 'Странично',
  back: 'Отзади',
};

export const photoTypeLabel = (type: string): string => PHOTO_TYPE_LABELS_MK[type] || type;

/**
 * Build the week's 7 workout_days rows from a program's workouts, honoring
 * each workout's own day_number (set via the ProgramsPage weekly grid)
 * instead of forcing a fixed Mon/Wed/Fri template. Workouts without an
 * explicit day_number (legacy/never-placed-on-the-grid) fill whatever days
 * are still open, in order, so nothing gets silently dropped or duplicated
 * onto a day another workout already owns.
 */
const buildWorkoutDayRows = (
  workoutList: { id: string; day_number: number | null }[],
  weeklyPlanId: string
) => {
  const assigned = new Map<number, { id: string }>();
  const unplaced: { id: string }[] = [];
  for (const w of workoutList) {
    if (w.day_number != null && w.day_number >= 1 && w.day_number <= 7 && !assigned.has(w.day_number)) {
      assigned.set(w.day_number, w);
    } else {
      unplaced.push(w);
    }
  }
  for (let day = 1; day <= 7 && unplaced.length; day++) {
    if (!assigned.has(day)) assigned.set(day, unplaced.shift()!);
  }

  return Array.from({ length: 7 }, (_, index) => {
    const dayNumber = index + 1;
    const workout = assigned.get(dayNumber);
    return {
      weekly_plan_id: weeklyPlanId,
      day_number: dayNumber,
      day_name: DAYS_OF_WEEK_MK[index],
      workout_id: workout?.id ?? null,
      is_rest_day: !workout,
    };
  });
};

const DAYS_OF_WEEK_MK = [
  'Понеделник',
  'Вторник',
  'Среда',
  'Четврток',
  'Петок',
  'Сабота',
  'Недела',
];

const PHOTOS_BUCKET = 'progress-photos';

/* ------------------------------------------------------------------ *
 * Date helpers (local, Monday-based week)
 * ------------------------------------------------------------------ */

/** Local YYYY-MM-DD (no UTC shift). */
export const localDateString = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/** Monday-as-index (Mon=0 .. Sun=6) for the current day. */
const mondayIndex = (d: Date = new Date()): number => (d.getDay() + 6) % 7;

/** { start, end } local date strings for the current Mon..Sun week. */
export const currentWeekBounds = (): { start: string; end: string; monday: Date } => {
  const now = new Date();
  const idx = mondayIndex(now);
  const monday = new Date(now);
  monday.setDate(now.getDate() - idx);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { start: localDateString(monday), end: localDateString(sunday), monday };
};

/* ------------------------------------------------------------------ *
 * useClients · the Clients table
 * ------------------------------------------------------------------ */

export const useClients = () => {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, email, username, full_name, avatar_url, subscription_tier, is_trainer, created_at')
        .eq('is_trainer', false)
        .order('full_name', { ascending: true });

      if (profilesError) throw profilesError;

      const list = (profiles ?? []) as Omit<ClientRow, 'hasProgram' | 'hasMealPlan'>[];
      const ids = list.map((c) => c.id);

      if (ids.length === 0) {
        setClients([]);
        return;
      }

      const { start } = currentWeekBounds();

      const [logsRes, plansRes, mealRes] = await Promise.all([
        supabase
          .from('workout_logs')
          .select('user_id, completed_at')
          .in('user_id', ids)
          .not('completed_at', 'is', null)
          .order('completed_at', { ascending: false }),
        supabase
          .from('weekly_plans')
          .select('user_id')
          .in('user_id', ids)
          .eq('start_date', start),
        supabase
          .from('meal_plan_assignments')
          .select('user_id')
          .in('user_id', ids)
          .eq('is_active', true),
      ]);

      if (logsRes.error) throw logsRes.error;
      if (plansRes.error) throw plansRes.error;
      if (mealRes.error) throw mealRes.error;

      const lastWorkout: Record<string, string> = {};
      (logsRes.data ?? []).forEach((row: { user_id: string; completed_at: string | null }) => {
        if (row.completed_at && !lastWorkout[row.user_id]) {
          lastWorkout[row.user_id] = row.completed_at;
        }
      });

      const withProgram = new Set((plansRes.data ?? []).map((r: { user_id: string }) => r.user_id));
      const withMeal = new Set((mealRes.data ?? []).map((r: { user_id: string }) => r.user_id));

      setClients(
        list.map((c) => ({
          ...c,
          lastWorkoutAt: lastWorkout[c.id],
          hasProgram: withProgram.has(c.id),
          hasMealPlan: withMeal.has(c.id),
        }))
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Грешка при вчитување на клиентите.';
      console.error('❌ useClients:', message);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return { clients, loading, error, refetch };
};

/* ------------------------------------------------------------------ *
 * useClientDetail · everything for one client's page
 * ------------------------------------------------------------------ */

export interface ClientDetailData {
  profile: ClientRow | null;
  currentPlan: CurrentWeeklyPlan | null;
  programs: ProgramOption[];
  mealPlans: MealPlanOption[];
  mealAssignment: CurrentMealAssignment | null;
  compliance: Compliance | null;
  progressEntries: ProgressEntryRow[];
  measurements: BodyMeasurementRow[];
  photos: ProgressPhotoRow[];
  prs: PrRow[];
  recentWorkouts: RecentWorkoutRow[];
  nutritionLog: NutritionDayRow[];
}

const EMPTY_DETAIL: ClientDetailData = {
  profile: null,
  currentPlan: null,
  programs: [],
  mealPlans: [],
  mealAssignment: null,
  compliance: null,
  progressEntries: [],
  measurements: [],
  photos: [],
  prs: [],
  recentWorkouts: [],
  nutritionLog: [],
};

/** eaten vs planned meals for the current week (Mon..today) on the active plan. */
const fetchCompliance = async (clientId: string): Promise<Compliance> => {
  const { data: assignment } = await supabase
    .from('meal_plan_assignments')
    .select('plan_id')
    .eq('user_id', clientId)
    .eq('is_active', true)
    .maybeSingle();
  if (!assignment) return { eaten: 0, planned: 0 };

  const { monday } = currentWeekBounds();
  const todayWd = mondayIndex();

  const { data: planItems } = await supabase
    .from('meal_plan_items')
    .select('id')
    .eq('plan_id', (assignment as { plan_id: string }).plan_id)
    .lte('weekday', todayWd);

  const itemIds = (planItems ?? []).map((i: { id: string }) => i.id);
  if (itemIds.length === 0) return { eaten: 0, planned: 0 };

  const { data: eatenRows } = await supabase
    .from('nutrition_entries')
    .select('id')
    .eq('user_id', clientId)
    .gte('eaten_at', localDateString(monday))
    .in('meal_plan_item_id', itemIds);

  return { eaten: (eatenRows ?? []).length, planned: itemIds.length };
};

const fetchRecentWorkouts = async (clientId: string): Promise<RecentWorkoutRow[]> => {
  const { data: logs, error } = await supabase
    .from('workout_logs')
    .select('id, completed_at, workout:workouts(name)')
    .eq('user_id', clientId)
    .not('completed_at', 'is', null)
    .order('completed_at', { ascending: false })
    .limit(10);
  if (error) throw error;

  const logRows = (logs ?? []) as unknown as {
    id: string;
    completed_at: string;
    workout: { name: string } | null;
  }[];
  if (logRows.length === 0) return [];

  const logIds = logRows.map((r) => r.id);
  const { data: logExercises, error: exError } = await supabase
    .from('workout_log_exercises')
    .select('workout_log_id, sets_completed, created_at, exercise:exercises(name_mk)')
    .in('workout_log_id', logIds)
    .order('created_at', { ascending: true });
  if (exError) throw exError;

  const totals: Record<string, number> = {};
  const detail: Record<string, LoggedExercise[]> = {};
  (
    (logExercises ?? []) as unknown as {
      workout_log_id: string;
      sets_completed: LoggedSet[] | null;
      exercise: { name_mk: string } | null;
    }[]
  ).forEach((row) => {
    const sets = (row.sets_completed ?? []).filter(
      (s) => typeof s?.weight_kg === 'number' && typeof s?.reps === 'number'
    );
    totals[row.workout_log_id] = (totals[row.workout_log_id] || 0) + (row.sets_completed ?? []).length;
    (detail[row.workout_log_id] ??= []).push({
      name: row.exercise?.name_mk || 'Вежба',
      sets,
    });
  });

  return logRows.map((r) => ({
    id: r.id,
    completedAt: r.completed_at,
    workoutName: r.workout?.name || 'Слободен тренинг',
    totalSets: totals[r.id] || 0,
    exercises: detail[r.id] ?? [],
  }));
};

/** Number of calendar days (including today) covered by the nutrition log strip. */
const NUTRITION_LOG_DAYS = 14;

/**
 * Client's logged meals for the last 14 calendar days, bucketed one entry-list
 * per day (oldest first, today last) so the UI can render a fixed-width date
 * strip even for days with nothing logged.
 */
const fetchNutritionLog = async (clientId: string): Promise<NutritionDayRow[]> => {
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() - (NUTRITION_LOG_DAYS - 1));
  const startDate = localDateString(start);

  const { data, error } = await supabase
    .from('nutrition_entries')
    .select('id, name, calories, protein_g, carbs_g, fat_g, eaten_at, meal_plan_item_id, created_at')
    .eq('user_id', clientId)
    .gte('eaten_at', startDate)
    .order('created_at', { ascending: true });
  if (error) throw error;

  const byDate: Record<string, NutritionEntryRow[]> = {};
  ((data ?? []) as NutritionEntryRow[]).forEach((row) => {
    (byDate[row.eaten_at] ??= []).push(row);
  });

  return Array.from({ length: NUTRITION_LOG_DAYS }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const date = localDateString(d);
    const entries = byDate[date] ?? [];
    const totals = entries.reduce<NutritionDayTotals>(
      (acc, e) => ({
        calories: acc.calories + (e.calories || 0),
        protein_g: acc.protein_g + (e.protein_g || 0),
        carbs_g: acc.carbs_g + (e.carbs_g || 0),
        fat_g: acc.fat_g + (e.fat_g || 0),
      }),
      { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }
    );
    return { date, entries, totals };
  });
};

const fetchSignedPhotos = async (clientId: string): Promise<ProgressPhotoRow[]> => {
  const { data, error } = await supabase
    .from('progress_photos')
    .select('id, photo_type, taken_at, storage_path')
    .eq('user_id', clientId)
    .order('taken_at', { ascending: false })
    .limit(24);
  if (error) throw error;

  const rows = (data ?? []) as Omit<ProgressPhotoRow, 'signedUrl'>[];
  return Promise.all(
    rows.map(async (row) => {
      const { data: signed } = await supabase.storage
        .from(PHOTOS_BUCKET)
        .createSignedUrl(row.storage_path, 3600);
      return { ...row, signedUrl: signed?.signedUrl ?? null };
    })
  );
};

export const useClientDetail = (clientId: string) => {
  const [data, setData] = useState<ClientDetailData>(EMPTY_DETAIL);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!clientId) return;
    try {
      setLoading(true);
      setError(null);
      const { start } = currentWeekBounds();

      const [
        profileRes,
        planRes,
        programsRes,
        mealPlansRes,
        mealAssignRes,
        progressRes,
        measurementsRes,
        prsRes,
        compliance,
        recentWorkouts,
        photos,
        nutritionLog,
      ] = await Promise.all([
        supabase
          .from('profiles')
          .select(
            'id, email, username, full_name, avatar_url, subscription_tier, is_trainer, created_at, fitness_goal, experience_level, gender, birth_date'
          )
          .eq('id', clientId)
          .maybeSingle(),
        supabase
          .from('weekly_plans')
          .select(
            'id, user_id, program_id, week_number, start_date, end_date, coach_notes, program:programs(name), workout_days(day_number, day_name, is_rest_day, workout:workouts(id, name))'
          )
          .eq('user_id', clientId)
          .eq('start_date', start)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('programs')
          .select('id, name, duration_weeks, days_per_week, difficulty')
          .order('created_at', { ascending: false }),
        supabase.from('meal_plans').select('id, name, description').order('created_at', { ascending: false }),
        supabase
          .from('meal_plan_assignments')
          .select('id, plan_id, meal_plan:meal_plans(name)')
          .eq('user_id', clientId)
          .eq('is_active', true)
          .maybeSingle(),
        supabase
          .from('progress_entries')
          .select('id, date, weight_kg, created_at')
          .eq('user_id', clientId)
          .order('date', { ascending: false })
          .limit(120),
        supabase
          .from('body_measurements')
          .select('*')
          .eq('user_id', clientId)
          .order('date', { ascending: false })
          .limit(30),
        supabase.rpc('get_prs', { p_user_id: clientId }),
        fetchCompliance(clientId),
        fetchRecentWorkouts(clientId),
        fetchSignedPhotos(clientId),
        fetchNutritionLog(clientId),
      ]);

      if (profileRes.error) throw profileRes.error;
      if (planRes.error) throw planRes.error;
      if (programsRes.error) throw programsRes.error;
      if (mealPlansRes.error) throw mealPlansRes.error;
      if (mealAssignRes.error) throw mealAssignRes.error;
      if (progressRes.error) throw progressRes.error;
      if (measurementsRes.error) throw measurementsRes.error;
      if (prsRes.error) throw prsRes.error;

      const prs: PrRow[] = ((prsRes.data ?? []) as unknown[]).map((raw) => {
        const row = raw as Record<string, unknown>;
        return {
          exercise_id: String(row.exercise_id),
          exercise_name: String(row.exercise_name),
          best_weight_kg: Number(row.best_weight_kg),
          best_reps: Number(row.best_reps),
          achieved_at: String(row.achieved_at),
        };
      });

      setData({
        profile: (profileRes.data as ClientRow | null) ?? null,
        currentPlan: (planRes.data as unknown as CurrentWeeklyPlan | null) ?? null,
        programs: (programsRes.data as ProgramOption[]) ?? [],
        mealPlans: (mealPlansRes.data as MealPlanOption[]) ?? [],
        mealAssignment: (mealAssignRes.data as unknown as CurrentMealAssignment | null) ?? null,
        compliance,
        progressEntries: (progressRes.data as ProgressEntryRow[]) ?? [],
        measurements: (measurementsRes.data as BodyMeasurementRow[]) ?? [],
        photos,
        prs,
        recentWorkouts,
        nutritionLog,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Грешка при вчитување на клиентот.';
      console.error('❌ useClientDetail:', message);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return { data, loading, error, refetch };
};

/* ------------------------------------------------------------------ *
 * Mutations (page orchestrates confirms; these are pure async calls)
 * ------------------------------------------------------------------ */

interface Result {
  success: boolean;
  error?: string;
}

/**
 * Create a weekly_plan (+ 7 workout_days) for the current week from a program,
 * mirroring the mobile TrainerClientDetail logic. If `replacePlanId` is set,
 * the existing plan is deleted first (its workout_days cascade / or are removed
 * with it via the same FK the mobile relies on).
 */
export const assignProgram = async (
  clientId: string,
  programId: string,
  assignedBy: string,
  replacePlanId?: string
): Promise<Result> => {
  try {
    if (replacePlanId) {
      const { error: delError } = await supabase.from('weekly_plans').delete().eq('id', replacePlanId);
      if (delError) throw delError;
    }

    const { start, end } = currentWeekBounds();

    const { data: workouts, error: workoutsError } = await supabase
      .from('workouts')
      .select('id, day_number')
      .eq('program_id', programId)
      .order('created_at', { ascending: true });
    if (workoutsError) throw workoutsError;

    const workoutList = (workouts ?? []) as { id: string; day_number: number | null }[];

    const { data: newPlan, error: planError } = await supabase
      .from('weekly_plans')
      .insert({
        user_id: clientId,
        program_id: programId,
        week_number: 1,
        start_date: start,
        end_date: end,
        assigned_by: assignedBy,
      })
      .select('id')
      .single();
    if (planError) throw planError;

    const dayRows = buildWorkoutDayRows(workoutList, (newPlan as { id: string }).id);

    const { error: daysError } = await supabase.from('workout_days').insert(dayRows);
    if (daysError) throw daysError;

    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Не успеа доделувањето на програмата.';
    return { success: false, error: message };
  }
};

/** Assign a meal plan, deactivating any current active assignment first. */
export const assignMealPlan = async (
  planId: string,
  clientId: string,
  assignedBy: string
): Promise<Result> => {
  const { error: deactivateError } = await supabase
    .from('meal_plan_assignments')
    .update({ is_active: false })
    .eq('user_id', clientId)
    .eq('is_active', true);
  if (deactivateError) return { success: false, error: deactivateError.message };

  const { error } = await supabase
    .from('meal_plan_assignments')
    .insert({ plan_id: planId, user_id: clientId, assigned_by: assignedBy });
  return { success: !error, error: error?.message };
};

export const unassignMealPlan = async (clientId: string): Promise<Result> => {
  const { error } = await supabase
    .from('meal_plan_assignments')
    .update({ is_active: false })
    .eq('user_id', clientId)
    .eq('is_active', true);
  return { success: !error, error: error?.message };
};

export const saveCoachNote = async (planId: string, notes: string): Promise<Result> => {
  const { error } = await supabase.from('weekly_plans').update({ coach_notes: notes }).eq('id', planId);
  return { success: !error, error: error?.message };
};
