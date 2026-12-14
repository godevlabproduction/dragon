/**
 * useNotifications · activity feed + live unread badge.
 * Rows are written by DB triggers; the app only reads / marks read.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../services/supabase';
import { useAuthContext } from '../contexts/AuthContext';
import { AppNotification, PublicProfile } from '../types/social';

export const useNotifications = () => {
  const { user } = useAuthContext();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      const rows = (data || []) as AppNotification[];

      if (rows.length) {
        const actorIds = [...new Set(rows.map(n => n.actor_id))];
        const { data: actors } = await supabase
          .from('public_profiles')
          .select('*')
          .in('id', actorIds);
        const map: Record<string, PublicProfile> = Object.fromEntries(
          (actors || []).map(a => [a.id, a])
        );
        rows.forEach(n => (n.actor = map[n.actor_id]));
      }

      setNotifications(rows);
      setUnreadCount(rows.filter(n => !n.read).length);
      console.log('🔔 Notifications loaded:', rows.length);
    } catch (err) {
      console.error('❌ Error fetching notifications:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchNotifications();
    if (!user) return;

    channelRef.current = supabase
      // Several screens use this hook at once · each needs its own channel.
      .channel(`notifications:${user.id}:${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => fetchNotifications()
      )
      .subscribe();

    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    };
  }, [user?.id, fetchNotifications]);

  // No check on the local count: the screen calls this as it opens, before the
  // list has loaded. Rows keep their highlight until the next visit.
  const markAllRead = async () => {
    if (!user) return;
    setUnreadCount(0);
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', user.id)
      .eq('read', false);
    if (error) console.error('❌ Error marking notifications read:', error);
  };

  return { notifications, unreadCount, loading, refetch: fetchNotifications, markAllRead };
};
