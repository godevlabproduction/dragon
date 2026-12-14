/**
 * chat.ts · coach messaging data layer.
 *
 * useConversations()   · every client thread for the signed-in coach, joined
 *                        with the client profile, last message, and the
 *                        trainer-side unread counter. Sorted by recency.
 * useThread(convId)    · messages for one conversation with a realtime feed,
 *                        a sender, and a read-marker that clears the counter.
 *
 * Same Supabase client + trainer RLS as the rest of the dashboard.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase';
import { toUserMessage } from './errors';
import { useAuth } from '../contexts/AuthContext';

/** Structured share-card attachment (messages.card JSONB). Mirrors mobile. */
export type ShareCard =
  | {
      type: 'workout_summary';
      v: 1;
      workout_name: string;
      date: string;
      duration_min: number;
      exercises: number;
      /** Completed sets in the workout (newer cards). */
      sets_completed?: number;
      /** Legacy tonnage field · still present on old messages, no longer rendered. */
      total_kg?: number;
      prs: { exercise_name: string; weight_kg: number; reps: number }[];
    }
  | { type: 'pr'; v: 1; exercise_name: string; weight_kg: number; reps: number; date: string; prev_weight_kg: number | null }
  | { type: 'weight'; v: 1; weight_kg: number; delta_kg: number | null; period_label: string }
  | { type: 'measurement'; v: 1; label: string; value_cm: number; delta_cm: number | null }
  | { type: 'photo_compare'; v: 1; before_url: string; before_date: string; after_url: string; after_date: string }
  | { type: 'badge'; v: 1; badge_id: string };

/** Explicit column list · keeps new message columns out of the browser until reviewed. */
const MESSAGE_COLUMNS =
  'id, conversation_id, sender_id, recipient_id, content, image_url, media_url, media_type, media_meta, card, read_at, created_at';

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  image_url: string | null;
  media_url: string | null;
  media_type: 'image' | 'audio' | 'video' | null;
  media_meta: Record<string, unknown> | null;
  card: ShareCard | null;
  read_at: string | null;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  user_id: string;
  trainer_id: string;
  last_message_at: string | null;
  unread_count_trainer: number;
  clientName: string;
  clientAvatar: string | null;
  lastMessage: string | null;
}

/** One line for the conversation list · media without text gets a name. */
const messagePreview = (
  m: { content: string | null; image_url: string | null; media_type: string | null; card: unknown } | undefined
): string | null => {
  if (!m) return null;
  if (m.content?.trim()) return m.content;
  if (m.card) return 'Споделена картичка';
  if (m.media_type === 'audio') return 'Гласовна порака';
  if (m.media_type === 'video') return 'Видео';
  if (m.media_type === 'image' || m.image_url) return 'Фотографија';
  return null;
};

/**
 * Every conversation owned by the signed-in coach, newest first, enriched
 * with the client's name/avatar and a preview of the last message.
 */
