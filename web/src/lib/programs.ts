/**
 * programs.ts · data layer for the Programs builder.
 *
 * CRUD over `programs`, `workouts` (per program) and `workout_exercises`
 * (per workout). Mirrors the exact operations the mobile ProgramBuilder /
 * ProgramDetail screens run; trainer RLS already gates every write.
 *
 * Plain async functions (not a hook) so the master-detail page can own its
 * own selection + loading state. Each mutation returns { success, error? }.
 */

import { supabase } from '../services/supabase';
import { toUserMessage } from './errors';
import { localDateString } from './clients';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export interface Exercise {
  id: string;
  name_en: string;
  name_mk: string;
  description_mk: string | null;
  muscle_groups: string[];
  difficulty: Difficulty;
  is_starter_exercise: boolean;
  created_by: string;
  created_at: string;
}

export interface Program {
  id: string;
  name: string;
  description: string | null;
  duration_weeks: number;
  days_per_week: number;
  difficulty: Difficulty;
  is_starter: boolean;
  created_by: string;
  created_at: string;
}

export interface Workout {
  id: string;
  program_id: string | null;
  name: string;
  description: string | null;
  estimated_duration_minutes: number | null;
  /** 1 = Monday … 7 = Sunday, one or more · e.g. a workout run twice a
   * week. Null/empty for legacy/un-scheduled workouts. */
  day_numbers: number[] | null;
  created_by: string;
  created_at: string;
}

export interface WorkoutExercise {
  id: string;
  workout_id: string;
  exercise_id: string;
  order_index: number;
  sets: number;
  reps: string;
  rest_seconds: number;
  notes: string | null;
  /** Optional per-set targets, set in the mobile app · the client sees these. */
  set_details?: SetDetail[] | null;
  exercise?: Exercise | null;
}

export interface SetDetail {
  set: number;
  weight_kg: number | null;
  reps: string | null;
  rest_seconds: number | null;
}

/**
 * Per-set targets after the general sets/reps changed. Sets that still carried
 * the old general value follow it; sets the coach set apart keep their own.
 */
export const followGeneralValues = (
  we: WorkoutExercise,
  sets: number,
  reps: string,
): SetDetail[] | null => {
  const current = we.set_details;
  if (!current?.length) return null;
  return Array.from({ length: sets }, (_, i) => {
    const row = current[i];
    if (!row) return { set: i + 1, weight_kg: null, reps, rest_seconds: we.rest_seconds };
    return row.reps === we.reps ? { ...row, reps } : row;
  });
};

export interface WorkoutWithExercises extends Workout {
  workout_exercises: WorkoutExercise[];
}

interface MutationResult {
  success: boolean;
  error?: string;
}

// ------------------------------ Weekdays ------------------------------

/** day_number 1..7 → Macedonian weekday label. */
export const PROGRAM_DAYS: { day: number; full: string; short: string }[] = [
  { day: 1, full: 'Понеделник', short: 'Пон' },
  { day: 2, full: 'Вторник', short: 'Вто' },
  { day: 3, full: 'Среда', short: 'Сре' },
  { day: 4, full: 'Четврток', short: 'Чет' },
  { day: 5, full: 'Петок', short: 'Пет' },
  { day: 6, full: 'Сабота', short: 'Саб' },
  { day: 7, full: 'Недела', short: 'Нед' },
];
export const dayLabel = (day: number) =>
  PROGRAM_DAYS.find((d) => d.day === day)?.full ?? `Ден ${day}`;

// ------------------------------ Programs ------------------------------

export async function listPrograms(): Promise<Program[]> {
  const { data } = await supabase
    .from('programs')
    .select('id, name, description, duration_weeks, days_per_week, difficulty, is_starter, created_by, created_at')
    .order('created_at', { ascending: false });
  return (data ?? []) as Program[];
}

export interface NewProgramInput {
  name: string;
  description?: string | null;
  duration_weeks: number;
  days_per_week: number;
  difficulty: Difficulty;
  is_starter: boolean;
}

export async function createProgram(
  input: NewProgramInput,
  createdBy: string,
): Promise<MutationResult & { program?: Program }> {
  const { data, error } = await supabase
    .from('programs')
    .insert({
      name: input.name.trim(),
      description: input.description?.trim() || null,
      duration_weeks: input.duration_weeks,
      days_per_week: input.days_per_week,
      difficulty: input.difficulty,
      is_starter: input.is_starter,
      created_by: createdBy,
    })
    .select()
    .single();
  if (error) return { success: false, error: toUserMessage(error) };
  return { success: true, program: data as Program };
}

