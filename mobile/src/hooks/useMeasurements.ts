/**
 * useMeasurements Hook
 *
 * Body measurements (cm) trend tracking — mirrors useProgress's shape but
 * ascending by date so it feeds TrendLineChart directly. Writes are
 * premium-gated by RLS on `body_measurements` (error code 42501 for free
 * users); the `code` on the addMeasurement result lets callers show an
 * upgrade prompt instead of a raw Postgres error.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { BodyMeasurement } from '../types/database';
import { useAuthContext } from '../contexts/AuthContext';
import { localDateString } from '../utils/formatters';

export const MEASUREMENT_FIELDS = [
  { key: 'chest_cm', label: 'Гради' },
  { key: 'waist_cm', label: 'Половина' },
  { key: 'hips_cm', label: 'Колкови' },
  { key: 'left_arm_cm', label: 'Лева рака' },
  { key: 'right_arm_cm', label: 'Десна рака' },
  { key: 'left_leg_cm', label: 'Лева нога' },
  { key: 'right_leg_cm', label: 'Десна нога' },
] as const satisfies { key: keyof BodyMeasurement; label: string }[];
export type MeasurementKey = (typeof MEASUREMENT_FIELDS)[number]['key'];

export const useMeasurements = (userId?: string) => {
  const { user } = useAuthContext();
  const targetId = userId ?? user?.id;
  const [entries, setEntries] = useState<BodyMeasurement[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    if (!targetId) return;
    setLoading(true);
    const { data } = await supabase
      .from('body_measurements')
      .select('*')
      .eq('user_id', targetId)
      .order('date', { ascending: true });
    setEntries(data ?? []);
    setLoading(false);
  }, [targetId]);

  useEffect(() => { refetch(); }, [refetch]);

  const addMeasurement = async (values: Partial<Record<MeasurementKey, number>>) => {
    if (!user) return { success: false, error: 'Не сте најавени' };
    const { error } = await supabase.from('body_measurements').upsert(
      { user_id: user.id, date: localDateString(), ...values },
      { onConflict: 'user_id,date' }
    );
    if (!error) await refetch();
    return { success: !error, error: error?.message, code: error?.code };
  };

  const latest = entries.length ? entries[entries.length - 1] : null;
  return { entries, latest, addMeasurement, loading, refetch };
};
