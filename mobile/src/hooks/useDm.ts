/**
 * Friend DMs: thread list (useDmThreads) and a single chat (useDmChat).
 * Separate from the coach chat (useChat) — different tables and rules.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { DmConversation, DmMessage, PublicProfile } from '../types/social';

export const useDmThreads = () => {
  const { user } = useAuthContext();
  const [threads, setThreads] = useState<DmConversation[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchThreads = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('dm_conversations')
        .select('*')
        .or(`user_one.eq.${user.id},user_two.eq.${user.id}`)
        .order('last_message_at', { ascending: false, nullsFirst: false });

      if (error) throw error;
      const convs = (data || []) as DmConversation[];
      if (!convs.length) {
        setThreads([]);
        return;
      }

      const otherIds = convs.map(c => (c.user_one === user.id ? c.user_two : c.user_one));
      const convIds = convs.map(c => c.id);

      const [{ data: profiles }, { data: recent }] = await Promise.all([
        supabase.from('public_profiles').select('*').in('id', otherIds),
        supabase
          .from('dm_messages')
          .select('conversation_id, sender_id, content, read_at, created_at')
          .in('conversation_id', convIds)
          .order('created_at', { ascending: false })
          .limit(200),
      ]);

      const profileMap: Record<string, PublicProfile> = Object.fromEntries(
        (profiles || []).map(p => [p.id, p])
      );
      const lastByConv: Record<string, string> = {};
      const unreadByConv: Record<string, number> = {};
      (recent || []).forEach(m => {
        if (!lastByConv[m.conversation_id]) lastByConv[m.conversation_id] = m.content;
        if (m.sender_id !== user.id && !m.read_at) {
          unreadByConv[m.conversation_id] = (unreadByConv[m.conversation_id] || 0) + 1;
        }
      });

      setThreads(
        convs.map(c => ({
          ...c,
          other: profileMap[c.user_one === user.id ? c.user_two : c.user_one],
          last_message: lastByConv[c.id],
          unread_count: unreadByConv[c.id] || 0,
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
      // coach chat: messages addressed to me, unread
      const { count: coachUnread } = await supabase
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', user.id)
        .is('read_at', null);

      // friend DMs: unread in my conversations from the other side
      const { data: convs } = await supabase
        .from('dm_conversations')
        .select('id')
        .or(`user_one.eq.${user.id},user_two.eq.${user.id}`);
      let dmUnread = 0;
      if (convs?.length) {
        const { count } = await supabase
          .from('dm_messages')
          .select('id', { count: 'exact', head: true })
          .in('conversation_id', convs.map(c => c.id))
          .neq('sender_id', user.id)
          .is('read_at', null);
        dmUnread = count || 0;
      }
      setTotal((coachUnread || 0) + dmUnread);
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
  const [messages, setMessages] = useState<DmMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    if (!user || !otherUserId) return;
    let cancelled = false;

    const init = async () => {
      try {
        setLoading(true);
        setError(null);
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

        const { data: msgs, error: msgError } = await supabase
          .from('dm_messages')
          .select('*')
          .eq('conversation_id', conv.id)
          .order('created_at', { ascending: true })
          .limit(100);
        if (msgError) throw msgError;
        if (cancelled) return;
        setMessages(msgs || []);

        // mark the other side's messages read
        supabase
          .from('dm_messages')
          .update({ read_at: new Date().toISOString() })
          .eq('conversation_id', conv.id)
          .neq('sender_id', user.id)
          .is('read_at', null)
          .then(() => console.log('💬 DM marked read'));

        channelRef.current = supabase
          .channel(`dm:${conv.id}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'dm_messages',
              filter: `conversation_id=eq.${conv.id}`,
            },
            payload => {
              const msg = payload.new as DmMessage;
              setMessages(prev =>
                prev.some(m => m.id === msg.id) ? prev : [...prev, msg]
              );
              if (msg.sender_id !== user.id) {
                supabase
                  .from('dm_messages')
                  .update({ read_at: new Date().toISOString() })
                  .eq('id', msg.id)
                  .then(() => {});
              }
            }
          )
          .subscribe();
      } catch (err: any) {
        console.error('❌ Error initializing DM chat:', err);
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    init();
    return () => {
      cancelled = true;
      channelRef.current?.unsubscribe();
    };
  }, [user?.id, otherUserId]);

  const sendMessage = async (content: string) => {
    if (!user || !conversationId || !content.trim()) {
      return { success: false, error: 'Not initialized' };
    }
    const { data, error: sendError } = await supabase
      .from('dm_messages')
      .insert({ conversation_id: conversationId, sender_id: user.id, content: content.trim() })
      .select()
      .single();
    if (sendError) {
      console.error('❌ Error sending DM:', sendError);
      return { success: false, error: sendError.message };
    }
    // realtime echo also arrives; the dedupe above keeps it single
    setMessages(prev => (prev.some(m => m.id === data.id) ? prev : [...prev, data]));
    return { success: true };
  };

  return { conversationId, messages, loading, error, sendMessage };
};
