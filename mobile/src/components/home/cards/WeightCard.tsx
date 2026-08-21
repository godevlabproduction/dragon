/**
 * WeightCard ('weight') · latest body weight, the delta since the oldest
 * logged entry, and a mini weight trend chart. Taps through to Progress.
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Scale } from 'lucide-react-native';
import { TrendLineChart } from '../../ui';
import { useProgress } from '../../../hooks/useProgress';
import { useFocusRefetch } from '../../../hooks/useFocusRefetch';
import { FONTS, BORDER_RADIUS, SPACING } from '../../../utils/constants';
import { formatNumberMK } from '../../../utils/formatters';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

export const WeightCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const { entries, latestEntry, refetch } = useProgress();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  // Weight logged on Progress must show up when Home refocuses.
  useFocusRefetch(refetch, 5_000);

  // entries come back date DESC; the chart wants ascending points.
  const points = useMemo(
    () =>
      [...entries]
        .reverse()
        .map(e => ({ date: e.date, value: e.weight_kg })),
    [entries]
  );

  const oldest = entries.length ? entries[entries.length - 1] : null;
  const delta =
    latestEntry && oldest ? latestEntry.weight_kg - oldest.weight_kg : null;

  const deltaLabel =
    delta === null || Math.abs(delta) < 0.05
      ? null
      : `${delta > 0 ? '+' : '−'}${formatNumberMK(Math.abs(delta), 1)} кг`;

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => navigation.navigate('Progress')}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Scale size={20} color={colors.primary} />
          <Text style={styles.title}>Тежина</Text>
        </View>
        {deltaLabel ? (
          <Text style={[styles.delta, { color: delta! > 0 ? colors.warning : colors.success }]}>
            {deltaLabel}
          </Text>
        ) : null}
      </View>

      <Text
        style={styles.value}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.65}
      >
        {latestEntry
          ? `${formatNumberMK(latestEntry.weight_kg, 1)} кг`
          : 'Нема мерења'}
      </Text>

      {points.length >= 1 ? (
        <View style={styles.chart}>
          <TrendLineChart points={points} unit="кг" height={100} />
        </View>
      ) : null}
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
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  title: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  delta: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
  },
  value: {
    fontSize: FONTS.sizes.display,
    fontFamily: FONTS.headingBold,
    color: c.text,
    letterSpacing: -0.5,
    marginTop: SPACING.sm,
  },
  chart: {
    marginTop: SPACING.sm,
  },
});
