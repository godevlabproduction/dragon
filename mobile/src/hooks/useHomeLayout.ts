/**
 * useHomeLayout · resolves the user's Home dashboard layout (order + which
 * cards are visible) from their profile, and saves changes back to it.
 */

import { useCallback, useMemo } from 'react';
import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { HomeLayoutItem, resolveLayout } from '../components/home/homeLayout';
import { toUserMessage } from '../utils/errors';

export const useHomeLayout = () => {
  const { profile, user, refreshProfile } = useAuthContext();

  // Full ordered layout (all cards, each with its visible flag).
  const layout = useMemo(
    () => resolveLayout(profile?.home_layout),
    [profile?.home_layout]
  );

  const visibleCards = useMemo(
    () => layout.filter(item => item.visible),
    [layout]
  );

  const save = useCallback(
    async (next: HomeLayoutItem[]): Promise<{ success: boolean; error?: string }> => {
      if (!user) return { success: false, error: 'Не сте најавени' };
      const { error } = await supabase
        .from('profiles')
        .update({ home_layout: next })
        .eq('id', user.id);
      if (error) return { success: false, error: toUserMessage(error) };
      await refreshProfile();
      return { success: true };
    },
    [user, refreshProfile]
  );

  return { layout, visibleCards, save };
};
