/**
 * Friend DMs: thread list (useDmThreads) and a single chat (useDmChat).
 * Separate from the coach chat (useChat) · different tables and rules.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { DmConversation, DmMessage, PublicProfile } from '../types/social';
import {
  useThreadMessages,
  makeTempId,
  CHAT_PAGE_SIZE,
} from './useThreadMessages';
import { getMutedThreadIds } from './useMutedThreads';
import { toUserMessage } from '../utils/errors';
import { messagePreview, type PreviewableMessage } from '../utils/messagePreview';

export const useDmThreads = () => {
  const { user } = useAuthContext();
  const [threads, setThreads] = useState<DmConversation[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchThreads = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('dm_conversations')
        .select('*, dm_messages(content, media_type, card)')
        .or(`user_one.eq.${user.id},user_two.eq.${user.id}`)
        // Only the last message of each thread, for the preview line.
        .order('created_at', { referencedTable: 'dm_messages', ascending: false })
        .limit(1, { referencedTable: 'dm_messages' })
        .order('last_message_at', { ascending: false, nullsFirst: false });

      if (error) throw error;
      const convs = (data || []) as (DmConversation & { dm_messages?: PreviewableMessage[] })[];
      if (!convs.length) {
        setThreads([]);
        return;
      }

      const otherIds = convs.map(c => (c.user_one === user.id ? c.user_two : c.user_one));
      const convIds = convs.map(c => c.id);

      const muted = await getMutedThreadIds();
      const [{ data: profiles }, { data: unread }] = await Promise.all([
        supabase.from('public_profiles').select('*').in('id', otherIds),
        supabase
          .from('dm_messages')
          .select('conversation_id')
          .in('conversation_id', convIds)
          .neq('sender_id', user.id)
          .is('read_at', null),
      ]);

      const profileMap: Record<string, PublicProfile> = Object.fromEntries(
        (profiles || []).map(p => [p.id, p])
      );
      const unreadByConv: Record<string, number> = {};
      (unread || []).forEach(m => {
        unreadByConv[m.conversation_id] = (unreadByConv[m.conversation_id] || 0) + 1;
      });

      setThreads(
        convs.map(({ dm_messages, ...c }) => ({
          ...c,
          other: profileMap[c.user_one === user.id ? c.user_two : c.user_one],
          last_message: messagePreview(dm_messages?.[0]) ?? undefined,
          // Muted threads keep their messages but never show an unread badge.
          unread_count: muted.has(c.id) ? 0 : unreadByConv[c.id] || 0,
        }))
      );
      console.log('💬 DM threads loaded:', convs.length);
    } catch (err) {
      console.error('❌ Error fetching DM threads:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchThreads();
  }, [fetchThreads]);

  return { threads, loading, refetch: fetchThreads };
};

/** Combined unread count for the header badge: coach chat + friend DMs. */
export const useUnreadMessagesTotal = () => {
  const { user } = useAuthContext();
  const [total, setTotal] = useState(0);

  const refetch = useCallback(async () => {
    if (!user) return;
    try {
      // Locally muted threads are excluded from the header badge.
      const muted = await getMutedThreadIds();

      // coach chat: messages addressed to me, unread (counted per
      // conversation so muted threads can be skipped)
      const { data: coachRows } = await supabase
        .from('messages')
        .select('conversation_id')
        .eq('recipient_id', user.id)
        .is('read_at', null);
      const coachUnread = (coachRows || []).filter(m => !muted.has(m.conversation_id)).length;

      // friend DMs: unread in my conversations from the other side
      const { data: convs } = await supabase
        .from('dm_conversations')
        .select('id')
        .or(`user_one.eq.${user.id},user_two.eq.${user.id}`);
      const visibleConvIds = (convs || []).map(c => c.id).filter(id => !muted.has(id));
      let dmUnread = 0;
      if (visibleConvIds.length) {
        const { count } = await supabase
          .from('dm_messages')
          .select('id', { count: 'exact', head: true })
          .in('conversation_id', visibleConvIds)
          .neq('sender_id', user.id)
          .is('read_at', null);
        dmUnread = count || 0;
      }
      setTotal(coachUnread + dmUnread);
    } catch (err) {
      console.error('❌ Error counting unread messages:', err);
    }
  }, [user?.id]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { total, refetch };
};

/** Open (or create) the canonical conversation with another user. */
export const useDmChat = (otherUserId: string) => {
  const { user } = useAuthContext();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const oldestAtRef = useRef<string | null>(null);
  const hasMoreRef = useRef(true);
  const loadingOlderRef = useRef(false);

  // Typing indicator · see useChat.ts for the same broadcast-only pattern.
  const [otherTyping, setOtherTyping] = useState(false);
  const typingClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef(0);

  // Live-reconnect plumbing · see useChat.ts for why this exists: the
  // realtime socket can go quiet (backgrounding, a screen lock, a flaky
  // cellular handoff) without the channel ever reporting it, so new DMs
  // silently stop arriving until something remounts the hook.
  const activeConvIdRef = useRef<string | null>(null);
  const newestAtRef = useRef<string | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    messages,
    reset,
    setInitial,
    prependOlder,
    appendIncoming,
    updateMessage,
    sendOptimistic,
    retrySend,
    discardSend,
    removeMessage,
  } = useThreadMessages<DmMessage>();

  const markAsRead = useCallback(async (messageIds: string[]) => {
    if (!messageIds.length) return;
    const { error: readError } = await supabase
      .from('dm_messages')
      .update({ read_at: new Date().toISOString() })
      .in('id', messageIds);
    if (readError) console.error('❌ Error marking DM read:', readError);
  }, []);

  /** Fetch anything inserted after the newest DM we already have. */
  const catchUp = useCallback(
    async (convId: string) => {
      try {
        let query = supabase
          .from('dm_messages')
          .select('*')
          .eq('conversation_id', convId)
          .order('created_at', { ascending: true })
          .limit(CHAT_PAGE_SIZE);
        if (newestAtRef.current) query = query.gt('created_at', newestAtRef.current);
        const { data, error: catchUpError } = await query;
        if (catchUpError) throw catchUpError;
        const rows = (data || []) as DmMessage[];
        rows.forEach(row => appendIncoming(row));
        // They are on screen now, same as a DM that arrives live.
        await markAsRead(rows.filter(m => m.sender_id !== user?.id && !m.read_at).map(m => m.id));
      } catch (err) {
        console.error('❌ Error catching up DMs:', err);
      }
    },
    [appendIncoming, markAsRead, user?.id]
  );

  /** (Re)build the realtime channel for one DM conversation. */
  const subscribeChannel = useCallback(
    (convId: string) => {
      channelRef.current?.unsubscribe();
      channelRef.current = supabase
        .channel(`dm:${convId}:${Date.now()}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'dm_messages', filter: `conversation_id=eq.${convId}` },
          payload => {
            const msg = payload.new as DmMessage;
            appendIncoming(msg);
            if (msg.sender_id !== user?.id) {
              markAsRead([msg.id]).catch(() => {});
            }
          }
        )
        .on(
          'postgres_changes',
          // No filter: DELETE payloads only carry the primary key, so
          // column filters don't apply. removeMessage no-ops on unknown ids.
          { event: 'DELETE', schema: 'public', table: 'dm_messages' },
          payload => {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) removeMessage(oldRow.id);
          }
        )
        .on(
          'postgres_changes',
          // Covers read_at (Seen), reactions, edited_at, unsent content -
          // anything mutated in place rather than inserted/deleted.
          { event: 'UPDATE', schema: 'public', table: 'dm_messages', filter: `conversation_id=eq.${convId}` },
          payload => updateMessage(payload.new as DmMessage)
        )
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          if (payload?.userId === user?.id) return;
          setOtherTyping(true);
          if (typingClearRef.current) clearTimeout(typingClearRef.current);
          typingClearRef.current = setTimeout(() => setOtherTyping(false), 3000);
        })
        .subscribe(status => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = setTimeout(() => {
              if (activeConvIdRef.current === convId) {
                subscribeChannel(convId);
                catchUp(convId);
              }
            }, 2000);
          }
        });
    },
    [appendIncoming, removeMessage, updateMessage, markAsRead, catchUp, user?.id]
  );

  useEffect(() => {
    if (!user || !otherUserId) return;
    let cancelled = false;

    const init = async () => {
      try {
        setLoading(true);
        setError(null);
        reset();
        oldestAtRef.current = null;
        hasMoreRef.current = true;
        setHasMore(true);
        const [one, two] = [user.id, otherUserId].sort();

        const { data: existing, error: findError } = await supabase
          .from('dm_conversations')
          .select('*')
          .eq('user_one', one)
          .eq('user_two', two)
          .maybeSingle();
        if (findError) throw findError;

        let conv = existing;
        if (!conv) {
          const { data: created, error: createError } = await supabase
            .from('dm_conversations')
            .insert({ user_one: one, user_two: two })
            .select()
            .single();
          if (createError) {
            throw new Error(
              createError.code === '42501'
                ? 'Можете да разменувате пораки само со пријатели.'
                : createError.message
            );
          }
          conv = created;
        }
        if (cancelled || !conv) return;
        setConversationId(conv.id);

        // Newest page first (descending), rendered ascending
        const { data: page, error: msgError } = await supabase
          .from('dm_messages')
          .select('*')
          .eq('conversation_id', conv.id)
          .order('created_at', { ascending: false })
          .limit(CHAT_PAGE_SIZE);
        if (msgError) throw msgError;
        if (cancelled) return;

        const rows = (page || []).slice().reverse();
        setInitial(rows);
        oldestAtRef.current = rows[0]?.created_at ?? null;
        newestAtRef.current = rows[rows.length - 1]?.created_at ?? null;
        hasMoreRef.current = (page || []).length >= CHAT_PAGE_SIZE;
        setHasMore(hasMoreRef.current);

        // mark the other side's messages read
        supabase
          .from('dm_messages')
          .update({ read_at: new Date().toISOString() })
          .eq('conversation_id', conv.id)
          .neq('sender_id', user.id)
          .is('read_at', null)
          .then(({ error: readError }) => {
            if (readError) console.error('❌ Error marking DMs read:', readError);
          });

        activeConvIdRef.current = conv.id;
        subscribeChannel(conv.id);
      } catch (err: any) {
        console.error('❌ Error initializing DM chat:', err);
        if (!cancelled) setError(toUserMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    init();
    return () => {
      cancelled = true;
      activeConvIdRef.current = null;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (typingClearRef.current) clearTimeout(typingClearRef.current);
      channelRef.current?.unsubscribe();
      channelRef.current = null;
    };
  }, [user?.id, otherUserId, subscribeChannel]);

  /** Broadcast a "typing" ping · throttled so every keystroke doesn't spam the channel. */
  const notifyTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSentRef.current < 2000) return;
    lastTypingSentRef.current = now;
    channelRef.current?.send({ type: 'broadcast', event: 'typing', payload: { userId: user?.id } });
  }, [user?.id]);

  // Keep the newest-seen timestamp current so a reconnect's catch-up fetch
  // only pulls what actually happened while the socket was down.
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (last && !last.local_status) newestAtRef.current = last.created_at;
  }, [messages]);

  // The socket can go quiet without the channel ever reporting an error
  // (the common case on a screen lock or background/foreground cycle) ·
  // re-subscribing and catching up on every return to foreground is the
  // reliable fix, on top of the CHANNEL_ERROR/TIMED_OUT handling above.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && activeConvIdRef.current) {
        subscribeChannel(activeConvIdRef.current);
        catchUp(activeConvIdRef.current);
      }
    });
    return () => sub.remove();
  }, [subscribeChannel, catchUp]);

  /**
   * Fetch the previous page (created_at < oldest loaded). Returns false when
   * the fetch failed, so the screen can toast; stops once a page is short.
   */
  const loadOlder = useCallback(async (): Promise<boolean> => {
    if (!conversationId || loadingOlderRef.current || !hasMoreRef.current || !oldestAtRef.current) {
      return true;
    }
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const { data, error: fetchError } = await supabase
        .from('dm_messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .lt('created_at', oldestAtRef.current)
        .order('created_at', { ascending: false })
        .limit(CHAT_PAGE_SIZE);
      if (fetchError) throw fetchError;

      const rows = (data || []).slice().reverse();
      if (rows.length) {
        oldestAtRef.current = rows[0].created_at;
        prependOlder(rows);
      }
      if ((data || []).length < CHAT_PAGE_SIZE) {
        hasMoreRef.current = false;
        setHasMore(false);
      }
      return true;
    } catch (err) {
      console.error('❌ Error loading older DMs:', err);
      return false;
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [conversationId, prependOlder]);

  const sendMessage = async (content: string, replyToId?: string | null) => {
    const trimmed = content.trim();
    if (!user || !conversationId || !trimmed) {
      return { success: false, error: 'Not initialized' };
    }
    const payload = {
      conversation_id: conversationId,
      sender_id: user.id,
      content: trimmed,
      reply_to_id: replyToId ?? null,
    };
    const optimistic: DmMessage = {
      id: makeTempId(),
      conversation_id: conversationId,
      sender_id: user.id,
      content: trimmed,
      read_at: null,
      reactions: {},
      reply_to_id: replyToId ?? null,
      edited_at: null,
      created_at: new Date().toISOString(),
    };
    return sendOptimistic(optimistic, async () => {
      const { data, error: sendError } = await supabase
        .from('dm_messages')
        .insert(payload)
        .select()
        .single();
      if (sendError) console.error('❌ Error sending DM:', sendError);
      return { data: (data as DmMessage) ?? null, error: sendError?.message ?? null };
    });
  };

  const sendMedia = async (
    media: { media_url: string; media_type: 'image' | 'audio' | 'video'; media_meta?: Record<string, unknown> },
    caption?: string,
    replyToId?: string | null,
  ) => {
    if (!user || !conversationId) return { success: false, error: 'Not initialized' };
    const payload = {
      conversation_id: conversationId,
      sender_id: user.id,
      content: caption?.trim() || '',
      media_url: media.media_url,
      media_type: media.media_type,
      media_meta: media.media_meta ?? null,
      reply_to_id: replyToId ?? null,
    };
    const optimistic: DmMessage = {
      id: makeTempId(),
      conversation_id: conversationId,
      sender_id: user.id,
      content: payload.content,
      media_url: media.media_url,
      media_type: media.media_type,
      media_meta: media.media_meta ?? null,
      read_at: null,
      reactions: {},
      reply_to_id: replyToId ?? null,
      edited_at: null,
      created_at: new Date().toISOString(),
    };
    return sendOptimistic(optimistic, async () => {
      const { data, error: sendError } = await supabase
        .from('dm_messages')
        .insert(payload)
        .select()
        .single();
      if (sendError) console.error('❌ Error sending DM media:', sendError);
      return { data: (data as DmMessage) ?? null, error: sendError?.message ?? null };
    });
  };

  /**
   * Unsend (Отповикај): delete an own message for both sides. `.select()`
   * exposes silent RLS misses · 0 returned rows means nothing was deleted.
   */
  const unsendMessage = useCallback(
    async (messageId: string) => {
      const { data, error: delError } = await supabase
        .from('dm_messages')
        .delete()
        .eq('id', messageId)
        .select('id');
      if (delError || !data?.length) {
        return { success: false, error: delError?.message ?? 'delete blocked' };
      }
      removeMessage(messageId);
      return { success: true };
    },
    [removeMessage]
  );

  /** Edit an own text message's content, stamping edited_at. */
  const editMessage = useCallback(
    async (messageId: string, content: string) => {
      const editedAt = new Date().toISOString();
      const { data, error: editError } = await supabase
        .from('dm_messages')
        .update({ content, edited_at: editedAt })
        .eq('id', messageId)
        .select()
        .single();
      if (editError || !data) {
        return { success: false, error: editError?.message ?? 'edit blocked' };
      }
      updateMessage(data as DmMessage);
      return { success: true };
    },
    [updateMessage]
  );

  /**
   * Toggle a reaction for the current user on a message · one reaction slot
   * per user (picking a new emoji replaces their old one), mirroring
   * WhatsApp/iMessage/Instagram. Optimistic, reverted on write failure.
   */
  const toggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!user) return { success: false };
      const msg = messages.find(m => m.id === messageId);
      if (!msg) return { success: false };
      const current = msg.reactions || {};
      const alreadyThisEmoji = current[emoji]?.includes(user.id);
      const next: Record<string, string[]> = {};
      Object.entries(current).forEach(([e, ids]) => {
        const filtered = ids.filter(id => id !== user.id);
        if (filtered.length) next[e] = filtered;
      });
      if (!alreadyThisEmoji) next[emoji] = [...(next[emoji] || []), user.id];
      updateMessage({ ...msg, reactions: next } as DmMessage);
      const { error: reactError } = await supabase.from('dm_messages').update({ reactions: next }).eq('id', messageId);
      if (reactError) {
        updateMessage({ ...msg, reactions: current } as DmMessage);
        return { success: false, error: reactError.message };
      }
      return { success: true };
    },
    [user, messages, updateMessage]
  );

  return {
    conversationId,
    messages,
    loading,
    loadingOlder,
    hasMore,
    loadOlder,
    error,
    sendMessage,
    sendMedia,
    retrySend,
    discardSend,
    unsendMessage,
    editMessage,
    toggleReaction,
    otherTyping,
    notifyTyping,
  };
};
