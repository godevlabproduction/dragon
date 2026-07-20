/**
 * useFoods Hook
 * Debounced search over the `foods` reference table (name_mk ilike).
 */

import { useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase';
import { Food } from '../types/database';

export const useFoods = () => {
  const [results, setResults] = useState<Food[]>([]);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const search = (q: string) => {
    if (timer.current) clearTimeout(timer.current);
    const query = q.trim();
    if (query.length < 2) {
      setResults([]);
      return;
    }
    timer.current = setTimeout(async () => {
      setLoading(true);
      const { data } = await supabase
        .from('foods')
        .select('*')
        .ilike('name_mk', `%${query}%`)
        .order('name_mk')
        .limit(15);
      setResults(data ?? []);
      setLoading(false);
    }, 250);
  };

  return { results, search, loading };
};
