/**
 * MeasurementsCard ('measurements') · the latest few body measurements (cm)
 * with a delta versus the previous entry. Taps through to Progress.
 * Empty state when no measurements exist.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ruler } from 'lucide-react-native';
import { useMeasurements, MEASUREMENT_FIELDS } from '../../../hooks/useMeasurements';
import { useFocusRefetch } from '../../../hooks/useFocusRefetch';
import { FONTS, BORDER_RADIUS, SPACING } from '../../../utils/constants';
import { formatNumberMK } from '../../../utils/formatters';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

export const MeasurementsCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const { entries, latest, refetch } = useMeasurements();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  // Measurements logged on Progress must show up when Home refocuses.
  useFocusRefetch(refetch, 5_000);

  const previous = entries.length >= 2 ? entries[entries.length - 2] : null;

  const rows = latest
    ? MEASUREMENT_FIELDS.filter(f => latest[f.key] != null)
        .slice(0, 3)
        .map(f => {
          const current = latest[f.key] as number;
          const prev = previous?.[f.key];
          const delta = prev != null ? current - prev : null;
          return { key: f.key, label: f.label, current, delta };
        })
    : [];

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => navigation.navigate('Progress')}
    >
      <View style={styles.header}>
        <Ruler size={20} color={colors.primary} />
        <Text style={styles.title}>Мерења</Text>
      </View>

      {rows.length === 0 ? (
        <Text style={styles.empty}>Нема мерења</Text>
      ) : (
        <View style={styles.list}>
          {rows.map(row => {
            const showDelta = row.delta != null && Math.abs(row.delta) >= 0.05;
            return (
              <View key={row.key} style={styles.row}>
                <Text style={styles.label} numberOfLines={1}>
                  {row.label}
                </Text>
                <View style={styles.valueGroup}>
                  <Text style={styles.value} numberOfLines={1}>
                    {formatNumberMK(row.current, 1)} см
                  </Text>
                  {showDelta ? (
                    <Text
                      style={[
                        styles.delta,
                        { color: row.delta! > 0 ? colors.warning : colors.success },
                      ]}
                    >
                      {row.delta! > 0 ? '+' : '−'}
                      {formatNumberMK(Math.abs(row.delta!), 1)}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  title: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  empty: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: SPACING.sm,
  },
  list: {
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  label: {
    flex: 1,
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.textSecondary,
  },
  valueGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  value: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.text,
  },
  delta: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    minWidth: 40,
    textAlign: 'right',
  },
});
