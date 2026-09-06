/**
 * useCoachStory · the trainer's bio/achievements/quotes/hero photo
 * (coach_story table, public read via RLS). Deliberately does NOT depend
 * on useAuthContext/user — this loads on the pre-login Welcome screen too
 * (no session exists there), and Dragon is single-coach, so there's no
 * trainerId to look up client-side; just fetch the one row.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { toUserMessage } from '../utils/errors';
import type { CoachStory } from '../types/database';

export const useCoachStory = () => {
  const [story, setStory] = useState<CoachStory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('coach_story')
      .select('id, trainer_id, hero_photo_url, bio, achievements, quotes, updated_at')
      .limit(1)
      .maybeSingle();
    if (err) setError(toUserMessage(err));
    setStory((data as CoachStory) ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { story, loading, error, refetch };
};
