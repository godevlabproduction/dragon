/**
 * analytics.ts · dashboard trend data across all of the coach's clients.
 *
 * useWorkoutTrend(days) buckets workout_logs by local calendar day over the
 * trailing window and also derives a per-weekday distribution. Trainer RLS
 * already scopes workout_logs to the coach's clients.
 */

import { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';

/** Local YYYY-MM-DD (not UTC) for a Date. */
export const toLocalYMD = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/** Short Macedonian label (e.g. "16.7") for a YYYY-MM-DD key. */
export const shortDayLabel = (ymd: string): string => {
  const [, m, d] = ymd.split('-');
  return `${Number(d)}.${Number(m)}`;
};

export interface DayPoint {
  date: string; // YYYY-MM-DD (local)
  label: string; // e.g. "16.7"
  count: number;
}

export interface WeekdayPoint {
  weekday: string; // Пон … Нед
  count: number;
}

export interface WorkoutTrend {
  perDay: DayPoint[];
  perWeekday: WeekdayPoint[];
  total: number;
}

const WEEKDAY_LABELS = ['Пон', 'Вто', 'Сре', 'Чет', 'Пет', 'Саб', 'Нед'];

/** Map JS getDay() (0=Sun) to a Monday-first index. */
const mondayIndex = (jsDay: number): number => (jsDay + 6) % 7;

/* ------------------------------------------------------------------ *
 * useClientAnalytics · per-client analytics for ClientDetailPage
 * ------------------------------------------------------------------ */

export interface WeekPoint {
  /** Macedonian short label for the week's Monday, e.g. "12.1". */
  label: string;
  count: number;
}

export interface ClientAnalytics {
  /** Completed workouts in the last 30 days. */
  workouts30: number;
  /** Average workouts per week over the last 8 weeks (1 decimal). */
  avgPerWeek: number;
  /** Completed workouts bucketed per week, oldest first (8 weeks). */
  weeklyCounts: WeekPoint[];
  /** Latest logged body weight (kg), null if none. */
  latestWeight: number | null;
  /** Signed change vs the closest entry ≥30 days old, null if unknown. */
  weightDelta30: number | null;
  /** progress_entries from the last 90 days, oldest first. */
  weightEntries: { date: string; weight_kg: number }[];
  /** % of the last 14 days with at least one nutrition entry (0–100). */
  nutritionPct: number;
}

const WEEKS_WINDOW = 8;

/** Local Monday 00:00 of the week containing `d`. */
const mondayOf = (d: Date): Date => {
  const m = new Date(d);
  m.setHours(0, 0, 0, 0);
  m.setDate(m.getDate() - mondayIndex(m.getDay()));
  return m;
};

export const useClientAnalytics = (clientId: string) => {
  const [analytics, setAnalytics] = useState<ClientAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!clientId) return;
    let active = true;

    const load = async () => {
      setLoading(true);

      const now = new Date();
      const start8w = mondayOf(now);
      start8w.setDate(start8w.getDate() - 7 * (WEEKS_WINDOW - 1));

      const start30 = new Date(now);
      start30.setHours(0, 0, 0, 0);
      start30.setDate(start30.getDate() - 29);

      const start90 = new Date(now);
      start90.setHours(0, 0, 0, 0);
      start90.setDate(start90.getDate() - 89);

      const start14 = new Date(now);
      start14.setHours(0, 0, 0, 0);
      start14.setDate(start14.getDate() - 13);

      const [logsRes, weightRes, nutritionRes] = await Promise.all([
        supabase
          .from('workout_logs')
          .select('started_at, completed_at')
          .eq('user_id', clientId)
          .not('completed_at', 'is', null)
          .gte('completed_at', start8w.toISOString())
          .limit(1000),
        supabase
          .from('progress_entries')
          .select('date, weight_kg')
          .eq('user_id', clientId)
          .gte('date', toLocalYMD(start90))
          .order('date', { ascending: true })
          .limit(200),
        supabase
          .from('nutrition_entries')
          .select('eaten_at')
          .eq('user_id', clientId)
          .gte('eaten_at', toLocalYMD(start14))
          .limit(1000),
      ]);

      if (!active) return;
      if (logsRes.error) console.error('Грешка при вчитување на тренинзите:', logsRes.error.message);
      if (weightRes.error) console.error('Грешка при вчитување на тежината:', weightRes.error.message);
      if (nutritionRes.error) console.error('Грешка при вчитување на исхраната:', nutritionRes.error.message);

      // Weekly buckets, keyed by the Monday of each week.
      const weekIndex = new Map<string, number>();
      const weeklyCounts: WeekPoint[] = [];
      for (let i = 0; i < WEEKS_WINDOW; i++) {
        const weekStart = new Date(start8w);
        weekStart.setDate(start8w.getDate() + i * 7);
        weekIndex.set(toLocalYMD(weekStart), i);
        weeklyCounts.push({ label: shortDayLabel(toLocalYMD(weekStart)), count: 0 });
      }

      let total8w = 0;
      let workouts30 = 0;
      (logsRes.data ?? []).forEach((row: { started_at: string | null; completed_at: string | null }) => {
        const iso = row.completed_at || row.started_at;
        if (!iso) return;
        const d = new Date(iso);
        const idx = weekIndex.get(toLocalYMD(mondayOf(d)));
        if (idx === undefined) return;
        weeklyCounts[idx].count += 1;
        total8w += 1;
        if (d.getTime() >= start30.getTime()) workouts30 += 1;
      });

      // Weight trend: latest entry vs the most recent entry ≥30 days old.
      const weightEntries = ((weightRes.data ?? []) as { date: string; weight_kg: number }[]).filter(
        (e) => typeof e.weight_kg === 'number'
      );
      const latest = weightEntries.length ? weightEntries[weightEntries.length - 1] : null;
      const cutoff30 = toLocalYMD(start30);
      let baseline: { date: string; weight_kg: number } | null = null;
      for (const entry of weightEntries) {
        if (entry.date <= cutoff30) baseline = entry;
        else break;
      }
      const weightDelta30 = latest && baseline ? latest.weight_kg - baseline.weight_kg : null;

      // Nutrition activity: distinct days with ≥1 entry over the last 14 days.
      const startKey = toLocalYMD(start14);
      const daysWithEntries = new Set<string>();
      (nutritionRes.data ?? []).forEach((row: { eaten_at: string | null }) => {
        if (!row.eaten_at) return;
        const key = String(row.eaten_at).slice(0, 10);
        if (key >= startKey) daysWithEntries.add(key);
      });

      setAnalytics({
        workouts30,
        avgPerWeek: Math.round((total8w / WEEKS_WINDOW) * 10) / 10,
        weeklyCounts,
        latestWeight: latest ? latest.weight_kg : null,
        weightDelta30,
        weightEntries,
        nutritionPct: Math.round((daysWithEntries.size / 14) * 100),
      });
      setLoading(false);
    };

    void load();
    return () => {
      active = false;
    };
  }, [clientId]);

  return { analytics, loading };
};

