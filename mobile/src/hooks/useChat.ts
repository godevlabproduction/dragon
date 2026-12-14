/**
 * useChat Hook
 * Realtime messaging with trainer
 *
 * List state (optimistic sends, dedupe, pagination merging) lives in the
 * shared useThreadMessages hook, so coach chat and friend DMs behave the same.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../services/supabase';
import { Message, Conversation } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import {
  useThreadMessages,
  makeTempId,
  CHAT_PAGE_SIZE,
} from './useThreadMessages';
import { toUserMessage } from '../utils/errors';

/**
 * @param conversationId When provided (trainer opening a specific client
 * thread), that conversation is loaded directly instead of the caller's own.
 */
export const useChat = (conversationId?: string) => {
  const { user } = useAuthContext();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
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
  } = useThreadMessages<Message>();

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const oldestAtRef = useRef<string | null>(null);
  const hasMoreRef = useRef(true);
  const loadingOlderRef = useRef(false);
  const [hasMore, setHasMore] = useState(true);

  // Typing indicator · broadcast-only (no DB writes), on the same
  // per-conversation channel. otherTyping auto-clears a few seconds after
  // the last received event in case a "stop" signal is ever dropped.
  const [otherTyping, setOtherTyping] = useState(false);
  const typingClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef(0);

  // Live-reconnect plumbing · Supabase's realtime socket on React Native
  // routinely goes quiet (backgrounding, a screen lock, a flaky cellular
  // handoff) without ever telling the channel it disconnected, so new
  // messages silently stop arriving until something remounts the hook.
  // These three refs let both the AppState listener and the channel's own
  // error/timeout callback resubscribe + fetch anything missed in between.
  const activeConvIdRef = useRef<string | null>(null);
  const newestAtRef = useRef<string | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const markAsRead = useCallback(async (messageIds: string[]) => {
    if (!messageIds.length) return;
    const { error: readError } = await supabase
      .from('messages')
      .update({ read_at: new Date().toISOString() })
      .in('id', messageIds);
    if (readError) console.error('❌ Error marking message read:', readError);
  }, []);

  /** Fetch anything inserted after the newest message we already have. */
  const catchUp = useCallback(
    async (convId: string) => {
      try {
        let query = supabase
          .from('messages')
          .select('*')
          .eq('conversation_id', convId)
          .order('created_at', { ascending: true })
          .limit(CHAT_PAGE_SIZE);
        if (newestAtRef.current) query = query.gt('created_at', newestAtRef.current);
        const { data, error: catchUpError } = await query;
        if (catchUpError) throw catchUpError;
        const rows = (data || []) as Message[];
        rows.forEach(row => appendIncoming(row));
        // They are on screen now, same as a message that arrives live.
        await markAsRead(
          rows.filter(m => m.recipient_id === user?.id && !m.read_at).map(m => m.id)
        );
      } catch (err) {
        console.error('❌ Error catching up messages:', err);
      }
    },
    [appendIncoming, markAsRead, user?.id]
  );

  /** (Re)build the realtime channel for one conversation. */
  const subscribeChannel = useCallback(
    (convId: string) => {
      channelRef.current?.unsubscribe();
      channelRef.current = supabase
        .channel(`conversation:${convId}:${Date.now()}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${convId}` },
          payload => {
            const newMessage = payload.new as Message;
            appendIncoming(newMessage);
            if (newMessage.recipient_id === user?.id) {
              markAsRead([newMessage.id]).catch(() => {});
            }
          }
        )
        .on(
          'postgres_changes',
          // No filter: DELETE payloads only carry the primary key, so
          // column filters don't apply. removeMessage no-ops on unknown ids.
          { event: 'DELETE', schema: 'public', table: 'messages' },
          payload => {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) removeMessage(oldRow.id);
          }
        )
        .on(
          'postgres_changes',
          // Covers read_at (Seen), reactions, edited_at, unsent content -
          // anything mutated in place rather than inserted/deleted.
          { event: 'UPDATE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${convId}` },
          payload => updateMessage(payload.new as Message)
        )
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          if (payload?.userId === user?.id) return;
          setOtherTyping(true);
          if (typingClearRef.current) clearTimeout(typingClearRef.current);
          typingClearRef.current = setTimeout(() => setOtherTyping(false), 3000);
        })
        .subscribe(status => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            // Socket died mid-session · reconnect shortly and pull anything
            // that arrived while it was down, without resetting the screen.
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
    if (!user) return;
    let cancelled = false;

    const init = async () => {
      try {
        setLoading(true);
        setError(null);
        reset();
        oldestAtRef.current = null;
        hasMoreRef.current = true;
        setHasMore(true);

        // Fetch the target conversation: an explicit thread (trainer flow)
        // or the caller's own conversation (client flow)
        const query = supabase.from('conversations').select('*');
        const { data: convData, error: convError } = await (conversationId
          ? query.eq('id', conversationId).maybeSingle()
          : query.eq('user_id', user.id).maybeSingle());

        if (convError) {
          throw convError;
        }

        let activeConv = convData;

        // First open (client flow only): create the conversation with the trainer
        if (!activeConv && !conversationId) {
          const { data: trainer, error: trainerError } = await supabase
            .from('profiles')
            .select('id')
            .eq('is_trainer', true)
            .limit(1)
            .single();

          if (trainerError || !trainer) {
            throw new Error('Тренерот не е достапен во моментов.');
          }

          const { data: newConv, error: createError } = await supabase
            .from('conversations')
            .insert({ user_id: user.id, trainer_id: trainer.id })
            .select()
            .single();

          if (createError) throw createError;
          activeConv = newConv;
        }

        if (cancelled || !activeConv) return;
        setConversation(activeConv);

        // Newest page first (descending), rendered ascending
        const { data: page, error: fetchError } = await supabase
          .from('messages')
          .select('*')
          .eq('conversation_id', activeConv.id)
          .order('created_at', { ascending: false })
          .limit(CHAT_PAGE_SIZE);
        if (fetchError) throw fetchError;
        if (cancelled) return;

        const rows = (page || []).slice().reverse();
        setInitial(rows);
        oldestAtRef.current = rows[0]?.created_at ?? null;
        newestAtRef.current = rows[rows.length - 1]?.created_at ?? null;
        hasMoreRef.current = (page || []).length >= CHAT_PAGE_SIZE;
        setHasMore(hasMoreRef.current);

        // Opening the thread is itself the read receipt · messages that
        // arrived while this screen was closed only ever got marked read
        // by the live-subscription path below (new message while already
        // watching), so anything unread from before this open would
        // otherwise stay unread forever and keep the header badge stuck.
        // Covers the whole thread, not just the loaded page.
        supabase
          .from('messages')
          .update({ read_at: new Date().toISOString() })
          .eq('conversation_id', activeConv.id)
          .eq('recipient_id', user.id)
          .is('read_at', null)
          .then(({ error: readError }) => {
            if (readError) console.error('❌ Error marking messages read:', readError);
          });

        activeConvIdRef.current = activeConv.id;
        subscribeChannel(activeConv.id);
      } catch (err: any) {
        console.error('❌ Error initializing chat:', err);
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
  }, [user?.id, conversationId, subscribeChannel, markAsRead]);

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
  // (this is the common case on a screen lock or a background/foreground
  // cycle) · re-subscribing and catching up on every return to foreground
  // is the reliable fix, on top of the CHANNEL_ERROR/TIMED_OUT handling
  // above which catches drops that happen while the app stays foregrounded.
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
   * the fetch failed, so the screen can toast; stops for good once a page
   * comes back short.
   */
  const loadOlder = useCallback(async (): Promise<boolean> => {
    const convId = conversation?.id;
    if (!convId || loadingOlderRef.current || !hasMoreRef.current || !oldestAtRef.current) {
      return true;
    }
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const { data, error: fetchError } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', convId)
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
      console.error('❌ Error loading older messages:', err);
      return false;
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, [conversation?.id, prependOlder]);

  /**
   * The client (conv.user_id) is the one fixed identity every coach-client
   * conversation revolves around · route to them unless THEY are the one
   * sending. Checking against conv.trainer_id instead would misroute any
   * message sent by a coach other than the conversation's original
   * trainer_id (e.g. a second coach account opening the same client) to
   * that stored trainer instead of the client.
   */
  const recipientIdFor = (conv: Conversation, senderId: string) =>
    senderId === conv.user_id ? conv.trainer_id : conv.user_id;

  const sendMessage = async (content: string, imageUrl?: string, replyToId?: string | null) => {
    if (!user || !conversation) {
      return { success: false, error: 'Not initialized' };
    }
    const recipientId = recipientIdFor(conversation, user.id);
    const payload = {
      conversation_id: conversation.id,
      sender_id: user.id,
      recipient_id: recipientId,
      content,
      image_url: imageUrl,
      reply_to_id: replyToId ?? null,
    };
    const optimistic: Message = {
      id: makeTempId(),
      conversation_id: conversation.id,
      sender_id: user.id,
      recipient_id: recipientId,
      content,
      image_url: imageUrl ?? null,
      read_at: null,
      reactions: {},
      reply_to_id: replyToId ?? null,
      edited_at: null,
      created_at: new Date().toISOString(),
    };
    return sendOptimistic(optimistic, async () => {
      const { data, error: sendError } = await supabase
        .from('messages')
        .insert(payload)
        .select()
        .single();
      if (sendError) console.error('❌ Error sending message:', sendError);
      return { data: (data as Message) ?? null, error: sendError?.message ?? null };
    });
  };

  const sendMedia = async (
    media: { media_url: string; media_type: 'image' | 'audio' | 'video'; media_meta?: Record<string, unknown> },
    caption?: string,
    replyToId?: string | null,
  ) => {
    if (!user || !conversation) return { success: false, error: 'Not initialized' };
    const recipientId = recipientIdFor(conversation, user.id);
    const payload = {
      conversation_id: conversation.id,
      sender_id: user.id,
      recipient_id: recipientId,
      content: caption?.trim() || '',
      media_url: media.media_url,
      media_type: media.media_type,
      media_meta: media.media_meta ?? null,
      reply_to_id: replyToId ?? null,
    };
    const optimistic: Message = {
      id: makeTempId(),
      conversation_id: conversation.id,
      sender_id: user.id,
      recipient_id: recipientId,
      content: payload.content,
      image_url: null,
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
        .from('messages')
        .insert(payload)
        .select()
        .single();
      if (sendError) console.error('❌ Error sending media:', sendError);
      return { data: (data as Message) ?? null, error: sendError?.message ?? null };
    });
  };

  /**
   * Unsend (Отповикај): delete an own message for both sides. `.select()`
   * exposes silent RLS misses · 0 returned rows means nothing was deleted.
   */
  const unsendMessage = useCallback(
    async (messageId: string) => {
      const { data, error: delError } = await supabase
        .from('messages')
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
        .from('messages')
        .update({ content, edited_at: editedAt })
        .eq('id', messageId)
        .select()
        .single();
      if (editError || !data) {
        return { success: false, error: editError?.message ?? 'edit blocked' };
      }
      updateMessage(data as Message);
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
      updateMessage({ ...msg, reactions: next } as Message);
      const { error: reactError } = await supabase.from('messages').update({ reactions: next }).eq('id', messageId);
      if (reactError) {
        updateMessage({ ...msg, reactions: current } as Message);
        return { success: false, error: reactError.message };
      }
      return { success: true };
    },
    [user, messages, updateMessage]
  );

  return {
    conversation,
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
