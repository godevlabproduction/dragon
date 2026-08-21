/**
 * DatePill Component
 *
 * Date selector pill for calendar navigation
 */

import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle } from 'react-native';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { formatWeekdayShortMK } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface DatePillProps {
  date: Date;
  active?: boolean;
  onPress?: () => void;
  style?: ViewStyle;
}

const DatePill: React.FC<DatePillProps> = ({
  date,
  active = false,
  onPress,
  style,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const dayName = formatWeekdayShortMK(date);
  const dateNumber = date.getDate();

  return (
    <TouchableOpacity
      style={[
        styles.pill,
        active ? styles.pillActive : styles.pillInactive,
        style,
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={[styles.dayName, active && styles.textActive]}>
        {dayName}
      </Text>
      <Text style={[styles.dateNumber, active && styles.textActive]}>
        {dateNumber}
      </Text>
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  pill: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
    minWidth: 60,
  },
  pillActive: {
    backgroundColor: c.primary,
  },
  pillInactive: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  dayName: {
    fontSize: FONTS.sizes.xs,
    fontWeight: FONTS.weights.medium as any,
    color: c.textSecondary,
    marginBottom: SPACING.xs / 2,
  },
  dateNumber: {
    fontSize: FONTS.sizes.lg,
    fontWeight: FONTS.weights.bold as any,
    color: c.text,
  },
  textActive: {
    color: c.onPrimary,
  },
});

export default DatePill;
