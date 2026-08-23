/**
 * FeedPage · coach broadcast feed and group management.
 *
 * Feed tab: compose a post (text + optional image URL) and manage existing
 * coach posts (delete). Groups tab: list/create/delete groups and, per group,
 * add or remove clients from the roster.
 */

import { useEffect, useMemo, useState } from 'react';
import { Trash2, Plus, Users, Rss, UserPlus, UserMinus, Megaphone, Check, Hourglass, Image as ImageIcon, X } from 'lucide-react';
import { Button, Card, Field, Modal, EmptyState, Spinner, Badge, Tabs, Textarea, ConfirmDialog, useToast } from '../components/ui';
import { uploadToR2 } from '../lib/r2Upload';
import {
  useCoachFeed,
  usePendingPosts,
  useGroups,
  useClients,
  type CoachGroup,
  type ClientProfile,
  type PendingPost,
} from '../lib/feed';
import './FeedPage.css';
import { safeImageSrc } from '../lib/safeUrl';

const dateMk = (iso: string) => new Date(iso).toLocaleDateString('mk-MK', { day: 'numeric', month: 'long', year: 'numeric' });

const nameOf = (p: ClientProfile) => p.full_name || p.username;

/** Downscale to max 1600px JPEG so feed photos stay light. */
async function downscaleImage(file: File, maxPx: number): Promise<File> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.type === 'image/jpeg') return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.85),
  );
  return new File([blob ?? file], 'post.jpg', { type: 'image/jpeg' });
}

const initials = (name: string) =>
  name.split(' ').map((w) => w[0]).filter(Boolean).join('').slice(0, 2).toUpperCase();

const Avatar = ({ name, url }: { name: string; url: string | null }) => {
  const src = safeImageSrc(url);
  return (
    <span className="avatar-circle" aria-hidden>
      {src ? <img src={src} alt="" /> : initials(name)}
    </span>
  );
};

/* ----------------------- Pending approvals ----------------------- */

