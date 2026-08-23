/**
 * SettingsPage · coach profile basics + session controls.
 *
 * Read-only view of the signed-in coach's profile (name, username, email,
 * avatar), the app version, and a sign-out action from AuthContext.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LogOut, ShieldCheck, Upload, X, Plus } from 'lucide-react';
import { Card, Button, Badge, Textarea, Input, useToast } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { safeImageSrc } from '../lib/safeUrl';
import { getCoachStory, saveCoachStory } from '../lib/coachStory';
import { uploadToR2 } from '../lib/r2Upload';

const APP_VERSION = '1.0.0';

const initials = (name: string) =>
  name.split(' ').map((w) => w[0]).filter(Boolean).join('').slice(0, 2).toUpperCase();

const Row = ({ label, value }: { label: string; value: ReactNode }) => (
  <div
    className="u-row u-between"
    style={{ padding: 'var(--space-md) 0', borderBottom: '1px solid var(--color-border)', gap: 'var(--space-lg)' }}
  >
    <span className="u-muted">{label}</span>
    <span style={{ fontWeight: 500, textAlign: 'right', minWidth: 0, wordBreak: 'break-word' }}>{value || '-'}</span>
  </div>
);

/** Hero photo upload — same uploadToR2('coach-photo') flow as ExercisesPage's
 * MediaUploadField, kept local since that one lives in ExercisesPage.css
 * with exercise-specific classes; this uses SettingsPage's inline-style
 * convention instead. */
const PhotoUploadField = ({ value, onChange }: { value: string | null; onChange: (url: string | null) => void }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setErr(null);
    setUploading(true);
    setPct(0);
    const res = await uploadToR2(f, 'coach-photo', setPct);
    setUploading(false);
    if (res.success && res.url) onChange(res.url);
    else setErr(res.error ?? 'Прикачувањето не успеа.');
  };

  return (
    <div className="u-col" style={{ gap: 'var(--space-sm)' }}>
      {value ? (
        <img
          src={value}
          alt=""
          style={{ width: 160, height: 160, borderRadius: 'var(--radius-lg)', objectFit: 'cover' }}
        />
      ) : null}
      <div className="u-row u-gap-sm" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={onPick} />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          leftIcon={<Upload size={15} />}
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? `Прикачување… ${pct}%` : value ? 'Замени' : 'Прикачи слика'}
        </Button>
        {value && !uploading ? (
          <Button variant="ghost" size="sm" type="button" leftIcon={<X size={15} />} onClick={() => onChange(null)}>
            Отстрани
          </Button>
        ) : null}
      </div>
      {err ? <div style={{ color: 'var(--color-danger)', fontSize: 'var(--fs-sm)' }}>{err}</div> : null}
    </div>
  );
};

/** Repeatable string list (achievements / quotes) — add via Enter or the
 * button, remove per row. */
const ListEditor = ({
  items,
  onChange,
  placeholder,
  addLabel,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  addLabel: string;
}) => {
  const [draft, setDraft] = useState('');

  const add = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onChange([...items, trimmed]);
    setDraft('');
  };

  return (
    <div className="u-col" style={{ gap: 'var(--space-sm)' }}>
      {items.map((item, i) => (
        <div key={i} className="u-row u-between u-gap-sm" style={{ alignItems: 'center' }}>
          <span style={{ flex: 1, minWidth: 0, wordBreak: 'break-word' }}>{item}</span>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            aria-label="Отстрани"
            onClick={() => onChange(items.filter((_, idx) => idx !== i))}
          >
            <X size={15} />
          </Button>
        </div>
      ))}
      <div className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          style={{ flex: 1 }}
        />
        <Button variant="secondary" size="sm" type="button" leftIcon={<Plus size={15} />} onClick={add}>
          {addLabel}
        </Button>
      </div>
    </div>
  );
};

