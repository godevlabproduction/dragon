/**
 * useExercises Hook
 * Fetch and filter exercises based on subscription tier
 */

import { useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { Exercise } from '../types/database';
import { useSubscriptionContext } from '../contexts/SubscriptionContext';

export const useExercises = (muscleGroup?: string) => {
  const { isPremium } = useSubscriptionContext();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Single useEffect that handles all fetching logic
  useEffect(() => {
    if (search) {
      searchExercises(search);
    } else {
      fetchExercises();
    }
  }, [isPremium, muscleGroup, search]);

  const fetchExercises = async () => {
    try {
      console.log('🔍 Fetching exercises...', { isPremium, muscleGroup });
      setLoading(true);
      setError(null);

      let query = supabase
        .from('exercises')
        .select('*')
        .order('name_mk', { ascending: true });

      // Filter by muscle group if specified
      if (muscleGroup && muscleGroup !== 'Сите') {
        query = query.contains('muscle_groups', [muscleGroup]);
      }

      // Free tier: only starter exercises (RLS will enforce this too)
      if (!isPremium) {
        query = query.eq('is_starter_exercise', true).limit(20);
      }

      const { data, error: fetchError } = await query;

      console.log('📊 Exercises fetched:', { count: data?.length, error: fetchError });

      if (fetchError) throw fetchError;

      setExercises(data || []);
    } catch (err: any) {
      console.error('❌ Error fetching exercises:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const searchExercises = async (query: string) => {
    if (!query) {
      await fetchExercises();
      return;
    }

    try {
      setLoading(true);
      let supabaseQuery = supabase
        .from('exercises')
        .select('*')
        .ilike('name_mk', `%${query}%`);

      if (!isPremium) {
        supabaseQuery = supabaseQuery.eq('is_starter_exercise', true).limit(20);
      }

      const { data, error: fetchError } = await supabaseQuery;

      if (fetchError) throw fetchError;

      setExercises(data || []);
    } catch (err: any) {
      console.error('❌ Error searching exercises:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return {
    exercises,
    loading,
    error,
    refetch: fetchExercises,
    search,
    setSearch,
  };
};