export const useConversations = () => {
  const { session } = useAuth();
  const coachId = session?.user?.id;
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchConversations = useCallback(async () => {
    if (!coachId) return;
    try {
      setError(null);
      const { data: convs, error: convError } = await supabase
        .from('conversations')
        .select(
          'id, user_id, trainer_id, last_message_at, unread_count_trainer, messages(content, image_url, media_type, card)'
        )
        .eq('trainer_id', coachId)
        // Only the last message of each conversation, for the preview line.
        .order('created_at', { referencedTable: 'messages', ascending: false })
        .limit(1, { referencedTable: 'messages' })
        .order('last_message_at', { ascending: false, nullsFirst: false });

      if (convError) throw convError;
      const rows = convs ?? [];
      if (rows.length === 0) {
        setConversations([]);
        return;
      }

      const userIds = rows.map((c) => c.user_id);
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, username, avatar_url')
        .in('id', userIds);

      const profileById = new Map(
        (profiles ?? []).map((p: any) => [p.id, p as { full_name: string | null; username: string; avatar_url: string | null }])
      );

      setConversations(
        rows.map(({ messages, ...c }) => {
          const p = profileById.get(c.user_id);
          return {
            ...c,
            clientName: p?.full_name || p?.username || 'Клиент',
            clientAvatar: p?.avatar_url ?? null,
            lastMessage: messagePreview(messages?.[0]),
          };
        })
      );
    } catch (err: any) {
      console.error('Грешка при вчитување на разговорите:', err.message);
      setError(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [coachId]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // Live refresh whenever any of the coach's conversations change · this
  // covers every case that should move/update a row in the list: a message
  // arriving (either direction · last_message_at is touched by the same
  // trigger regardless of who sent it), and markRead's unread_count_trainer
  // update. Listening only for inbound messages (the previous filter) meant
  // the coach's own sends and read receipts never refreshed this list.
  useEffect(() => {
    if (!coachId) return;
    const channel = supabase
      .channel(`coach-inbox:${coachId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversations', filter: `trainer_id=eq.${coachId}` },
        () => fetchConversations()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [coachId, fetchConversations]);

  return { conversations, loading, error, refetch: fetchConversations };
};

/**
 * Messages for a single conversation with a realtime tail. `send` inserts a
 * text message; `markRead` clears the trainer unread counter and stamps
 * read_at on messages addressed to the coach.
 */
export const useThread = (conversationId: string | null) => {
  const { session } = useAuth();
  const coachId = session?.user?.id;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recipientRef = useRef<string | null>(null);

  // Ownership gate · true only once the conversation row has been loaded and
  // its trainer_id matches the signed-in coach. Send/markRead refuse until then,
  // and the realtime tail is only opened for owned conversations.
  const [owned, setOwned] = useState(false);

  useEffect(() => {
    if (!conversationId || !coachId) {
      setMessages([]);
      setOwned(false);
      recipientRef.current = null;
      return;
    }
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    setLoading(true);
    setError(null);
    setOwned(false);
    recipientRef.current = null;

    const load = async () => {
      // Resolve the client (recipient) for this conversation and verify the
      // coach actually owns it · RLS alone does not scope this per trainer.
      const { data: conv } = await supabase
        .from('conversations')
        .select('user_id, trainer_id')
        .eq('id', conversationId)
        .maybeSingle();
      if (!active) return;

      if (!conv || conv.trainer_id !== coachId) {
        if (import.meta.env.DEV) console.warn('useThread: conversation not owned by this coach', conversationId);
        setMessages([]);
        setOwned(false);
        setLoading(false);
        return;
      }
      recipientRef.current = conv.user_id;
      setOwned(true);

      const { data, error: fetchError } = await supabase
        .from('messages')
        .select(MESSAGE_COLUMNS)
        .eq('conversation_id', conversationId)
        // The newest 200, turned back to oldest-first for display. Asking for
        // ascending order would return the first 200 ever sent.
        .order('created_at', { ascending: false })
        .limit(200);

      if (!active) return;
      if (fetchError) {
        setError(toUserMessage(fetchError));
      } else {
        setMessages(((data ?? []) as ChatMessage[]).reverse());
      }
      setLoading(false);

      channel = supabase
        .channel(`thread:${conversationId}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
          (payload) => {
            const msg = payload.new as ChatMessage;
            setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          }
        )
        .subscribe();
    };
    void load();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [conversationId, coachId]);

  const send = useCallback(
    async (content: string): Promise<{ success: boolean; error?: string }> => {
      const text = content.trim();
      if (!owned || !coachId || !conversationId || !recipientRef.current || !text) {
        return { success: false, error: 'Недостасуваат податоци.' };
      }
      const { data, error: sendError } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: coachId,
          recipient_id: recipientRef.current,
          content: text,
        })
        .select()
        .single();

      if (sendError) {
        console.error('Грешка при праќање:', sendError.message);
        return { success: false, error: toUserMessage(sendError) };
      }
      // Optimistic append (realtime echo is de-duped by id).
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data as ChatMessage]));
      return { success: true };
    },
    [owned, coachId, conversationId]
  );

  // Send an uploaded media attachment (audio / image / video), optional caption.
  const sendMedia = useCallback(
    async (
      media: { media_url: string; media_type: 'image' | 'audio' | 'video'; media_meta?: Record<string, unknown> },
      caption?: string,
    ): Promise<{ success: boolean; error?: string }> => {
      if (!owned || !coachId || !conversationId || !recipientRef.current) {
        return { success: false, error: 'Недостасуваат податоци.' };
      }
      const { data, error: sendError } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: coachId,
          recipient_id: recipientRef.current,
          content: caption?.trim() || '',
          media_url: media.media_url,
          media_type: media.media_type,
          media_meta: media.media_meta ?? null,
        })
        .select()
        .single();
      if (sendError) {
        console.error('Грешка при праќање медиум:', sendError.message);
        return { success: false, error: toUserMessage(sendError) };
      }
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data as ChatMessage]));
      return { success: true };
    },
    [owned, coachId, conversationId],
  );

  const markRead = useCallback(async () => {
    if (!owned || !conversationId || !coachId) return;
    await supabase
      .from('conversations')
      .update({ unread_count_trainer: 0 })
      .eq('id', conversationId)
      .eq('trainer_id', coachId);
    await supabase
      .from('messages')
      .update({ read_at: new Date().toISOString() })
      .eq('conversation_id', conversationId)
      .eq('recipient_id', coachId)
      .is('read_at', null);
  }, [owned, conversationId, coachId]);

  return { messages, loading, error, owned, send, sendMedia, markRead };
};
