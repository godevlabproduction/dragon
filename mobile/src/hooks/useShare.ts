/**
 * useShare · send a ShareCard to a group post, the coach chat, or a friend DM.
 * `useChat.ts` keeps its find-or-create-conversation logic private (not
 * exported), so the coach-conversation lookup below duplicates that logic
 * rather than importing it.
 */

import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { ShareCard } from '../types/cards';
import { toUserMessage } from '../utils/errors';

export type ShareDestination =
  | { kind: 'group'; groupId: string }
  | { kind: 'coach' }
  | { kind: 'dm'; otherUserId: string };

export const useShare = () => {
  const { user } = useAuthContext();

  const share = async (dest: ShareDestination, card: ShareCard, text: string) => {
    if (!user) return { success: false, error: 'Не сте најавени' };
    const content = text.trim();
    try {
      if (dest.kind === 'group') {
        const { error } = await supabase.from('posts').insert({
          author_id: user.id,
          group_id: dest.groupId,
          content,
          card,
        });
        if (error) throw error;
      } else if (dest.kind === 'coach') {
        // find-or-create the coach conversation (same logic as useChat.initializeChat)
        let { data: conv } = await supabase
          .from('conversations')
          .select('id, trainer_id')
          .eq('user_id', user.id)
          .maybeSingle();
        if (!conv) {
          const { data: trainer } = await supabase
            .from('profiles')
            .select('id')
            .eq('is_trainer', true)
            .limit(1)
            .single();
          if (!trainer) throw new Error('Нема тренер');
          const { data: created, error: convErr } = await supabase
            .from('conversations')
            .insert({ user_id: user.id, trainer_id: trainer.id })
            .select('id, trainer_id')
            .single();
          if (convErr) {
            throw new Error(
              convErr.code === '42501'
                ? 'Не успеа испраќањето до тренерот.'
                : convErr.message
            );
          }
          conv = created;
        }
        const { error } = await supabase.from('messages').insert({
          conversation_id: conv.id,
          sender_id: user.id,
          recipient_id: conv.trainer_id,
          content,
          card,
        });
        if (error) {
          throw new Error(
            error.code === '42501'
              ? 'Не успеа испраќањето до тренерот.'
              : toUserMessage(error)
          );
        }
      } else {
        const [one, two] = [user.id, dest.otherUserId].sort();
        let { data: conv } = await supabase
          .from('dm_conversations')
          .select('id')
          .eq('user_one', one)
          .eq('user_two', two)
          .maybeSingle();
        if (!conv) {
          const { data: created, error: convErr } = await supabase
            .from('dm_conversations')
            .insert({ user_one: one, user_two: two })
            .select('id')
            .single();
          if (convErr) {
            throw new Error(
              convErr.code === '42501'
                ? 'Можете да споделувате само со пријатели.'
                : convErr.message
            );
          }
          conv = created;
        }
        const { error } = await supabase.from('dm_messages').insert({
          conversation_id: conv.id,
          sender_id: user.id,
          content,
          card,
        });
        if (error) throw error;
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: toUserMessage(err) ?? 'Грешка при споделување' };
    }
  };

  return { share };
};
