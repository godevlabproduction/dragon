/**
 * DashboardPage — Phase A overview stub.
 *
 * Greeting + a row of live StatTiles pulling real counts from the same
 * Supabase tables the mobile app uses. Richer charts land in a later phase;
 * for now the tiles are the real content.
 */

import { useEffect, useState } from 'react';
import { Users, Utensils, ClipboardList, MessageSquare } from 'lucide-react';
import type { PostgrestError } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import { StatTile } from '../components/ui';
import DashboardCharts from '../components/DashboardCharts';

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
        supabase.from('meal_plan_assignments').select('*', { count: 'exact', head: true }),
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

      <DashboardCharts />
    </div>
  );
};

export default DashboardPage;
