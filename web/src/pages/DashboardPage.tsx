/**
 * DashboardPage · Phase A overview stub.
 *
 * Greeting + a row of live StatTiles pulling real counts from the same
 * Supabase tables the mobile app uses. Richer charts land in a later phase;
 * for now the tiles are the real content.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Utensils, ClipboardList, MessageSquare, CheckCircle2 } from 'lucide-react';
import type { PostgrestError } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, EmptyState, Skeleton, StatTile } from '../components/ui';
import DashboardCharts from '../components/DashboardCharts';
import { useClients, type ClientRow } from '../lib/clients';
import './DashboardPage.css';

interface Stats {
  clients: number;
  mealAssignments: number;
  programs: number;
  unreadMessages: number;
}

/** Turn a Supabase count response into a number; log + return 0 on error. */
const asCount = (
  table: string,
  { count, error }: { count: number | null; error: PostgrestError | null }
): number => {
  if (error) {
    console.error(`Грешка при броење на ${table}:`, error.message);
    return 0;
  }
  return count ?? 0;
};

/* ------------------- Клиенти во ризик ------------------- */

/** Sentinel "days since last workout" for clients who never trained. */
const NEVER = Number.MAX_SAFE_INTEGER;

const daysSince = (iso: string): number => {
  const then = new Date(iso).setHours(0, 0, 0, 0);
  const now = new Date().setHours(0, 0, 0, 0);
  return Math.round((now - then) / 86_400_000);
};

const clientName = (c: ClientRow): string => c.full_name?.trim() || c.username;

const initials = (name: string): string =>
  name
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .join('')
    .slice(0, 2)
    .toUpperCase();

const AtRiskClientsCard = () => {
  const { clients, loading } = useClients();

  const atRisk = useMemo(
    () =>
      clients
        .map((c) => ({ client: c, days: c.lastWorkoutAt ? daysSince(c.lastWorkoutAt) : NEVER }))
        .filter((r) => r.days >= 7)
        .sort((a, b) => b.days - a.days)
        .slice(0, 8),
    [clients]
  );

  return (
    <Card title="Клиенти во ризик">
      {loading ? (
        <div className="u-col u-gap-md" style={{ padding: 'var(--space-sm) 0' }}>
          <Skeleton variant="line" width="60%" height={16} />
          <Skeleton variant="line" width="45%" height={16} />
          <Skeleton variant="line" width="52%" height={16} />
        </div>
      ) : atRisk.length === 0 ? (
        <EmptyState
          compact
          icon={<CheckCircle2 size={28} style={{ color: 'var(--color-success)' }} />}
          title="Сите клиенти се активни"
          description="Нема клиенти без тренинг 7 или повеќе дена."
        />
      ) : (
        <div className="risk-list">
          {atRisk.map(({ client, days }) => (
            <Link key={client.id} to={`/clients/${client.id}`} className="risk-row">
              <span className="risk-avatar" aria-hidden>
                {initials(clientName(client))}
              </span>
              <span className="u-col" style={{ gap: 2 }}>
                <span className="risk-row__name">{clientName(client)}</span>
                <span className="risk-row__meta">
                  последен тренинг: {days === NEVER ? 'никогаш' : `пред ${days} дена`}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
};

const DashboardPage = () => {
  const { profile, session } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const coachId = session?.user?.id;

    const load = async () => {
      const [clients, mealAssignments, programs, unread] = await Promise.all([
        supabase
          .from('profiles')
          .select('*', { count: 'exact', head: true })
          .eq('is_trainer', false),
        supabase
          .from('meal_plan_assignments')
          .select('*', { count: 'exact', head: true })
          .eq('is_active', true),
        supabase.from('programs').select('*', { count: 'exact', head: true }),
        coachId
          ? supabase
              .from('messages')
              .select('*', { count: 'exact', head: true })
              .eq('recipient_id', coachId)
              .is('read_at', null)
          : Promise.resolve({ count: 0, error: null }),
      ]);

      if (!active) return;
      setStats({
        clients: asCount('profiles', clients),
        mealAssignments: asCount('meal_plan_assignments', mealAssignments),
        programs: asCount('programs', programs),
        unreadMessages: asCount('messages', unread),
      });
      setLoading(false);
    };

    void load();
    return () => {
      active = false;
    };
  }, [session?.user?.id]);

  const coachName = profile?.username || 'тренеру';

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="u-page-title">Здраво, {coachName}</h1>
        <p className="u-muted">Краток преглед на твоите клиенти и содржини.</p>
      </div>

      <div className="stat-grid">
        <StatTile
          label="Клиенти"
          value={stats?.clients ?? 0}
          hint="Активни корисници"
          loading={loading}
          icon={<Users size={20} />}
        />
        <StatTile
          label="Планови за исхрана"
          value={stats?.mealAssignments ?? 0}
          hint="Доделени на клиенти"
          loading={loading}
          icon={<Utensils size={20} />}
        />
        <StatTile
          label="Програми"
          value={stats?.programs ?? 0}
          hint="Во библиотеката"
          loading={loading}
          icon={<ClipboardList size={20} />}
        />
        <StatTile
          label="Непрочитани пораки"
          value={stats?.unreadMessages ?? 0}
          hint="Од клиенти"
          loading={loading}
          icon={<MessageSquare size={20} />}
        />
      </div>

      <AtRiskClientsCard />

      <DashboardCharts />
    </div>
  );
};

export default DashboardPage;
