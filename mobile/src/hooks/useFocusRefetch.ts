/**
 * useFocusRefetch · focus-triggered refetch with a staleness guard (P8).
 *
 * The old pattern (`useFocusEffect(() => refetch())`) hit the network on
 * EVERY tab focus. This only refetches when the last fetch is older than
 * `staleMs` (default 30s), so tab-hopping stops spamming Supabase.
 */

import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';

export const useFocusRefetch = (refetch: () => void | Promise<unknown>, staleMs = 30_000) => {
  const lastRunRef = useRef(0);

  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (now - lastRunRef.current < staleMs) return;
      lastRunRef.current = now;
      void refetch();
    }, [refetch, staleMs])
  );
};

export default useFocusRefetch;
