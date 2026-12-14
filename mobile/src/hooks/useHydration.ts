/**
 * useHydration Hook
 * Track today's water intake (water_intake)
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../services/supabase';
import { WaterIntake } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';
import { toUserMessage } from '../utils/errors';

interface HydrationResult {
  success: boolean;
  error?: string;
  /** The tap was skipped (nothing to undo, or another change is running). */
  ignored?: boolean;
}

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

  // One change at a time · a second quick tap would act on the old list.
  const busyRef = useRef(false);

  const addWater = async (amountMl: number = 250): Promise<HydrationResult> => {
    if (!user) return { success: false, error: 'Not authenticated' };
    if (busyRef.current) return { success: false, ignored: true };
    busyRef.current = true;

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
    } finally {
      busyRef.current = false;
    }
  };

  const undoLast = async (): Promise<HydrationResult> => {
    if (!user) return { success: false, error: 'Not authenticated' };

    if (busyRef.current || entries.length === 0) {
      return { success: false, ignored: true };
    }
    busyRef.current = true;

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
    } finally {
      busyRef.current = false;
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
