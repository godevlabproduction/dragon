/**
 * useMutedThreads · conversation mute, dual-written.
 *
 * A muted thread id (coach conversation or DM conversation) is cached in
 * AsyncStorage under '@muted_threads' for fast local reads (in-app unread
 * badge suppression, no network round-trip). The SAME state is also written
 * to the conversation row's `muted_by` array server-side, so the push
 * triggers (phase2j_push.sql / 007_server_side_mute.sql) can suppress OS
 * notifications for a muted thread too · the local-only version of this hook
 * silently let muted threads keep pushing.
 */

import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../services/supabase';

const STORAGE_KEY = '@muted_threads';

export type ThreadType = 'coach' | 'dm';

const TABLE_FOR: Record<ThreadType, 'conversations' | 'dm_conversations'> = {
  coach: 'conversations',
  dm: 'dm_conversations',
};

/** Read the muted set directly (for non-hook call sites like fetchers). */
export const getMutedThreadIds = async (): Promise<Set<string>> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter(v => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
};

export const useMutedThreads = () => {
  const [mutedIds, setMutedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let mounted = true;
    getMutedThreadIds().then(ids => {
      if (mounted) setMutedIds(ids);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const toggleMute = useCallback(async (threadId: string, type: ThreadType) => {
    // Re-read before writing so two screens toggling never clobber each other.
    const next = await getMutedThreadIds();
    const nowMuted = !next.has(threadId);
    if (nowMuted) next.add(threadId);
    else next.delete(threadId);
    setMutedIds(new Set(next));
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
    } catch {
      // storage failure · local state still applies for this session
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user.id;
      if (!userId) return;
      const table = TABLE_FOR[type];
      const { data: row } = await supabase.from(table).select('muted_by').eq('id', threadId).maybeSingle();
      const current: string[] = row?.muted_by ?? [];
      const nextMutedBy = nowMuted
        ? current.includes(userId) ? current : [...current, userId]
        : current.filter(id => id !== userId);
      await supabase.from(table).update({ muted_by: nextMutedBy }).eq('id', threadId);
    } catch {
      // server mute failure is non-fatal · local badge suppression still works
    }
  }, []);

  const isMuted = useCallback(
    (threadId?: string | null) => (threadId ? mutedIds.has(threadId) : false),
    [mutedIds]
  );

  return { mutedIds, isMuted, toggleMute };
};
