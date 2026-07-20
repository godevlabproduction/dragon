/**
 * useProgress Hook
 * Track weight and progress entries
 */

import { useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { ProgressEntry } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';

export const useProgress = () => {
  const { user } = useAuthContext();
  const [entries, setEntries] = useState<ProgressEntry[]>([]);
  const [latestEntry, setLatestEntry] = useState<ProgressEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchProgressEntries();
    }
  }, [user]);

  const fetchProgressEntries = async () => {
    if (!user) return;

    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('progress_entries')
        .select('*')
        .eq('user_id', user.id)
        .order('date', { ascending: false })
        .limit(90);

      if (fetchError) throw fetchError;

      setEntries(data || []);
      setLatestEntry(data && data.length > 0 ? data[0] : null);
    } catch (err: any) {
      console.error('❌ Error fetching progress:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const addProgressEntry = async (weight: number, notes?: string) => {
    if (!user) return { success: false, error: 'Not authenticated' };

    try {
      const today = new Date().toISOString().split('T')[0];

      const { data, error: insertError } = await supabase
        .from('progress_entries')
        .insert({
          user_id: user.id,
          date: today,
          weight_kg: weight,
          notes,
        })
        .select()
        .single();

      if (insertError) throw insertError;

      await fetchProgressEntries();
      return { success: true, data };
    } catch (err: any) {
      console.error('❌ Error adding progress:', err);
      return { success: false, error: err.message };
    }
  };

  return {
    entries,
    latestEntry,
    loading,
    error,
    addEntry: addProgressEntry,
    refetch: fetchProgressEntries,
  };
};
