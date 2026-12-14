/**
 * useProgress Hook
 * Track weight and progress entries
 */

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../services/supabase';
import { ProgressEntry } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';
import { toUserMessage } from '../utils/errors';

export const useProgress = () => {
  const { user } = useAuthContext();
  const [entries, setEntries] = useState<ProgressEntry[]>([]);
  const [latestEntry, setLatestEntry] = useState<ProgressEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Memoized so focus-refetch consumers (home cards) get a stable callback.
  // Resolves to false when the fetch failed; the last known entries stay.
  const fetchProgressEntries = useCallback(async (): Promise<boolean> => {
    if (!user) return true;

    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('progress_entries')
        .select('*')
        .eq('user_id', user.id)
        .order('date', { ascending: false })
        .limit(365);

      if (fetchError) throw fetchError;

      setEntries(data || []);
      setLatestEntry(data && data.length > 0 ? data[0] : null);
      return true;
    } catch (err: any) {
      console.error('❌ Error fetching progress:', err);
      setError(toUserMessage(err));
      return false;
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchProgressEntries();
    }
  }, [user, fetchProgressEntries]);

  const addProgressEntry = async (weight: number, notes?: string, date?: string) => {
    if (!user) return { success: false, error: 'Not authenticated' };

    try {
      const targetDate = date ?? localDateString();

      // One entry per user per day (unique user_id+date) · re-logging the same
      // day updates it instead of failing with 23505.
      const { data, error: insertError } = await supabase
        .from('progress_entries')
        .upsert(
          {
            user_id: user.id,
            date: targetDate,
            weight_kg: weight,
            notes,
          },
          { onConflict: 'user_id,date' },
        )
        .select()
        .single();

      if (insertError) throw insertError;

      await fetchProgressEntries();
      return { success: true, data };
    } catch (err: any) {
      console.error('❌ Error adding progress:', err);
      return { success: false, error: toUserMessage(err) };
    }
  };

  const updateProgressEntry = async (
    id: string,
    changes: { weight_kg: number; notes: string | null; date: string }
  ) => {
    if (!user) return { success: false, error: 'Not authenticated' };
    try {
      const { error: updateError } = await supabase
        .from('progress_entries')
        .update(changes)
        .eq('id', id)
        .eq('user_id', user.id);
      if (updateError) throw updateError;
      await fetchProgressEntries();
      return { success: true };
    } catch (err: any) {
      console.error('❌ Error updating progress entry:', err);
      return {
        success: false,
        error:
          err?.code === '23505' ? 'За тој ден веќе има внесено мерење.' : toUserMessage(err),
      };
    }
  };

  const deleteProgressEntry = async (id: string) => {
    if (!user) return { success: false, error: 'Not authenticated' };
    try {
      const { error: deleteError } = await supabase
        .from('progress_entries')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);
      if (deleteError) throw deleteError;
      await fetchProgressEntries();
      return { success: true };
    } catch (err: any) {
      console.error('❌ Error deleting progress entry:', err);
      return { success: false, error: toUserMessage(err) };
    }
  };

  return {
    entries,
    latestEntry,
    loading,
    error,
    addEntry: addProgressEntry,
    updateEntry: updateProgressEntry,
    deleteEntry: deleteProgressEntry,
    refetch: fetchProgressEntries,
  };
};
