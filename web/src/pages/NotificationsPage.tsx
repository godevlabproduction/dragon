/**
 * NotificationsPage · the coach's activity feed.
 *
 * Reads the notifications table (enriched with actor profiles), shows unread
 * state, and offers a mark-all-read action. Updates live via realtime.
 */

import { Bell, Heart, MessageSquare, UserPlus, CheckCheck, Megaphone, Users } from 'lucide-react';
import { Card, Button, EmptyState, Spinner, useToast } from '../components/ui';
import { useNotifications, type AppNotification, type NotificationActor } from '../lib/notifications';
import './NotificationsPage.css';
import { safeImageSrc } from '../lib/safeUrl';

const initials = (name: string) =>
  name.split(' ').map((w) => w[0]).filter(Boolean).join('').slice(0, 2).toUpperCase();

const actorName = (a?: NotificationActor) => a?.full_name || a?.username || 'Некој';

const relativeMk = (iso: string): string => {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'сега';
  if (min < 60) return `пред ${min} мин`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `пред ${hrs} ч`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `пред ${days} ден${days === 1 ? '' : 'а'}`;
  return new Date(iso).toLocaleDateString('mk-MK');
};

const iconFor = (type: AppNotification['type']) => {
  switch (type) {
    case 'post_like':
      return <Heart size={16} />;
    case 'post_comment':
      return <MessageSquare size={16} />;
    case 'friend_request':
    case 'friend_accept':
      return <UserPlus size={16} />;
    case 'coach_post':
      return <Megaphone size={16} />;
    case 'group_post':
      return <Users size={16} />;
    default:
      return <Bell size={16} />;
  }
};

const textFor = (n: AppNotification) => {
  const who = actorName(n.actor);
  switch (n.type) {
    case 'post_like':
      return (<><strong>{who}</strong> ти ја лајкна објавата.</>);
    case 'post_comment':
      return (<><strong>{who}</strong> коментираше на твоја објава.</>);
    case 'friend_request':
      return (<><strong>{who}</strong> ти испрати барање за пријателство.</>);
    case 'friend_accept':
      return (<><strong>{who}</strong> го прифати твоето барање.</>);
    case 'coach_post':
      return (<><strong>{who}</strong> објави ново известување.</>);
    case 'group_post':
      return (<><strong>{who}</strong> објави во групата.</>);
    default:
      return (<><strong>{who}</strong> имаше активност.</>);
  }
};

const NotificationsPage = () => {
  const { notifications, unreadCount, loading, markAllRead } = useNotifications();
  const toast = useToast();

  const handleMarkAllRead = async () => {
    await markAllRead();
    toast.success('Сите известувања се означени како прочитани.');
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="u-page-title">Известувања</h1>
        <p className="u-muted">Активност поврзана со твојот профил и објави.</p>
      </div>

      <Card
        flush
        actions={
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<CheckCheck size={15} />}
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0}
          >
            Означи ги сите ({unreadCount})
          </Button>
        }
        title="Активност"
      >
        {loading ? (
          <div style={{ padding: 'var(--space-xl)' }}>
            <Spinner center label="Вчитување" />
          </div>
        ) : notifications.length === 0 ? (
          <EmptyState icon={<Bell size={28} />} title="Нема известувања" description="Новата активност ќе се појави тука." />
        ) : (
          <div className="notif-list">
            {notifications.map((n) => (
              <div key={n.id} className={`notif ${n.read ? '' : 'is-unread'}`}>
                <span className="avatar-circle" aria-hidden>
                  {safeImageSrc(n.actor?.avatar_url) ? <img src={safeImageSrc(n.actor?.avatar_url)!} alt="" /> : initials(actorName(n.actor))}
                </span>
                <div className="notif__body">
                  <div className="notif__text">
                    <span style={{ color: 'var(--color-primary)', marginRight: 6, verticalAlign: 'middle', display: 'inline-flex' }}>
                      {iconFor(n.type)}
                    </span>
                    {textFor(n)}
                  </div>
                  <div className="notif__time">{relativeMk(n.created_at)}</div>
                </div>
                {!n.read && <span className="notif__dot" aria-label="непрочитано" />}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export default NotificationsPage;
