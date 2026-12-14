/**
 * InboxPage · coach message center.
 *
 * Two panes: the conversation list (left) and the selected thread with a
 * composer (right). Threads stream in realtime; opening one clears its
 * unread counter. Card attachments render as a compact readable summary.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  MessageCircle,
  Send,
  Trophy,
  Dumbbell,
  Scale,
  Ruler,
  TrendingUp,
  Award,
  Paperclip,
  Mic,
  Square,
} from 'lucide-react';
import { Button, IconButton, Input, EmptyState, Spinner, useToast } from '../components/ui';
import { useConversations, useThread, type ConversationSummary, type ShareCard, type ChatMessage } from '../lib/chat';
import { uploadChatMedia } from '../lib/chatMedia';
import { useAuth } from '../contexts/AuthContext';
import './InboxPage.css';
import { safeImageSrc } from '../lib/safeUrl';

const initials = (name: string): string =>
  name
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .join('')
    .slice(0, 2)
    .toUpperCase();

const timeShort = (iso: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (sameDay) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  return `${d.getDate()}.${d.getMonth() + 1}`;
};

const kg = (n: number) => `${n.toLocaleString('mk-MK')} кг`;

/** Compact, readable rendering of a share-card attachment inside a bubble. */
const ShareCardSummary = ({ card }: { card: ShareCard }) => {
  switch (card.type) {
    case 'pr':
      return (
        <div className="share-card">
          <div className="share-card__head">
            <Trophy size={15} /> Нов личен рекорд
          </div>
          <div className="share-card__title">{card.exercise_name}</div>
          <div className="share-card__value">
            {kg(card.weight_kg)} × {card.reps}
          </div>
          {card.prev_weight_kg != null && <div className="share-card__meta">Претходно: {kg(card.prev_weight_kg)}</div>}
        </div>
      );
    case 'workout_summary':
      return (
        <div className="share-card">
          <div className="share-card__head">
            <Dumbbell size={15} /> Завршен тренинг
          </div>
          <div className="share-card__title">{card.workout_name}</div>
          <div className="share-card__meta">
            {card.duration_min} мин · {card.exercises} вежби
            {card.sets_completed ? ` · ${card.sets_completed} сетови` : ''}
          </div>
        </div>
      );
    case 'weight':
      return (
        <div className="share-card">
          <div className="share-card__head">
            <Scale size={15} /> Тежина
          </div>
          <div className="share-card__value">{kg(card.weight_kg)}</div>
          {card.delta_kg != null && (
            <div className="share-card__meta">
              {card.delta_kg > 0 ? '+' : ''}
              {card.delta_kg.toLocaleString('mk-MK')} кг {card.period_label}
            </div>
          )}
        </div>
      );
    case 'measurement':
      return (
        <div className="share-card">
          <div className="share-card__head">
            <Ruler size={15} /> Мерење
          </div>
          <div className="share-card__title">{card.label}</div>
          <div className="share-card__value">{card.value_cm.toLocaleString('mk-MK')} см</div>
        </div>
      );
    case 'photo_compare':
      return (
        <div className="share-card">
          <div className="share-card__head">
            <TrendingUp size={15} /> Напредок (фотографии)
          </div>
          <div className="share-card__meta">
            Споредба: {new Date(card.before_date).toLocaleDateString('mk-MK')} →{' '}
            {new Date(card.after_date).toLocaleDateString('mk-MK')}
          </div>
        </div>
      );
    case 'badge':
      return (
        <div className="share-card">
          <div className="share-card__head">
            <Award size={15} /> Ново достигнување
          </div>
          <div className="share-card__meta">{card.badge_id}</div>
        </div>
      );
    default:
      return null;
  }
};

const Avatar = ({ name, url }: { name: string; url: string | null }) => {
  const src = safeImageSrc(url);
  return (
    <span className="avatar-circle" aria-hidden>
      {src ? <img src={src} alt="" /> : initials(name)}
    </span>
  );
};

