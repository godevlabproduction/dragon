/**
 * MacrosCard ('macros') · today's protein / carbs / fat vs their daily goals,
 * as three compact bars (П/Ј/М). Taps through to the Nutrition diary.
 */

import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { PieChart } from 'lucide-react-native';
import { useNutrition } from '../../../hooks/useNutrition';
import { useFocusRefetch } from '../../../hooks/useFocusRefetch';
import { onNutritionChanged } from '../../../services/nutritionEvents';
import { useAuthContext } from '../../../contexts/AuthContext';
import { FONTS, BORDER_RADIUS, SPACING } from '../../../utils/constants';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

export const MacrosCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const { profile } = useAuthContext();
  const { totals, refetch } = useNutrition();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  // Meals logged on the Nutrition tab must show up as soon as Home refocuses.
  useFocusRefetch(refetch, 5_000);
  // ...and so must a meal checked off on the plan card right next to this one.
  useEffect(() => onNutritionChanged(refetch), [refetch]);

  const rows = [
    { key: 'protein', short: 'П', current: totals.protein, goal: profile?.daily_protein_goal ?? null },
    { key: 'carbs', short: 'Ј', current: totals.carbs, goal: profile?.daily_carbs_goal ?? null },
    { key: 'fat', short: 'М', current: totals.fat, goal: profile?.daily_fat_goal ?? null },
  ];

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => navigation.navigate('Nutrition')}
    >
      <View style={styles.headerRow}>
        <PieChart size={20} color={colors.primary} />
        <Text style={styles.title}>Макроси</Text>
      </View>

      <View style={styles.bars}>
        {rows.map(row => {
          const pct = row.goal ? Math.min(100, (row.current / row.goal) * 100) : 0;
          const over = row.goal != null && row.current > row.goal;
          return (
            <View key={row.key} style={styles.barRow}>
              <Text style={styles.barShort}>{row.short}</Text>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${pct}%`, backgroundColor: over ? colors.error : colors.primary },
                  ]}
                />
              </View>
              <Text style={styles.barValue} numberOfLines={1}>
                {Math.round(row.current)}
                {row.goal != null ? ` / ${Math.round(row.goal)}` : ''} г
              </Text>
            </View>
          );
        })}
      </View>
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.xxl,
    borderWidth: 1,
    borderColor: c.border,
    padding: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  title: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  bars: {
    gap: SPACING.sm,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  barShort: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    width: 14,
  },
  barTrack: {
    flex: 1,
    height: 6,
    borderRadius: BORDER_RADIUS.sm,
    backgroundColor: c.surfaceHigh,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: BORDER_RADIUS.sm,
  },
  barValue: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textSecondary,
    minWidth: 78,
    textAlign: 'right',
  },
});
