/**
 * DashboardCharts — activity trends across all of the coach's clients.
 *
 * Standalone component (not wired into DashboardPage to avoid edit conflicts).
 * Route owners can drop <DashboardCharts /> into the dashboard when ready.
 * Renders a 14-day area of workouts logged/day and a per-weekday bar.
 */

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  type TooltipProps,
} from 'recharts';
import { Card, StatTile, Spinner } from '../components/ui';
import { Activity, CalendarDays } from 'lucide-react';
import { useWorkoutTrend } from '../lib/analytics';

const PRIMARY = '#0284c7';
const GRID = '#e3e8ef';
const AXIS = '#94a3b8';

const ChartTooltip = ({ active, payload, label }: TooltipProps<number, string>) => {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-md)',
        boxShadow: 'var(--shadow-md)',
        padding: '6px 10px',
        fontSize: 'var(--fs-sm)',
      }}
    >
      <strong>{label}</strong>: {payload[0].value} тренинзи
    </div>
  );
};

export const DashboardCharts = () => {
  const { trend, loading } = useWorkoutTrend(14);

  const avgPerDay = trend ? Math.round((trend.total / Math.max(trend.perDay.length, 1)) * 10) / 10 : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xl)' }}>
      <div className="stat-grid">
        <StatTile
          label="Тренинзи (14 дена)"
          value={trend?.total ?? 0}
          hint="Кај сите клиенти"
          loading={loading}
          icon={<Activity size={20} />}
        />
        <StatTile
          label="Просек дневно"
          value={avgPerDay}
          hint="Тренинзи / ден"
          loading={loading}
          icon={<CalendarDays size={20} />}
        />
      </div>

      <Card title="Тренинзи по ден (последни 14 дена)">
        {loading ? (
          <div style={{ padding: 'var(--space-xl)' }}>
            <Spinner center label="Вчитување" />
          </div>
        ) : (
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <AreaChart data={trend?.perDay ?? []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="wl-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={PRIMARY} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={PRIMARY} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="label" stroke={AXIS} tickLine={false} axisLine={false} fontSize={12} />
                <YAxis stroke={AXIS} tickLine={false} axisLine={false} fontSize={12} allowDecimals={false} width={32} />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke={PRIMARY}
                  strokeWidth={2}
                  fill="url(#wl-fill)"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card title="Распределба по ден во неделата">
        {loading ? (
          <div style={{ padding: 'var(--space-xl)' }}>
            <Spinner center label="Вчитување" />
          </div>
        ) : (
          <div style={{ width: '100%', height: 220 }}>
            <ResponsiveContainer>
              <BarChart data={trend?.perWeekday ?? []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="weekday" stroke={AXIS} tickLine={false} axisLine={false} fontSize={12} />
                <YAxis stroke={AXIS} tickLine={false} axisLine={false} fontSize={12} allowDecimals={false} width={32} />
                <Tooltip
                  cursor={{ fill: 'var(--color-primary-softer)' }}
                  contentStyle={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-md)',
                    fontSize: 'var(--fs-sm)',
                  }}
                />
                <Bar dataKey="count" fill={PRIMARY} radius={[6, 6, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
};

export default DashboardCharts;
