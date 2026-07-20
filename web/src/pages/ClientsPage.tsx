/**
 * ClientsPage — searchable table of all clients (non-trainer profiles).
 * Row click navigates to /clients/:id. Columns: name, email/username,
 * last workout, active program?, active meal plan?.
 */

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Search } from 'lucide-react';
import { Card, Table, Badge, Input, Spinner, EmptyState, type Column } from '../components/ui';
import { useClients, type ClientRow } from '../lib/clients';

const daysSince = (iso: string): number => {
  const then = new Date(iso).setHours(0, 0, 0, 0);
  const now = new Date().setHours(0, 0, 0, 0);
  return Math.round((now - then) / 86_400_000);
};

const lastWorkoutLabel = (iso?: string): string => {
  if (!iso) return 'Нема тренинзи';
  const d = daysSince(iso);
  if (d <= 0) return 'Денес';
  if (d === 1) return 'Вчера';
  return `Пред ${d} дена`;
};

const displayName = (c: ClientRow): string => c.full_name?.trim() || c.username;

const ClientsPage = () => {
  const navigate = useNavigate();
  const { clients, loading, error } = useClients();
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) => {
      return (
        displayName(c).toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.username || '').toLowerCase().includes(q)
      );
    });
  }, [clients, query]);

  const columns: Column<ClientRow>[] = [
    {
      key: 'name',
      header: 'Клиент',
      render: (c) => (
        <div className="u-col" style={{ gap: 2 }}>
          <span style={{ fontWeight: 600 }}>{displayName(c)}</span>
          {c.subscription_tier === 'premium' && (
            <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-primary)' }}>Премиум</span>
          )}
        </div>
      ),
    },
    {
      key: 'email',
      header: 'Е-пошта / корисник',
      render: (c) => <span className="u-muted">{c.email || c.username}</span>,
    },
    {
      key: 'lastWorkout',
      header: 'Последен тренинг',
      render: (c) => <span className="u-muted">{lastWorkoutLabel(c.lastWorkoutAt)}</span>,
    },
    {
      key: 'program',
      header: 'Програма',
      align: 'center',
      width: '130px',
      render: (c) =>
        c.hasProgram ? <Badge tone="success">Активна</Badge> : <Badge tone="neutral">—</Badge>,
    },
    {
      key: 'meal',
      header: 'Исхрана',
      align: 'center',
      width: '130px',
      render: (c) =>
        c.hasMealPlan ? <Badge tone="success">Активна</Badge> : <Badge tone="neutral">—</Badge>,
    },
  ];

  return (
    <div className="page">
      <div className="page-head u-row u-between u-wrap" style={{ alignItems: 'flex-end' }}>
        <div className="u-col" style={{ gap: 'var(--space-xs)' }}>
          <h1 className="u-page-title">Клиенти</h1>
          <p className="u-muted">
            {loading ? 'Се вчитува…' : `${clients.length} клиенти`}
          </p>
        </div>
        <div className="u-row" style={{ position: 'relative', minWidth: 260 }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--color-text-subtle)',
              pointerEvents: 'none',
            }}
          />
          <Input
            placeholder="Пребарај по име или е-пошта…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ paddingLeft: 36 }}
          />
        </div>
      </div>

      {error ? (
        <Card>
          <EmptyState title="Грешка" description={error} icon={<Users size={40} />} />
        </Card>
      ) : loading ? (
        <Card>
          <Spinner center label="Се вчитуваат клиентите" />
        </Card>
      ) : (
        <Card flush>
          <Table
            columns={columns}
            rows={rows}
            rowKey={(c) => c.id}
            onRowClick={(c) => navigate(`/clients/${c.id}`)}
            empty={
              <EmptyState
                title={clients.length === 0 ? 'Нема клиенти' : 'Нема резултати'}
                description={
                  clients.length === 0
                    ? 'Кога ќе имаш клиенти тие ќе се појават овде.'
                    : 'Обиди се со друг збор за пребарување.'
                }
                icon={<Users size={40} />}
              />
            }
          />
        </Card>
      )}
    </div>
  );
};

export default ClientsPage;
