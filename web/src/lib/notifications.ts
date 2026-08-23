/**
 * notifications.ts · the coach's activity feed.
 *
 * Rows are written by DB triggers; the dashboard only reads and marks read.
 * useNotifications() returns the list (each enriched with its actor profile),
 * a live unread count, a realtime refresh, and markAllRead().
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';

export type NotificationType =
  | 'friend_request'
  | 'friend_accept'
  | 'post_like'
  | 'post_comment'
  | 'coach_post'
  | 'group_post';

export interface NotificationActor {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
}

export interface AppNotification {
  id: string;
  user_id: string;
  actor_id: string;
  type: NotificationType;
  post_id: string | null;
  group_id: string | null;
  read: boolean;
  created_at: string;
  actor?: NotificationActor;
}

export const useNotifications = () => {
  const { session } = useAuth();
  const coachId = session?.user?.id;
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const fetchNotifications = useCallback(async () => {
    if (!coachId) return;
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('id, user_id, actor_id, type, post_id, group_id, read, created_at')
        .eq('user_id', coachId)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      const rows = (data ?? []) as AppNotification[];

      if (rows.length) {
        const actorIds = [...new Set(rows.map((n) => n.actor_id))];
        const { data: actors } = await supabase
          .from('profiles')
          .select('id, username, full_name, avatar_url')
          .in('id', actorIds);
        const map = new Map((actors ?? []).map((a: any) => [a.id, a as NotificationActor]));
        rows.forEach((n) => (n.actor = map.get(n.actor_id)));
      }

      setNotifications(rows);
      setUnreadCount(rows.filter((n) => !n.read).length);
    } catch (err: any) {
      console.error('Грешка при вчитување на известувањата:', err.message);
    } finally {
      setLoading(false);
    }
  }, [coachId]);

  useEffect(() => {
    fetchNotifications();
    if (!coachId) return;

    channelRef.current = supabase
      .channel(`coach-notifications:${coachId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${coachId}` },
        () => fetchNotifications()
      )
      .subscribe();

    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    };
  }, [coachId, fetchNotifications]);

  const markAllRead = useCallback(async () => {
    if (!coachId || unreadCount === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', coachId)
      .eq('read', false);
    if (error) console.error('Грешка при означување прочитано:', error.message);
  }, [coachId, unreadCount]);

  return { notifications, unreadCount, loading, refetch: fetchNotifications, markAllRead };
};
