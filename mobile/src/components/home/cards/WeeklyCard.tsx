/**
 * WeeklyCard ('weekly') · the 7-bar "Неделен напредок" block, ported from
 * HomeScreen. Queries workout_logs for the current Mon–Sun week and fills a
 * bar per completed day. Taps through to Progress.
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuthContext } from '../../../contexts/AuthContext';
import { useFocusRefetch } from '../../../hooks/useFocusRefetch';
import { supabase } from '../../../services/supabase';
import { FONTS, BORDER_RADIUS, SPACING } from '../../../utils/constants';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

const DAY_LABELS = ['П', 'В', 'С', 'Ч', 'П', 'С', 'Н'];

export const WeeklyCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const { profile } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [weekCompleted, setWeekCompleted] = useState<boolean[]>(new Array(7).fill(false));

  const fetchWeekCompletion = useCallback(async () => {
    if (!profile?.id) return;
    try {
      const now = new Date();
      const dayIdx = now.getDay() === 0 ? 6 : now.getDay() - 1; // 0 = Monday
      const monday = new Date(now);
      monday.setHours(0, 0, 0, 0);
      monday.setDate(now.getDate() - dayIdx);
      const nextMonday = new Date(monday);
      nextMonday.setDate(monday.getDate() + 7);

      const { data, error } = await supabase
        .from('workout_logs')
        .select('completed_at, started_at')
        .eq('user_id', profile.id)
        .not('completed_at', 'is', null)
        .gte('started_at', monday.toISOString())
        .lt('started_at', nextMonday.toISOString());

      if (error) throw error;

      const completed = new Array(7).fill(false);
      (data || []).forEach(log => {
        const d = new Date(log.started_at);
        const idx = d.getDay() === 0 ? 6 : d.getDay() - 1;
        completed[idx] = true;
      });
      setWeekCompleted(completed);
    } catch (err) {
      console.error('❌ Error fetching week completion:', err);
    }
  }, [profile?.id]);

  // Focus-triggered refetch with a stale guard (same pattern as the other
  // home cards) so a finished workout fills its bar on return to Home.
  useFocusRefetch(fetchWeekCompletion, 5_000);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Неделен напредок</Text>
        <TouchableOpacity onPress={() => navigation.navigate('Progress')}>
          <Text style={styles.link}>ВИДИ СЀ</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.barsRow}>
        {DAY_LABELS.map((label, index) => {
          const filled = weekCompleted[index];
          return (
            <View key={index} style={styles.barColumn}>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: filled ? '100%' : '15%',
                      backgroundColor: filled ? colors.primary : colors.surfaceHigh,
                    },
                  ]}
                />
              </View>
              <Text style={styles.barLabel}>{label}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.xxl,
    borderWidth: 1,
    borderColor: c.border,
    padding: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  title: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  link: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
    letterSpacing: 0.5,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 96,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: SPACING.xs,
  },
  barTrack: {
    width: '100%',
    height: 72,
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
    borderRadius: 4,
  },
  barLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 6,
  },
});
