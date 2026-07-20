/**
 * MetricCard Component
 *
 * Grid-compatible card for displaying metrics with icon, value, and label
 */

import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface MetricCardProps {
  icon: React.ReactNode;
  value: string | number;
  label: string;
  trend?: 'up' | 'down';
  color?: string;
  style?: ViewStyle;
}

const MetricCard: React.FC<MetricCardProps> = ({
  icon,
  value,
  label,
  trend,
  color,
  style,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const borderColor = color ?? colors.primary;
  return (
    <View style={[styles.card, style]}>
      <View style={[styles.iconContainer, { backgroundColor: colors.surfaceHigh, borderColor, borderWidth: 1 }]}>
        {icon}
      </View>
      <View style={styles.content}>
        <Text style={styles.value}>{value}</Text>
        <Text style={styles.label}>{label}</Text>
        {trend && (
          <Text style={[styles.trend, trend === 'up' ? styles.trendUp : styles.trendDown]}>
            {trend === 'up' ? '↑' : '↓'}
          </Text>
        )}
      </View>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surface,
    borderRadius: 16,
    padding: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 100,
    minWidth: 140,
    borderWidth: 1,
    borderColor: c.border,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  content: {
    alignItems: 'center',
  },
  value: {
    fontSize: FONTS.sizes.xxl,
    fontFamily: FONTS.heading,
    color: c.primary,
    marginBottom: SPACING.xs,
  },
  label: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
    textAlign: 'center',
  },
  trend: {
    fontSize: FONTS.sizes.lg,
    marginTop: SPACING.xs,
  },
  trendUp: {
    color: c.success,
  },
  trendDown: {
    color: c.error,
  },
});

export default MetricCard;