const PendingSection = () => {
  const { posts, loading, approvePost, rejectPost } = usePendingPosts();
  const toast = useToast();
  const [rejecting, setRejecting] = useState<PendingPost | null>(null);

  if (loading || posts.length === 0) return null;

  const approve = async (p: PendingPost) => {
    const res = await approvePost(p.id);
    if (res.success) toast.success('Објавата е одобрена.');
    else toast.error(res.error ?? 'Објавата не е одобрена.');
  };

  const reject = async () => {
    if (!rejecting) return;
    const res = await rejectPost(rejecting.id);
    setRejecting(null);
    if (res.success) toast.success('Објавата е избришана.');
    else toast.error(res.error ?? 'Објавата не е избришана.');
  };

  return (
    <Card title={`За одобрување (${posts.length})`}>
      <div className="pending-list">
        {posts.map((p) => (
          <article key={p.id} className="post post--flat">
            <div className="post__head">
              <span>
                <strong>{p.author_name}</strong>
                <span className="post__date" style={{ marginLeft: 8 }}>
                  {dateMk(p.created_at)}
                  {p.group_name ? ` · ${p.group_name}` : ''}
                </span>
              </span>
              <Badge tone="warning">
                <Hourglass size={12} aria-hidden /> Чека одобрување
              </Badge>
            </div>
            <div className="post__content">{p.content}</div>
            {safeImageSrc(p.image_url) && <img className="post__img" src={safeImageSrc(p.image_url)!} alt="" />}
            <div className="u-row u-gap-xs" style={{ marginTop: 8 }}>
              <Button size="sm" leftIcon={<Check size={15} />} onClick={() => approve(p)}>
                Одобри
              </Button>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 size={15} />}
                onClick={() => setRejecting(p)}
              >
                Избриши
              </Button>
            </div>
          </article>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(rejecting)}
        title="Избриши објава"
        message="Објавата на клиентот ќе биде избришана без да се објави."
        confirmLabel="Избриши"
        onConfirm={reject}
        onClose={() => setRejecting(null)}
      />
    </Card>
  );
};

/* --------------------------- Feed tab --------------------------- */

const FeedTab = () => {
  const { posts, loading, createPost, deletePost } = useCoachFeed();
  const toast = useToast();
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imgPct, setImgPct] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onPickImage = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    setImgPct(0);
    try {
      const scaled = await downscaleImage(file, 1600);
      const res = await uploadToR2(scaled, 'thumbnail', setImgPct);
      if (res.success && res.url) setImageUrl(res.url);
      else toast.error(res.error ?? 'Прикачувањето не успеа.');
    } catch {
      toast.error('Прикачувањето не успеа.');
    } finally {
      setImgPct(null);
    }
  };

  const submit = async () => {
    if (!content.trim() || busy) return;
    setBusy(true);
    setErr(null);
    const res = await createPost(content, imageUrl || undefined);
    if (res.success) {
      setContent('');
      setImageUrl('');
      // Public (non-group) posts are push-notified to every client by the backend.
      toast.success('Објавено и испратено до сите клиенти.');
    } else {
      setErr(res.error ?? 'Грешка при објавување.');
    }
    setBusy(false);
  };

  return (
    <div className="feed-grid">
      <Card title="Нова објава">
        <div className="composer-fields">
          <Textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Сподели известување со сите клиенти…"
            aria-label="Содржина на објавата"
          />
          <div className="composer-field-label">Слика (опционално)</div>
          {imageUrl ? (
            <div className="composer-imgpreview">
              <img src={imageUrl} alt="" />
              <button
                type="button"
                className="composer-imgpreview__remove"
                onClick={() => setImageUrl('')}
                aria-label="Отстрани слика"
              >
                <X size={13} />
              </button>
            </div>
          ) : (
            <label className={`composer-imgpick${imgPct !== null ? ' composer-imgpick--busy' : ''}`}>
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={imgPct !== null}
                onChange={(e) => {
                  void onPickImage(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <ImageIcon size={15} aria-hidden />
              {imgPct !== null ? `Се прикачува… ${imgPct}%` : 'Додади слика'}
            </label>
          )}
          {err && <span style={{ color: 'var(--color-danger)', fontSize: 'var(--fs-sm)' }}>{err}</span>}
          <div>
            <Button onClick={submit} disabled={!content.trim() || busy} leftIcon={<Plus size={16} />}>
              Објави
            </Button>
          </div>
          <p className="composer-hint">
            <Megaphone size={14} aria-hidden />
            Јавната објава се испраќа како известување до сите клиенти.
          </p>
        </div>
      </Card>

      <PendingSection />

      {loading ? (
        <Spinner center label="Вчитување објави" />
      ) : posts.length === 0 ? (
        <EmptyState icon={<Rss size={28} />} title="Нема објави" description="Твоите објави ќе се појават тука." />
      ) : (
        posts.map((p) => (
          <article key={p.id} className="post">
            <div className="post__head">
              <span className="post__date">{dateMk(p.created_at)}</span>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 size={15} />}
                onClick={() => deletePost(p.id)}
                aria-label="Избриши објава"
              >
                Избриши
              </Button>
            </div>
            <div className="post__content">{p.content}</div>
            {safeImageSrc(p.image_url) && <img className="post__img" src={safeImageSrc(p.image_url)!} alt="" />}
          </article>
        ))
      )}
    </div>
  );
};

/* ------------------------- Group members ------------------------ */

const MemberManager = ({
  group,
  clients,
  fetchMembers,
  addMember,
  removeMember,
}: {
  group: CoachGroup;
  clients: ClientProfile[];
  fetchMembers: (groupId: string) => Promise<ClientProfile[]>;
  addMember: (groupId: string, userId: string) => Promise<{ success: boolean; error?: string }>;
  removeMember: (groupId: string, userId: string) => Promise<{ success: boolean; error?: string }>;
}) => {
  const [memberIds, setMemberIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchMembers(group.id).then((rows) => {
      if (active) {
        setMemberIds(new Set(rows.map((r) => r.id)));
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [group.id, fetchMembers]);

  const { members, nonMembers } = useMemo(() => {
    const members: ClientProfile[] = [];
    const nonMembers: ClientProfile[] = [];
    clients.forEach((c) => (memberIds.has(c.id) ? members : nonMembers).push(c));
    return { members, nonMembers };
  }, [clients, memberIds]);

  const add = async (c: ClientProfile) => {
    setMemberIds((prev) => new Set(prev).add(c.id));
    const res = await addMember(group.id, c.id);
    if (!res.success) setMemberIds((prev) => { const n = new Set(prev); n.delete(c.id); return n; });
  };
  const remove = async (c: ClientProfile) => {
    setMemberIds((prev) => { const n = new Set(prev); n.delete(c.id); return n; });
    const res = await removeMember(group.id, c.id);
    if (!res.success) setMemberIds((prev) => new Set(prev).add(c.id));
  };

  if (loading) return <Spinner center label="Вчитување членови" />;

  return (
    <div>
      <div className="member-section-title">Членови ({members.length})</div>
      <div className="member-list">
        {members.length === 0 ? (
          <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>Сè уште нема членови.</span>
        ) : (
          members.map((c) => (
            <div key={c.id} className="member-row">
              <Avatar name={nameOf(c)} url={c.avatar_url} />
              <span className="member-row__name">{nameOf(c)}</span>
              <Button variant="ghost" size="sm" leftIcon={<UserMinus size={15} />} onClick={() => remove(c)}>
                Отстрани
              </Button>
            </div>
          ))
        )}
      </div>

      <div className="member-section-title">Достапни клиенти ({nonMembers.length})</div>
      <div className="member-list">
        {nonMembers.map((c) => (
          <div key={c.id} className="member-row">
            <Avatar name={nameOf(c)} url={c.avatar_url} />
            <span className="member-row__name">{nameOf(c)}</span>
            <Button variant="secondary" size="sm" leftIcon={<UserPlus size={15} />} onClick={() => add(c)}>
              Додади
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
};

/* -------------------------- Groups tab -------------------------- */

const GroupsTab = () => {
  const { groups, loading, createGroup, deleteGroup, fetchMembers, addMember, removeMember } = useGroups();
  const { clients } = useClients();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [active, setActive] = useState<CoachGroup | null>(null);

  const submitCreate = async () => {
    if (!name.trim()) return;
    const res = await createGroup(name, desc);
    if (res.success) {
      setName('');
      setDesc('');
      setCreating(false);
    }
  };

  return (
    <div className="page" style={{ gap: 'var(--space-lg)' }}>
      <div className="u-row u-between">
        <p className="u-muted">Организирај клиенти во групи за насочени објави.</p>
        <Button leftIcon={<Plus size={16} />} onClick={() => setCreating(true)}>
          Нова група
        </Button>
      </div>

      {loading ? (
        <Spinner center label="Вчитување групи" />
      ) : groups.length === 0 ? (
        <EmptyState icon={<Users size={28} />} title="Нема групи" description="Создади група за да групираш клиенти." />
      ) : (
        <div className="group-grid">
          {groups.map((g) => (
            <div key={g.id} className="group-card">
              <span className="group-card__name">{g.name}</span>
              <span className="group-card__desc">{g.description || 'Без опис.'}</span>
              <div className="group-card__foot">
                <Badge tone="primary">{g.member_count} членови</Badge>
                <div className="u-row u-gap-xs">
                  <Button variant="secondary" size="sm" leftIcon={<Users size={15} />} onClick={() => setActive(g)}>
                    Членови
                  </Button>
                  <Button variant="ghost" size="sm" leftIcon={<Trash2 size={15} />} onClick={() => deleteGroup(g.id)} aria-label="Избриши група" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Нова група"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)}>Откажи</Button>
            <Button onClick={submitCreate} disabled={!name.trim()}>Создади</Button>
          </>
        }
      >
        <div className="composer-fields">
          <Field label="Име на групата" value={name} onChange={(e) => setName(e.target.value)} placeholder="пр. Почетници" />
          <Field label="Опис (опционално)" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Кратко за групата" />
        </div>
      </Modal>

      <Modal open={Boolean(active)} onClose={() => setActive(null)} title={active ? `Членови · ${active.name}` : ''}>
        {active && (
          <MemberManager
            group={active}
            clients={clients}
            fetchMembers={fetchMembers}
            addMember={addMember}
            removeMember={removeMember}
          />
        )}
      </Modal>
    </div>
  );
};

/* ----------------------------- Page ----------------------------- */

const FeedPage = () => {
  const [tab, setTab] = useState<'feed' | 'groups'>('feed');

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="u-page-title">Феед</h1>
        <p className="u-muted">Објави за клиентите и управување со групи.</p>
      </div>

      <Tabs
        items={[
          { key: 'feed', label: 'Феед' },
          { key: 'groups', label: 'Групи' },
        ]}
        active={tab}
        onChange={(k) => setTab(k as 'feed' | 'groups')}
      />

      {tab === 'feed' ? <FeedTab /> : <GroupsTab />}
    </div>
  );
};

export default FeedPage;
