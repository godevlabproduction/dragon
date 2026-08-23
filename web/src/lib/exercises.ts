/**
 * exercises.ts · CRUD hook over the `exercises` library (same table + RLS as
 * the mobile trainer mode). Videos are uploaded to Cloudflare R2 and stored as
 * `video_url` (an R2 public URL); `youtube_url` is no longer used and is always
 * cleared on save.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { toUserMessage } from './errors';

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
  /** R2 public URL of the uploaded demo video (null = no video yet). */
  video_url: string | null;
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

interface Result {
  success: boolean;
  error?: string;
}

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
        .select('id, name_en, name_mk, description_mk, instructions_mk, muscle_groups, target, equipment, difficulty, youtube_url, video_url, video_url_male, video_url_female, thumbnail_url, is_starter_exercise, created_by, created_at')
        .order('name_mk', { ascending: true });
      if (fetchError) throw fetchError;
      setExercises((data as ExerciseRow[]) ?? []);
    } catch (err) {
      const message = toUserMessage(err, 'Грешка при вчитување на вежбите.');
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
    const { error: insertError } = await supabase
      .from('exercises')
      .insert({ ...input, youtube_url: null, created_by: createdBy });
    if (!insertError) await refetch();
    return { success: !insertError, error: toUserMessage(insertError) };
  };

  const updateExercise = async (id: string, input: ExerciseInput): Promise<Result> => {
    const { error: updateError } = await supabase
      .from('exercises')
      .update({ ...input, youtube_url: null })
      .eq('id', id);
    if (!updateError) await refetch();
    return { success: !updateError, error: toUserMessage(updateError) };
  };

  const deleteExercise = async (id: string): Promise<Result> => {
    const { error: deleteError } = await supabase.from('exercises').delete().eq('id', id);
    if (deleteError) {
      // 23503 = FK violation: the exercise is referenced by a workout.
      const message =
        (deleteError as { code?: string }).code === '23503'
          ? 'Вежбата се користи во тренинг и не може да се избрише.'
          : toUserMessage(deleteError);
      return { success: false, error: message };
    }
    await refetch();
    return { success: true };
  };

  return { exercises, loading, error, refetch, createExercise, updateExercise, deleteExercise };
};
