/**
 * useChat Hook
 * Realtime messaging with trainer (Premium only)
 */

import { useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { Message, Conversation } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { useSubscriptionContext } from '../contexts/SubscriptionContext';

/**
 * @param conversationId When provided (trainer opening a specific client
 * thread), that conversation is loaded directly instead of the caller's own.
 */
export const useChat = (conversationId?: string) => {
  const { user } = useAuthContext();
  const { isPremium } = useSubscriptionContext();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user && (isPremium || conversationId)) {
      initializeChat();
    }
  }, [user, isPremium, conversationId]);

  const initializeChat = async () => {
    if (!user) return;

    try {
      setLoading(true);
      setError(null);

      // Fetch the target conversation: an explicit thread (trainer flow)
      // or the caller's own conversation (client flow)
      const query = supabase.from('conversations').select('*');
      const { data: convData, error: convError } = await (conversationId
        ? query.eq('id', conversationId).single()
        : query.eq('user_id', user.id).single());

      if (convError && convError.code !== 'PGRST116') {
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

      if (activeConv) {
        setConversation(activeConv);
        await fetchMessages(activeConv.id);
        subscribeToMessages(activeConv.id);
      }
    } catch (err: any) {
      console.error('❌ Error initializing chat:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchMessages = async (conversationId: string) => {
    const { data, error: fetchError } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(100);

    if (fetchError) {
      console.error('❌ Error fetching messages:', fetchError);
      return;
    }

    setMessages(data || []);
  };

  const subscribeToMessages = (conversationId: string) => {
    const channel = supabase
      .channel(`conversation:${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const newMessage = payload.new as Message;
          setMessages((prev) => [...prev, newMessage]);

          // Mark as read if recipient is current user
          if (newMessage.recipient_id === user?.id) {
            markAsRead(newMessage.id);
          }
        }
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  };

  const sendMessage = async (content: string, imageUrl?: string) => {
    if (!user || !conversation) {
      return { success: false, error: 'Not initialized' };
    }

    try {
      // Recipient is the other party: the client when I'm the trainer,
      // otherwise the trainer
      const recipientId =
        conversation.trainer_id === user.id
          ? conversation.user_id
          : conversation.trainer_id;

      const { data, error: sendError } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversation.id,
          sender_id: user.id,
          recipient_id: recipientId,
          content,
          image_url: imageUrl,
        })
        .select()
        .single();

      if (sendError) throw sendError;

      return { success: true, data };
    } catch (err: any) {
      console.error('❌ Error sending message:', err);
      return { success: false, error: err.message };
    }
  };

  const markAsRead = async (messageId: string) => {
    await supabase
      .from('messages')
      .update({ read_at: new Date().toISOString() })
      .eq('id', messageId);
  };

  return {
    conversation,
    messages,
    loading,
    error,
    sendMessage,
    canUseChat: isPremium || Boolean(conversationId),
  };
};
