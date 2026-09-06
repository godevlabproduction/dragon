/**
 * useGamification · streak / XP / achievement stats via the
 * get_gamification RPC. Pass a userId to view someone else's stats
 * (returns null unless they share progress or the caller is the trainer).
 */

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { GamificationStats } from '../utils/gamification';
import { toUserMessage } from '../utils/errors';

export const useGamification = (userId?: string) => {
  const { user } = useAuthContext();
  const [stats, setStats] = useState<GamificationStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const target = userId || user?.id;

  const fetchStats = useCallback(async () => {
    if (!target) return;
    try {
      setError(null);
      const { data, error: rpcError } = await supabase.rpc('get_gamification', {
        target,
      });
      if (rpcError) throw rpcError;
      setStats(data as GamificationStats | null);
      if (data) console.log('🏆 Gamification loaded:', data.xp, 'XP,', data.current_streak_weeks, 'week streak');
    } catch (err: any) {
      console.error('❌ Error fetching gamification:', err);
      setError(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [target]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return { stats, loading, error, refetch: fetchStats };
};
