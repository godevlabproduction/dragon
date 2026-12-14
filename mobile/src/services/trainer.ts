/**
 * The trainer new client conversations go to. More than one account can have
 * trainer access (a test login, for example), so "any trainer" is not good
 * enough · the coach is the one whose story the app shows (coach_story).
 */

import { supabase } from './supabase';

export const getMainTrainerId = async (): Promise<string | null> => {
  const { data: story, error: storyError } = await supabase
    .from('coach_story')
    .select('trainer_id')
    .limit(1)
    .maybeSingle();
  // A failed read must not fall through to another trainer account.
  if (storyError) throw storyError;
  if (story) return story.trainer_id;

  const { data: trainer, error } = await supabase
    .from('public_profiles')
    .select('id')
    .eq('is_trainer', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return trainer?.id ?? null;
};
