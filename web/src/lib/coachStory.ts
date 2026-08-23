/**
 * coachStory.ts · fetch/save the signed-in trainer's "story" content (hero
 * photo, bio, achievements, quotes) shown in the mobile app. One row per
 * trainer (coach_story.trainer_id, unique) — RLS lets the trainer read/write
 * only their own row; SettingsPage.tsx is the only writer.
 */

import { supabase } from '../services/supabase';
import { toUserMessage } from './errors';
import type { CoachStory } from '../types/database';

export async function getCoachStory(trainerId: string): Promise<{ data: CoachStory | null; error?: string }> {
  const { data, error } = await supabase
    .from('coach_story')
    .select('id, trainer_id, hero_photo_url, bio, achievements, quotes, updated_at')
    .eq('trainer_id', trainerId)
    .maybeSingle();
  if (error) return { data: null, error: toUserMessage(error) };
  return { data: data as CoachStory | null };
}

export async function saveCoachStory(
  trainerId: string,
  fields: { hero_photo_url?: string | null; bio?: string | null; achievements?: string[]; quotes?: string[] },
): Promise<{ success: boolean; error?: string }> {
  const { error } = await supabase
    .from('coach_story')
    .upsert({ trainer_id: trainerId, ...fields }, { onConflict: 'trainer_id' });
  if (error) return { success: false, error: toUserMessage(error) };
  return { success: true };
}