export const useWorkoutTrend = (days = 14) => {
  const [trend, setTrend] = useState<WorkoutTrend | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      // Window start at local midnight, `days` back (inclusive of today).
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - (days - 1));

      const { data, error } = await supabase
        .from('workout_logs')
        .select('id, started_at, completed_at, created_at')
        .gte('created_at', start.toISOString())
        .limit(2000);

      if (!active) return;
      if (error) console.error('Грешка при вчитување на тренинзите:', error.message);

      // Seed every day in the window so the chart has no gaps.
      const dayMap = new Map<string, number>();
      const order: string[] = [];
      for (let i = 0; i < days; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const key = toLocalYMD(d);
        dayMap.set(key, 0);
        order.push(key);
      }

      const weekday = new Array(7).fill(0) as number[];
      let total = 0;
      (data ?? []).forEach((row: any) => {
        const iso = row.completed_at || row.started_at || row.created_at;
        if (!iso) return;
        const d = new Date(iso);
        const key = toLocalYMD(d);
        if (dayMap.has(key)) {
          dayMap.set(key, (dayMap.get(key) || 0) + 1);
          weekday[mondayIndex(d.getDay())] += 1;
          total += 1;
        }
      });

      setTrend({
        perDay: order.map((key) => ({ date: key, label: shortDayLabel(key), count: dayMap.get(key) || 0 })),
        perWeekday: WEEKDAY_LABELS.map((w, i) => ({ weekday: w, count: weekday[i] })),
        total,
      });
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [days]);

  return { trend, loading };
};
