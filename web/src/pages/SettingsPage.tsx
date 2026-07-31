/**
 * SettingsPage · coach profile basics + session controls.
 *
 * Read-only view of the signed-in coach's profile (name, username, email,
 * avatar), the app version, and a sign-out action from AuthContext.
 */

import type { ReactNode } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { Card, Button, Badge } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';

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

const SettingsPage = () => {
  const { profile, session, signOut } = useAuth();

  // Profile type may omit these optional columns; read them defensively.
  const p = (profile ?? {}) as Record<string, any>;
  const fullName: string = p.full_name || p.username || 'Тренер';
  const avatarUrl: string | null = p.avatar_url ?? null;
  const email: string = p.email || session?.user?.email || '-';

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
