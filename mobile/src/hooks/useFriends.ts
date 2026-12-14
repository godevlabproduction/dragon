/**
 * useFriends · friend list, requests, user search.
 */

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { Friendship, PublicProfile } from '../types/social';
import { toUserMessage } from '../utils/errors';

export const useFriends = () => {
  const { user } = useAuthContext();
  const [friends, setFriends] = useState<Friendship[]>([]);
  const [incoming, setIncoming] = useState<Friendship[]>([]);
  const [outgoing, setOutgoing] = useState<Friendship[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchFriendships = useCallback(async () => {
    if (!user) return;
    try {
      setError(null);
      const { data, error: fetchError } = await supabase
        .from('friendships')
        .select('*')
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;

      const rows = (data || []) as Friendship[];
      const otherIds = [
        ...new Set(rows.map(f => (f.requester_id === user.id ? f.addressee_id : f.requester_id))),
      ];

      let profileMap: Record<string, PublicProfile> = {};
      if (otherIds.length) {
        const { data: profiles, error: profError } = await supabase
          .from('public_profiles')
          .select('*')
          .in('id', otherIds);
        if (profError) throw profError;
        profileMap = Object.fromEntries((profiles || []).map(p => [p.id, p]));
      }

      const withProfiles = rows.map(f => ({
        ...f,
        profile: profileMap[f.requester_id === user.id ? f.addressee_id : f.requester_id],
      }));

      setFriends(withProfiles.filter(f => f.status === 'accepted'));
      setIncoming(withProfiles.filter(f => f.status === 'pending' && f.addressee_id === user.id));
      setOutgoing(withProfiles.filter(f => f.status === 'pending' && f.requester_id === user.id));
      console.log('👥 Friendships loaded:', rows.length);
    } catch (err: any) {
      console.error('❌ Error fetching friendships:', err);
      setError(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchFriendships();
  }, [fetchFriendships]);

  const searchUsers = async (q: string): Promise<PublicProfile[]> => {
    if (!q.trim()) return [];
    const { data, error: searchError } = await supabase.rpc('search_profiles', { q: q.trim() });
    if (searchError) {
      console.error('❌ Error searching users:', searchError);
      return [];
    }
    return data || [];
  };

  const sendRequest = async (userId: string) => {
    if (!user) return { success: false, error: 'Не сте најавени.' };
    const { error: insertError } = await supabase
      .from('friendships')
      .insert({ requester_id: user.id, addressee_id: userId });
    if (insertError) {
      console.error('❌ Error sending friend request:', insertError);
      const message = insertError.code === '23505'
        ? 'Веќе постои барање со овој корисник.'
        : toUserMessage(insertError);
      return { success: false, error: message };
    }
    await fetchFriendships();
    return { success: true };
  };

  const acceptRequest = async (friendshipId: string) => {
    const { error: updateError } = await supabase
      .from('friendships')
      .update({ status: 'accepted', responded_at: new Date().toISOString() })
      .eq('id', friendshipId);
    if (updateError) {
      console.error('❌ Error accepting request:', updateError);
      return { success: false, error: toUserMessage(updateError) };
    }
    await fetchFriendships();
    return { success: true };
  };

  /** decline an incoming request, cancel an outgoing one, or unfriend */
  const removeFriendship = async (friendshipId: string) => {
    const { error: deleteError } = await supabase
      .from('friendships')
      .delete()
      .eq('id', friendshipId);
    if (deleteError) {
      console.error('❌ Error removing friendship:', deleteError);
      return { success: false, error: toUserMessage(deleteError) };
    }
    await fetchFriendships();
    return { success: true };
  };

  return {
    friends,
    incoming,
    outgoing,
    loading,
    error,
    refetch: fetchFriendships,
    searchUsers,
    sendRequest,
    acceptRequest,
    removeFriendship,
  };
};
