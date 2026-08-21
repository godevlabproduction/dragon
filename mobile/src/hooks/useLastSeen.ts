/**
 * useLastSeen · polls another user's presence heartbeat (profiles.last_seen_at,
 * stamped by AuthContext) and returns a display string, WhatsApp-style:
 * "Онлајн" while recent, else "Активен пред Xm/ч/дена". Reads through
 * public_profiles (not profiles directly) since two ordinary clients can't
 * read each other's raw profiles row under RLS, but that view is broadly
 * readable and now carries last_seen_at too.
 */

import { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';

// A bit above the 90s heartbeat interval so a missed beat doesn't instantly
// flip someone from "Онлајн" to "Активен пред 1 мин".
const ONLINE_WINDOW_MS = 2 * 60 * 1000;
const POLL_MS = 60 * 1000;

export const formatLastSeen = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  const diffMs = Date.now() - new Date(iso).getTime();
  if (diffMs < ONLINE_WINDOW_MS) return 'Онлајн';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `Активен пред ${mins} мин`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Активен пред ${hours} ч`;
  const days = Math.floor(hours / 24);
  return `Активен пред ${days} ${days === 1 ? 'ден' : 'дена'}`;
};

export const useLastSeen = (userId: string | null | undefined): string | null => {
  const [lastSeenAt, setLastSeenAt] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      setLastSeenAt(null);
      return;
    }
    let cancelled = false;
    const fetchOnce = () => {
      supabase
        .from('public_profiles')
        .select('last_seen_at')
        .eq('id', userId)
        .maybeSingle()
        .then(({ data }) => {
          if (!cancelled) setLastSeenAt((data as any)?.last_seen_at ?? null);
        });
    };
    fetchOnce();
    const interval = setInterval(fetchOnce, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [userId]);

  return formatLastSeen(lastSeenAt);
};
