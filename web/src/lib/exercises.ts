/**
 * exercises.ts — CRUD hook over the `exercises` library (same table + RLS as
 * the mobile trainer mode). Handles the youtube_url / video_url CHECK
 * constraint client-side (a YouTube link goes to youtube_url, a direct
 * .mp4 / r2.dev link goes to video_url).
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export interface ExerciseRow {
  id: string;
  name_en: string;
  name_mk: string;
  description_mk: string | null;
  muscle_groups: string[];
  difficulty: Difficulty;
  youtube_url: string | null;
  video_url: string | null;
  thumbnail_url: string | null;
  is_starter_exercise: boolean;
  created_by: string;
  created_at: string;
}

export interface ExerciseInput {
  name_mk: string;
  name_en: string;
  description_mk: string | null;
  muscle_groups: string[];
  difficulty: Difficulty;
  /** Raw single URL field from the form — split into youtube/video below. */
  media_url: string;
  thumbnail_url: string | null;
  is_starter_exercise: boolean;
}

/** Selectable muscle groups (mirrors MUSCLE_GROUPS_MK minus the "Сите" filter). */
export const MUSCLE_GROUPS_MK = [
  'Гради',
  'Раце',
  'Рамена',
  'Грб',
  'Нозе',
  'Стомак',
  'Глутеус',
  'Кардио',
];

export const DIFFICULTY_OPTIONS: { value: Difficulty; label: string }[] = [
  { value: 'beginner', label: 'Почетник' },
  { value: 'intermediate', label: 'Среден' },
  { value: 'advanced', label: 'Напреден' },
];

export const difficultyLabel = (value: Difficulty): string =>
  DIFFICULTY_OPTIONS.find((o) => o.value === value)?.label ?? value;

const isDirectVideoUrl = (url: string): boolean => url.endsWith('.mp4') || url.includes('r2.dev');

interface Result {
  success: boolean;
  error?: string;
}

/** Map the single form URL into { video_url, youtube_url } per the DB CHECK. */
const splitMediaUrl = (raw: string): { video_url: string | null; youtube_url: string | null } => {
  const trimmed = raw.trim();
  if (!trimmed) return { video_url: null, youtube_url: null };
  return isDirectVideoUrl(trimmed)
    ? { video_url: trimmed, youtube_url: null }
    : { video_url: null, youtube_url: trimmed };
};

export const useExercises = () => {
  const [exercises, setExercises] = useState<ExerciseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { data, error: fetchError } = await supabase
        .from('exercises')
        .select('*')
        .order('name_mk', { ascending: true });
      if (fetchError) throw fetchError;
      setExercises((data as ExerciseRow[]) ?? []);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Грешка при вчитување на вежбите.';
      console.error('❌ useExercises:', message);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const createExercise = async (input: ExerciseInput, createdBy: string): Promise<Result> => {
    const { media_url, ...rest } = input;
    const { error: insertError } = await supabase
      .from('exercises')
      .insert({ ...rest, ...splitMediaUrl(media_url), created_by: createdBy });
    if (!insertError) await refetch();
    return { success: !insertError, error: insertError?.message };
  };

  const updateExercise = async (id: string, input: ExerciseInput): Promise<Result> => {
    const { media_url, ...rest } = input;
    const { error: updateError } = await supabase
      .from('exercises')
      .update({ ...rest, ...splitMediaUrl(media_url) })
      .eq('id', id);
    if (!updateError) await refetch();
    return { success: !updateError, error: updateError?.message };
  };

  const deleteExercise = async (id: string): Promise<Result> => {
    const { error: deleteError } = await supabase.from('exercises').delete().eq('id', id);
    if (deleteError) {
      // 23503 = FK violation: the exercise is referenced by a workout.
      const message =
        (deleteError as { code?: string }).code === '23503'
          ? 'Вежбата се користи во тренинг и не може да се избрише.'
          : deleteError.message;
      return { success: false, error: message };
    }
    await refetch();
    return { success: true };
  };

  return { exercises, loading, error, refetch, createExercise, updateExercise, deleteExercise };
};