export async function updateProgram(
  id: string,
  patch: Partial<NewProgramInput>,
): Promise<MutationResult> {
  const next: Record<string, unknown> = { ...patch };
  if (typeof patch.name === 'string') next.name = patch.name.trim();
  if ('description' in patch) next.description = patch.description?.toString().trim() || null;
  const { error } = await supabase.from('programs').update(next).eq('id', id);
  return { success: !error, error: toUserMessage(error) };
}

/** Whether any client has this program this week or later. */
export async function isProgramAssigned(id: string): Promise<boolean> {
  const { count } = await supabase
    .from('weekly_plans')
    .select('id', { count: 'exact', head: true })
    .eq('program_id', id)
    .gte('end_date', localDateString(new Date()));
  return (count ?? 0) > 0;
}

export async function deleteProgram(id: string): Promise<MutationResult> {
  // Deleting the program only detaches the clients' weeks (program_id → null),
  // so they would keep training it. Remember them first, then clear this week
  // and the ones ahead; past weeks stay as history.
  const { data: openPlans, error: plansError } = await supabase
    .from('weekly_plans')
    .select('id')
    .eq('program_id', id)
    .gte('end_date', localDateString(new Date()));
  if (plansError) return { success: false, error: toUserMessage(plansError) };

  const { error } = await supabase.from('programs').delete().eq('id', id);
  if (error) return { success: false, error: toUserMessage(error) };

  if (openPlans?.length) {
    const { error: clearError } = await supabase
      .from('weekly_plans')
      .delete()
      .in('id', openPlans.map((p) => p.id));
    if (clearError) {
      return {
        success: true,
        error: 'Програмата е избришана, но кај некои клиенти остана во распоредот.',
      };
    }
  }
  return { success: true };
}

/**
 * Deep-copy a program with all its workouts and their exercises into a new
 * program owned by `createdBy`. Preserves day_number and exercise ordering.
 */
export async function duplicateProgram(
  programId: string,
  createdBy: string,
  name?: string,
): Promise<MutationResult & { program?: Program }> {
  const { data: source, error: srcErr } = await supabase
    .from('programs')
    .select('id, name, description, duration_weeks, days_per_week, difficulty, is_starter, created_by, created_at')
    .eq('id', programId)
    .single();
  if (srcErr || !source) {
    return { success: false, error: toUserMessage(srcErr, 'Програмата не е пронајдена.') };
  }
  const src = source as Program;
  const { data: created, error: createErr } = await supabase
    .from('programs')
    .insert({
      name: (name?.trim() || `${src.name} (копија)`).slice(0, 200),
      description: src.description,
      duration_weeks: src.duration_weeks,
      days_per_week: src.days_per_week,
      difficulty: src.difficulty,
      is_starter: false,
      created_by: createdBy,
    })
    .select()
    .single();
  if (createErr || !created) {
    return { success: false, error: toUserMessage(createErr, 'Не успеа копирањето.') };
  }
  const newProgram = created as Program;

  // Copy every workout + its exercises.
  const workouts = await getWeeklyWorkouts(programId);
  for (const w of workouts) {
    const { data: newWorkout, error: wErr } = await supabase
      .from('workouts')
      .insert({
        program_id: newProgram.id,
        name: w.name,
        description: w.description,
        estimated_duration_minutes: w.estimated_duration_minutes,
        day_numbers: w.day_numbers,
        created_by: createdBy,
      })
      .select('id')
      .single();
    if (wErr || !newWorkout) {
      return { success: false, program: newProgram, error: toUserMessage(wErr, 'Не успеа копирањето.') };
    }
    if (w.workout_exercises.length) {
      const { error: exErr } = await supabase.from('workout_exercises').insert(
        w.workout_exercises.map((we) => ({
          workout_id: (newWorkout as { id: string }).id,
          exercise_id: we.exercise_id,
          order_index: we.order_index,
          sets: we.sets,
          reps: we.reps,
          rest_seconds: we.rest_seconds,
          notes: we.notes,
          set_details: we.set_details ?? null,
        })),
      );
      if (exErr) {
        return { success: false, program: newProgram, error: toUserMessage(exErr) };
      }
    }
  }
  return { success: true, program: newProgram };
}

// ------------------------------ Workouts ------------------------------