const ThreadPane = ({ conversation }: { conversation: ConversationSummary }) => {
  const { session } = useAuth();
  const coachId = session?.user?.id;
  const { messages, loading, owned, send, sendMedia, markRead } = useThread(conversation.id);
  const toast = useToast();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recStartRef = useRef<number>(0);

  // Clear the unread counter once the thread is opened and ownership is confirmed.
  useEffect(() => {
    if (owned && conversation.unread_count_trainer > 0) void markRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.id, owned]);

  // A message that arrives while the thread is open is read right away · unless
  // the coach is in another tab, then it counts once they come back.
  const lastMessage = messages[messages.length - 1];
  const unseenId =
    lastMessage && lastMessage.sender_id !== coachId && !lastMessage.read_at ? lastMessage.id : null;
  useEffect(() => {
    if (!owned || !unseenId) return;
    const markIfVisible = () => {
      if (document.visibilityState === 'visible') void markRead();
    };
    markIfVisible();
    document.addEventListener('visibilitychange', markIfVisible);
    return () => document.removeEventListener('visibilitychange', markIfVisible);
  }, [owned, unseenId, markRead]);

  // Keep the view pinned to the newest message.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages.length]);

  const onSend = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    const res = await send(text);
    if (res.success) setDraft('');
    else toast.error(res.error ?? 'Праќањето не успеа.');
    setSending(false);
  };

  const uploadAndSend = async (file: Blob, opts?: { name?: string; durationMs?: number }) => {
    if (!coachId || uploading) return;
    setUploading(true);
    const up = await uploadChatMedia(file, coachId, opts);
    if (up.success && up.media) {
      const res = await sendMedia(
        { ...up.media, media_meta: up.media.media_meta as Record<string, unknown> },
        draft.trim() || undefined,
      );
      if (res.success) setDraft('');
      else toast.error(res.error ?? 'Праќањето не успеа.');
    } else {
      toast.error(up.error ?? 'Прикачувањето не успеа.');
    }
    setUploading(false);
  };

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) await uploadAndSend(f, { name: f.name });
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size) chunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const durationMs = Date.now() - recStartRef.current;
        await uploadAndSend(blob, { name: 'audio.webm', durationMs });
      };
      recStartRef.current = Date.now();
      mr.start();
      recRef.current = mr;
      setRecording(true);
    } catch {
      toast.error('Не може да се пристапи до микрофонот.');
    }
  };

  const stopRecording = () => {
    recRef.current?.stop();
    recRef.current = null;
    setRecording(false);
  };

  return (
    <section className="inbox__thread">
      <header className="inbox__thread-head">
        <Avatar name={conversation.clientName} url={conversation.clientAvatar} />
        <span className="inbox__thread-name">{conversation.clientName}</span>
      </header>

      <div className="inbox__messages" ref={scrollRef}>
        {loading ? (
          <Spinner center label="Вчитување пораки" />
        ) : !owned ? (
          <EmptyState
            icon={<MessageCircle size={28} />}
            title="Нема разговори"
            description="Разговорите со клиентите ќе се појават тука."
          />
        ) : (
          messages.map((m: ChatMessage) => {
            const out = m.sender_id === coachId;
            return (
              <div key={m.id} className={`msg ${out ? 'msg--out' : 'msg--in'}`}>
                {m.card ? (
                  <ShareCardSummary card={m.card} />
                ) : (
                  <>
                    {m.media_type === 'image' && safeImageSrc(m.media_url) && (
                      <img className="msg__img" src={safeImageSrc(m.media_url)!} alt="" />
                    )}
                    {m.media_type === 'video' && safeImageSrc(m.media_url) && (
                      <video className="msg__video" src={safeImageSrc(m.media_url)!} controls preload="metadata" />
                    )}
                    {m.media_type === 'audio' && safeImageSrc(m.media_url) && (
                      <audio className="msg__audio" src={safeImageSrc(m.media_url)!} controls preload="metadata" />
                    )}
                    {!m.media_url && safeImageSrc(m.image_url) && (
                      <img className="msg__img" src={safeImageSrc(m.image_url)!} alt="" />
                    )}
                    {m.content && <div className="msg__text">{m.content}</div>}
                  </>
                )}
                <span className="msg__time">{timeShort(m.created_at)}</span>
              </div>
            );
          })
        )}
      </div>

      <div className="inbox__composer">
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          hidden
          onChange={onPickFile}
        />
        <IconButton
          size="lg"
          className="inbox__composer-btn"
          aria-label="Прикачи слика или видео"
          title="Прикачи слика или видео"
          onClick={() => fileRef.current?.click()}
          disabled={uploading || recording}
        >
          <Paperclip size={18} />
        </IconButton>
        <IconButton
          size="lg"
          className={`inbox__composer-btn${recording ? ' is-recording' : ''}`}
          aria-label={recording ? 'Запри снимање' : 'Сними аудио порака'}
          title={recording ? 'Запри снимање' : 'Сними аудио порака'}
          onClick={recording ? stopRecording : startRecording}
          disabled={uploading}
        >
          {recording ? <Square size={18} /> : <Mic size={18} />}
        </IconButton>
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void onSend();
            }
          }}
          placeholder={recording ? 'Снимање…' : uploading ? 'Прикачување…' : 'Напиши порака…'}
          aria-label="Порака"
          disabled={recording}
        />
        <Button onClick={onSend} disabled={!owned || !draft.trim() || sending || uploading} leftIcon={<Send size={16} />}>
          Прати
        </Button>
      </div>
    </section>
  );
};

