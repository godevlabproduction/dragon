/**
 * analytics.ts — dashboard trend data across all of the coach's clients.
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
