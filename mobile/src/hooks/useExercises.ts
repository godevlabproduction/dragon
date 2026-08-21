/**
 * useExercises Hook
 *
 * Fetches the full exercise catalog ONCE and caches it at module level, then
 * filters client-side (muscle group + debounced search on name_mk OR
 * name_en). At 710 exercises a single ordered fetch is cheap and every later
 * chip tap / keystroke is instant, with no network chatter.
 *
 * Callers:
 *  - ExercisesScreen: exercises, loading, error, refetch, search, setSearch, totalCount
 *  - ExerciseDetailScreen: exercises, loading (no muscleGroup, no search)
 *  - ExerciseEditorScreen (trainer): full catalog via { includeAll: true }
 */

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { supabase } from '../services/supabase';
import { Exercise } from '../types/database';
import { MUSCLE_GROUPS_MK } from '../utils/constants';

const ALL_GROUP = MUSCLE_GROUPS_MK[0]; // 'Сите'
const SEARCH_DEBOUNCE_MS = 200;
const FETCH_ERROR_MK =
  'Вежбите не се вчитаа. Проверете ја интернет врската и обидете се повторно.';

/** Module-level cache · one catalog fetch, shared by all screens. */
let catalogCache: Exercise[] | null = null;
/** In-flight request shared between concurrently mounted hook instances. */
let inflight: Promise<Exercise[]> | null = null;

const fetchCatalog = async (): Promise<Exercise[]> => {
  const { data, error } = await supabase
    .from('exercises')
    .select('*')
    .order('name_mk', { ascending: true });

  if (error) throw error;
  return data ?? [];
};

interface UseExercisesOptions {
  /** Accepted for call-site compatibility; the catalog is always full now. */
  includeAll?: boolean;
}

export const useExercises = (
  muscleGroup?: string,
  target?: string,
  _options?: UseExercisesOptions
) => {
  const [catalog, setCatalog] = useState<Exercise[]>(catalogCache ?? []);
  const [loading, setLoading] = useState(catalogCache === null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** Loads the catalog. Never rejects · errors land in the `error` state. */
  const load = useCallback(
    async (force = false): Promise<void> => {
      if (!force && catalogCache !== null) {
        if (mountedRef.current) {
          setCatalog(catalogCache);
          setLoading(false);
          setError(null);
        }
        return;
      }

      try {
        if (mountedRef.current) {
          setLoading(true);
          setError(null);
        }

        // Reuse an identical in-flight request (e.g. list + detail mounted).
        if (force || !inflight) {
          const promise = fetchCatalog();
          inflight = promise;
          promise.finally(() => {
            if (inflight === promise) inflight = null;
          }).catch(() => {}); // handled by awaiters below
        }
        const data = await inflight!;

        catalogCache = data;
        if (mountedRef.current) setCatalog(data);
      } catch (err) {
        console.error('Error fetching exercises:', err);
        if (mountedRef.current) setError(FETCH_ERROR_MK);
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Debounced search · the raw `search` drives the input, filtering waits.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  /** Catalog narrowed to the selected muscle group (before target/search). */
  const groupFiltered = useMemo(() => {
    if (muscleGroup && muscleGroup !== ALL_GROUP) {
      return catalog.filter(e => e.muscle_groups?.includes(muscleGroup));
    }
    return catalog;
  }, [catalog, muscleGroup]);

  /** Distinct raw `target` values present in the selected muscle group. */
  const targets = useMemo(() => {
    const set = new Set<string>();
    for (const e of groupFiltered) {
      const t = e.target?.trim();
      if (t) set.add(t);
    }
    return Array.from(set).sort();
  }, [groupFiltered]);

  const exercises = useMemo(() => {
    let list = groupFiltered;

    if (target) {
      list = list.filter(e => e.target?.trim() === target);
    }

    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      list = list.filter(
        e =>
          e.name_mk?.toLowerCase().includes(q) ||
          e.name_en?.toLowerCase().includes(q)
      );
    }

    return list;
  }, [groupFiltered, target, debouncedSearch]);

  const refetch = useCallback((): Promise<void> => load(true), [load]);

  return {
    exercises,
    /** Distinct sub-muscle (`target`) values in the selected muscle group. */
    targets,
    /** Catalog size before muscle group / search filtering. */
    totalCount: catalog.length,
    loading,
    error,
    refetch,
    search,
    setSearch,
  };
};