/** All workouts of a program with their exercises (exercise joined), ordered. */
export async function listWorkouts(programId: string): Promise<WorkoutWithExercises[]> {
  const { data } = await supabase
    .from('workouts')
    .select('*, workout_exercises(*, exercise:exercises(*))')
    .eq('program_id', programId)
    .order('created_at', { ascending: true });

  return ((data ?? []) as WorkoutWithExercises[]).map((w) => ({
    ...w,
    workout_exercises: [...(w.workout_exercises ?? [])].sort(
      (a, b) => a.order_index - b.order_index,
    ),
  }));
}

/**
 * All scheduled workouts of a program with their exercises, ordered by the
 * earliest day each is placed on, then exercise order_index. Used by the
 * weekly grid builder.
 */
export async function getWeeklyWorkouts(programId: string): Promise<WorkoutWithExercises[]> {
  const rows = await listWorkouts(programId);
  const earliestDay = (w: WorkoutWithExercises) =>
    w.day_numbers?.length ? Math.min(...w.day_numbers) : 99;
  return rows.sort((a, b) => earliestDay(a) - earliestDay(b));
}

/**
 * Return the workout for (program, day_number) — one whose day_numbers
 * array already contains this day — creating it lazily if none exists. New
 * day workouts are named after the weekday label.
 */
export async function ensureDayWorkout(
  programId: string,
  dayNumber: number,
  createdBy: string,
): Promise<{ success: boolean; error?: string; workoutId?: string }> {
  const { data: existing, error: findErr } = await supabase
    .from('workouts')
    .select('id')
    .eq('program_id', programId)
    .contains('day_numbers', [dayNumber])
    .limit(1)
    .maybeSingle();
  if (findErr) return { success: false, error: toUserMessage(findErr) };
  if (existing) return { success: true, workoutId: (existing as { id: string }).id };

  const { data: created, error: createErr } = await supabase
    .from('workouts')
    .insert({
      program_id: programId,
      name: dayLabel(dayNumber),
      day_numbers: [dayNumber],
      created_by: createdBy,
    })
    .select('id')
    .single();
  if (createErr || !created) {
    return { success: false, error: toUserMessage(createErr, 'Не успеа креирањето на денот.') };
  }
  return { success: true, workoutId: (created as { id: string }).id };
}

/**
 * Replace a workout's placed days outright (used when the coach toggles it
 * onto/off an additional day from the weekly grid).
 */
export async function setWorkoutDays(
  workoutId: string,
  dayNumbers: number[],
): Promise<MutationResult> {
  const { error } = await supabase
    .from('workouts')
    .update({ day_numbers: dayNumbers.length ? [...dayNumbers].sort((a, b) => a - b) : null })
    .eq('id', workoutId);
  return { success: !error, error: toUserMessage(error) };
}

/**
 * Ensure the day's workout exists, then append an exercise to it.
 * order_index defaults to the current exercise count in that day.
 */
export async function addExerciseToDay(
  programId: string,
  dayNumber: number,
  exerciseId: string,
  createdBy: string,
  fields?: Partial<WorkoutExerciseFields>,
): Promise<MutationResult> {
  const ensured = await ensureDayWorkout(programId, dayNumber, createdBy);
  if (!ensured.success || !ensured.workoutId) {
    return { success: false, error: ensured.error ?? 'Не успеа креирањето на денот.' };
  }
  const { count } = await supabase
    .from('workout_exercises')
    .select('id', { count: 'exact', head: true })
    .eq('workout_id', ensured.workoutId);
  return addWorkoutExercise(ensured.workoutId, exerciseId, count ?? 0, {
    sets: fields?.sets ?? 3,
    reps: fields?.reps ?? '10',
    rest_seconds: fields?.rest_seconds ?? 60,
    notes: fields?.notes ?? null,
  });
}

export interface NewWorkoutInput {
  name: string;
  description?: string | null;
  estimated_duration_minutes?: number | null;
}

export async function addWorkout(
  programId: string,
  createdBy: string,
  input: NewWorkoutInput,
): Promise<MutationResult> {
  const { error } = await supabase.from('workouts').insert({
    program_id: programId,
    name: input.name.trim(),
    description: input.description?.trim() || null,
    estimated_duration_minutes: input.estimated_duration_minutes ?? null,
    created_by: createdBy,
  });
  return { success: !error, error: toUserMessage(error) };
}

/**
 * Deep-copy a workout (name, description, duration, and every exercise)
 * into a new one on the same program. The copy starts with no day assigned
 * · placing it on the source's day(s) would immediately collide with it.
 */