const InboxPage = () => {
  const { conversations, loading } = useConversations();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // "/inbox?client=<id>" opens that client's thread (from the client page).
  const [searchParams] = useSearchParams();
  const clientParam = searchParams.get('client');
  const clientConversationId = conversations.find((c) => c.user_id === clientParam)?.id ?? null;
  useEffect(() => {
    if (clientConversationId) setSelectedId(clientConversationId);
  }, [clientConversationId]);

  const selected = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  return (
    <div className="page inbox-page">
      <div className="page-head">
        <h1 className="u-page-title">Пораки</h1>
        <p className="u-muted">Разговори со твоите клиенти.</p>
      </div>

      <div className="inbox">
        <aside className="inbox__list">
          <div className="inbox__list-head">Разговори</div>
          <div className="inbox__list-scroll">
            {loading ? (
              <Spinner center label="Вчитување" />
            ) : conversations.length === 0 ? (
              <EmptyState
                icon={<MessageCircle size={28} />}
                title="Нема разговори"
                description="Разговорите со клиентите ќе се појават тука."
              />
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  className={`inbox__conv ${c.id === selectedId ? 'is-active' : ''}`}
                  onClick={() => setSelectedId(c.id)}
                >
                  <Avatar name={c.clientName} url={c.clientAvatar} />
                  <div className="inbox__conv-info">
                    <div className="inbox__conv-name">{c.clientName}</div>
                    <div className={`inbox__conv-preview ${c.unread_count_trainer > 0 ? 'is-unread' : ''}`}>
                      {c.lastMessage || 'Нема пораки'}
                    </div>
                  </div>
                  <div className="inbox__conv-meta">
                    <span className="inbox__conv-time">{timeShort(c.last_message_at)}</span>
                    {c.unread_count_trainer > 0 && <span className="inbox__unread">{c.unread_count_trainer}</span>}
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        {selected ? (
          <ThreadPane key={selected.id} conversation={selected} />
        ) : (
          <section className="inbox__thread">
            <div className="inbox__placeholder">
              {clientParam && !loading && !clientConversationId
                ? 'Овој клиент сè уште нема започнато разговор.'
                : 'Избери разговор за да започнеш.'}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default InboxPage;
