/**
 * useThreadMessages · shared message-list state for the coach chat (useChat)
 * and friend DMs (useDmChat).
 *
 * Owns three concerns so both chats behave identically:
 * 1. Optimistic sends · a message is appended locally with a temp id and
 *    local_status 'sending', swapped for the server row on success, or marked
 *    'failed' with retry/discard. The insert closure is kept per temp id so
 *    retry re-runs the exact same insert.
 * 2. Dedupe · realtime echoes and refetched pages are deduped by id; a
 *    confirmed-ids set catches the race where the realtime INSERT for our own
 *    send arrives around the same time as the insert response.
 * 3. Pagination merging · older pages are prepended, skipping ids already in
 *    the list.
 */

import { useCallback, useRef, useState } from 'react';

export type LocalSendStatus = 'sending' | 'failed';

export type WithSendState<T> = T & { local_status?: LocalSendStatus };

export interface ThreadMessageBase {
  id: string;
  created_at: string;
}

export type SendRunner<T> = () => Promise<{ data: T | null; error: string | null }>;

export interface SendResult {
  success: boolean;
  error?: string;
}

/** Messages fetched per page (initial load and each older page). */
export const CHAT_PAGE_SIZE = 50;

const TEMP_PREFIX = 'temp-';

export const makeTempId = () =>
  `${TEMP_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export const isTempId = (id: string) => id.startsWith(TEMP_PREFIX);

export function useThreadMessages<T extends ThreadMessageBase>() {
  const [messages, setMessages] = useState<WithSendState<T>[]>([]);
  /** tempId -> insert closure, so a failed send can be re-run verbatim. */
  const runnersRef = useRef<Map<string, SendRunner<T>>>(new Map());
  /** Server ids placed (or about to be placed) by our own send path. */
  const confirmedIdsRef = useRef<Set<string>>(new Set());

  const reset = useCallback(() => {
    setMessages([]);
    runnersRef.current.clear();
    confirmedIdsRef.current.clear();
  }, []);

  /** Replace the list with the newest page (ascending order). */
  const setInitial = useCallback((rows: T[]) => {
    setMessages(rows);
  }, []);

  /** Prepend an older page (ascending order), skipping already-known ids. */
  const prependOlder = useCallback((rows: T[]) => {
    setMessages(prev => {
      const known = new Set(prev.map(m => m.id));
      const fresh = rows.filter(r => !known.has(r.id));
      return fresh.length ? [...fresh, ...prev] : prev;
    });
  }, []);

  /** Append a realtime INSERT, deduped against our own optimistic sends. */
  const appendIncoming = useCallback((row: T) => {
    if (confirmedIdsRef.current.has(row.id)) return;
    setMessages(prev => (prev.some(m => m.id === row.id) ? prev : [...prev, row]));
  }, []);

  const settleSend = useCallback(
    (tempId: string, data: T | null, error: string | null): SendResult => {
      if (!data || error) {
        setMessages(prev =>
          prev.map(m => (m.id === tempId ? { ...m, local_status: 'failed' as const } : m))
        );
        return { success: false, error: error ?? 'send failed' };
      }
      confirmedIdsRef.current.add(data.id);
      runnersRef.current.delete(tempId);
      setMessages(prev => {
        // Drop a realtime echo that may have landed before the insert resolved,
        // then swap the optimistic row for the server row in place.
        const withoutEcho = prev.filter(m => m.id !== data.id);
        return withoutEcho.map(m => (m.id === tempId ? (data as WithSendState<T>) : m));
      });
      return { success: true };
    },
    []
  );

  /**
   * Append `optimistic` (with a temp id) as 'sending', run the insert, and
   * settle: swap in the server row on success, mark 'failed' otherwise.
   */
  const sendOptimistic = useCallback(
    async (optimistic: T, run: SendRunner<T>): Promise<SendResult> => {
      const tempId = optimistic.id;
      runnersRef.current.set(tempId, run);
      setMessages(prev => [...prev, { ...optimistic, local_status: 'sending' as const }]);
      try {
        const { data, error } = await run();
        return settleSend(tempId, data, error);
      } catch (err: any) {
        return settleSend(tempId, null, err?.message ?? 'send failed');
      }
    },
    [settleSend]
  );

  /** Re-run the stored insert for a failed optimistic message. */
  const retrySend = useCallback(
    async (tempId: string): Promise<SendResult> => {
      const run = runnersRef.current.get(tempId);
      if (!run) return { success: false, error: 'unknown message' };
      setMessages(prev =>
        prev.map(m => (m.id === tempId ? { ...m, local_status: 'sending' as const } : m))
      );
      try {
        const { data, error } = await run();
        return settleSend(tempId, data, error);
      } catch (err: any) {
        return settleSend(tempId, null, err?.message ?? 'send failed');
      }
    },
    [settleSend]
  );

  /** Remove a failed optimistic message locally. */
  const discardSend = useCallback((tempId: string) => {
    runnersRef.current.delete(tempId);
    setMessages(prev => prev.filter(m => m.id !== tempId));
  }, []);

  /** Drop a row by id (unsent locally or deleted remotely). No-op if absent. */
  const removeMessage = useCallback((id: string) => {
    setMessages(prev => (prev.some(m => m.id === id) ? prev.filter(m => m.id !== id) : prev));
  }, []);

  /** Merge a realtime UPDATE (read_at, reactions, edited content, ...) into
   * the matching row in place. No-op if the row isn't loaded (e.g. it's on
   * an older, not-yet-fetched page). */
  const updateMessage = useCallback((row: T) => {
    setMessages(prev => {
      const idx = prev.findIndex(m => m.id === row.id);
      if (idx === -1) return prev;
      const next = prev.slice();
      next[idx] = { ...next[idx], ...row };
      return next;
    });
  }, []);

  return {
    messages,
    reset,
    setInitial,
    prependOlder,
    appendIncoming,
    sendOptimistic,
    retrySend,
    discardSend,
    removeMessage,
    updateMessage,
  };
}