export async function duplicateWorkout(
  workout: WorkoutWithExercises,
  createdBy: string,
): Promise<MutationResult & { workout?: Workout }> {
  const { data: created, error: createErr } = await supabase
    .from('workouts')
    .insert({
      program_id: workout.program_id,
      name: `${workout.name} (копија)`,
      description: workout.description,
      estimated_duration_minutes: workout.estimated_duration_minutes,
      day_numbers: null,
      created_by: createdBy,
    })
    .select()
    .single();
  if (createErr || !created) {
    return { success: false, error: toUserMessage(createErr, 'Не успеа копирањето.') };
  }
  const newWorkout = created as Workout;

  if (workout.workout_exercises.length) {
    const { error: exErr } = await supabase.from('workout_exercises').insert(
      workout.workout_exercises.map((we) => ({
        workout_id: newWorkout.id,
        exercise_id: we.exercise_id,
        order_index: we.order_index,
        sets: we.sets,
        reps: we.reps,
        rest_seconds: we.rest_seconds,
        notes: we.notes,
          set_details: we.set_details ?? null,
      })),
    );
    if (exErr) {
      return { success: false, workout: newWorkout, error: toUserMessage(exErr) };
    }
  }
  return { success: true, workout: newWorkout };
}

export async function updateWorkout(
  id: string,
  patch: NewWorkoutInput,
): Promise<MutationResult> {
  const { error } = await supabase
    .from('workouts')
    .update({
      name: patch.name.trim(),
      description: patch.description?.trim() || null,
      estimated_duration_minutes: patch.estimated_duration_minutes ?? null,
    })
    .eq('id', id);
  return { success: !error, error: toUserMessage(error) };
}

export async function deleteWorkout(id: string): Promise<MutationResult> {
  const { error } = await supabase.from('workouts').delete().eq('id', id);
  return { success: !error, error: toUserMessage(error) };
}

// -------------------------- Workout exercises --------------------------

/** Full exercise library for the picker (ordered by Macedonian name). */
export async function listExercises(): Promise<Exercise[]> {
  const { data } = await supabase
    .from('exercises')
    .select('id, name_en, name_mk, description_mk, instructions_mk, muscle_groups, target, equipment, difficulty, youtube_url, video_url, video_url_male, video_url_female, thumbnail_url, is_starter_exercise, created_by, created_at')
    .order('name_mk', { ascending: true });
  return (data ?? []) as Exercise[];
}

export interface WorkoutExerciseFields {
  sets: number;
  reps: string;
  rest_seconds: number;
  notes?: string | null;
  set_details?: SetDetail[] | null;
}

export async function addWorkoutExercise(
  workoutId: string,
  exerciseId: string,
  orderIndex: number,
  fields: WorkoutExerciseFields,
): Promise<MutationResult> {
  const { error } = await supabase.from('workout_exercises').insert({
    workout_id: workoutId,
    exercise_id: exerciseId,
    order_index: orderIndex,
    sets: fields.sets,
    reps: fields.reps.trim(),
    rest_seconds: fields.rest_seconds,
    notes: fields.notes?.trim() || null,
  });
  return { success: !error, error: toUserMessage(error) };
}

export async function updateWorkoutExercise(
  id: string,
  fields: WorkoutExerciseFields,
): Promise<MutationResult> {
  const { error } = await supabase
    .from('workout_exercises')
    .update({
      sets: fields.sets,
      reps: fields.reps.trim(),
      rest_seconds: fields.rest_seconds,
      notes: fields.notes?.trim() || null,
      ...(fields.set_details !== undefined ? { set_details: fields.set_details } : {}),
    })
    .eq('id', id);
  return { success: !error, error: toUserMessage(error) };
}

export async function removeWorkoutExercise(id: string): Promise<MutationResult> {
  const { error } = await supabase.from('workout_exercises').delete().eq('id', id);
  return { success: !error, error: toUserMessage(error) };
}

/**
 * Persist a new ordering. Pass the rows in their intended order; each gets
 * an order_index of its position + 1. Writes only the rows whose index moved.
 */
export async function reorderWorkoutExercises(
  ordered: WorkoutExercise[],
): Promise<MutationResult> {
  const updates = ordered
    .map((row, idx) => ({ id: row.id, order_index: idx + 1, prev: row.order_index }))
    .filter((u) => u.order_index !== u.prev);

  for (const u of updates) {
    const { error } = await supabase
      .from('workout_exercises')
      .update({ order_index: u.order_index })
      .eq('id', u.id);
    if (error) return { success: false, error: toUserMessage(error) };
  }
  return { success: true };
}