const SettingsPage = () => {
  const { profile, session, signOut } = useAuth();
  const toast = useToast();

  // Profile type may omit these optional columns; read them defensively.
  const p = (profile ?? {}) as Record<string, any>;
  const fullName: string = p.full_name || p.username || 'Тренер';
  const avatarUrl: string | null = safeImageSrc(p.avatar_url);
  const email: string = p.email || session?.user?.email || '-';

  // Coach story — bio/achievements/quotes/hero photo shown in the mobile
  // app (Welcome screen, chat header, Home banner, Profile menu all deep
  // link into it).
  const [storyLoading, setStoryLoading] = useState(true);
  const [storySaving, setStorySaving] = useState(false);
  const [heroPhotoUrl, setHeroPhotoUrl] = useState<string | null>(null);
  const [bio, setBio] = useState('');
  const [achievements, setAchievements] = useState<string[]>([]);
  const [quotes, setQuotes] = useState<string[]>([]);

  useEffect(() => {
    if (!profile?.id) return;
    let active = true;
    (async () => {
      setStoryLoading(true);
      const { data, error } = await getCoachStory(profile.id);
      if (!active) return;
      if (error) toast.error(error);
      if (data) {
        setHeroPhotoUrl(data.hero_photo_url);
        setBio(data.bio ?? '');
        setAchievements(data.achievements ?? []);
        setQuotes(data.quotes ?? []);
      }
      setStoryLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSaveStory = async () => {
    if (!profile?.id) return;
    setStorySaving(true);
    const res = await saveCoachStory(profile.id, {
      hero_photo_url: heroPhotoUrl,
      bio: bio.trim() || null,
      achievements,
      quotes,
    });
    setStorySaving(false);
    if (res.success) toast.success('Зачувано.');
    else toast.error(res.error ?? 'Не успеа зачувувањето.');
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="u-page-title">Поставки</h1>
        <p className="u-muted">Твојот профил и апликацијата.</p>
      </div>

      <div style={{ maxWidth: 'var(--measure-form)', display: 'flex', flexDirection: 'column', gap: 'var(--space-xl)' }}>
        <Card title="Профил">
          <div className="u-row u-gap-lg" style={{ marginBottom: 'var(--space-lg)' }}>
            <span
              style={{
                width: 64,
                height: 64,
                borderRadius: 'var(--radius-full)',
                background: 'var(--color-primary-soft)',
                color: 'var(--color-primary-active)',
                fontFamily: 'var(--font-heading)',
                fontWeight: 600,
                fontSize: 'var(--fs-xl)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                overflow: 'hidden',
              }}
              aria-hidden
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                initials(fullName)
              )}
            </span>
            <div className="u-col" style={{ gap: 4 }}>
              <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 600, fontSize: 'var(--fs-lg)' }}>
                {fullName}
              </span>
              <Badge tone="primary">
                <ShieldCheck size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                Тренер
              </Badge>
            </div>
          </div>

          <Row label="Целосно име" value={p.full_name} />
          <Row label="Корисничко име" value={p.username} />
          <Row label="Е-пошта" value={email} />
        </Card>

        <Card
          title="Приказна на тренерот"
          actions={
            <Button size="sm" onClick={handleSaveStory} disabled={storyLoading || storySaving}>
              {storySaving ? 'Се зачувува…' : 'Зачувај'}
            </Button>
          }
        >
          {storyLoading ? (
            <div className="u-muted">Се вчитува…</div>
          ) : (
            <div className="u-col" style={{ gap: 'var(--space-xl)' }}>
              <p className="u-muted" style={{ margin: 0 }}>
                Ова се прикажува во апликацијата — на почетниот екран, во разговорот и на профилот на
                клиентите.
              </p>

              <div className="u-col" style={{ gap: 'var(--space-sm)' }}>
                <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>
                  Слика
                </span>
                <PhotoUploadField value={heroPhotoUrl} onChange={setHeroPhotoUrl} />
              </div>

              <div className="u-col" style={{ gap: 'var(--space-sm)' }}>
                <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>
                  Биографија
                </span>
                <Textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={4}
                  placeholder="Кажи им на клиентите кој си и зошто го работиш ова."
                />
              </div>

              <div className="u-col" style={{ gap: 'var(--space-sm)' }}>
                <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>
                  Достигнувања
                </span>
                <ListEditor
                  items={achievements}
                  onChange={setAchievements}
                  placeholder="на пр. Сертифициран персонален тренер"
                  addLabel="Додади"
                />
              </div>

              <div className="u-col" style={{ gap: 'var(--space-sm)' }}>
                <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>
                  Цитати
                </span>
                <ListEditor
                  items={quotes}
                  onChange={setQuotes}
                  placeholder="на пр. Дисциплината е мостот до целите."
                  addLabel="Додади"
                />
              </div>
            </div>
          )}
        </Card>

        <Card title="Апликација">
          <Row label="Верзија" value={APP_VERSION} />
          <div style={{ marginTop: 'var(--space-lg)' }}>
            <Button variant="danger" leftIcon={<LogOut size={16} />} onClick={() => signOut()}>
              Одјави се
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default SettingsPage;
