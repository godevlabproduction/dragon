/**
 * useHydration Hook
 * Track today's water intake (water_intake)
 */

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../services/supabase';
import { WaterIntake } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';
import { toUserMessage } from '../utils/errors';

export const useHydration = () => {
  const { user } = useAuthContext();
  const [entries, setEntries] = useState<WaterIntake[]>([]);
  const [totalMl, setTotalMl] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Memoized so focus-refetch consumers (home cards) get a stable callback.
  const fetchWaterIntake = useCallback(async () => {
    if (!user) return;

    try {
      setLoading(true);
      setError(null);

      const today = localDateString();

      const { data, error: fetchError } = await supabase
        .from('water_intake')
        .select('*')
        .eq('user_id', user.id)
        .eq('logged_at', today)
        .order('created_at', { ascending: true });

      if (fetchError) throw fetchError;

      setEntries(data || []);
      setTotalMl((data || []).reduce((sum, entry) => sum + entry.amount_ml, 0));
    } catch (err: any) {
      console.error('❌ Error fetching water intake:', err);
      setError(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchWaterIntake();
    }
  }, [user, fetchWaterIntake]);

  const addWater = async (amountMl: number = 250) => {
    if (!user) return { success: false, error: 'Not authenticated' };

    try {
      const today = localDateString();

      const { error: insertError } = await supabase.from('water_intake').insert({
        user_id: user.id,
        logged_at: today,
        amount_ml: amountMl,
      });

      if (insertError) throw insertError;

      await fetchWaterIntake();
      return { success: true };
    } catch (err: any) {
      console.error('❌ Error adding water intake:', err);
      return { success: false, error: toUserMessage(err) };
    }
  };

  const undoLast = async () => {
    if (!user) return { success: false, error: 'Not authenticated' };

    if (entries.length === 0) {
      return { success: false, error: 'No entries to undo' };
    }

    try {
      const lastEntry = entries[entries.length - 1];

      const { error: deleteError } = await supabase
        .from('water_intake')
        .delete()
        .eq('id', lastEntry.id)
        .eq('user_id', user.id);

      if (deleteError) throw deleteError;

      await fetchWaterIntake();
      return { success: true };
    } catch (err: any) {
      console.error('❌ Error undoing water intake:', err);
      return { success: false, error: toUserMessage(err) };
    }
  };

  return {
    totalMl,
    loading,
    error,
    addWater,
    undoLast,
    refetch: fetchWaterIntake,
  };
};
