/**
 * ActivityCard Component
 *
 * Large card for workouts/activities with color-coded left border
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ViewStyle } from 'react-native';
import { FONTS, SPACING, SHADOWS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface ActivityCardProps {
  title: string;
  startTime?: string;
  duration?: number;
  endTime?: string;
  type?: string;
  color?: string;
  onPress?: () => void;
  style?: ViewStyle;
}

const ActivityCard: React.FC<ActivityCardProps> = ({
  title,
  startTime,
  duration,
  endTime,
  type,
  color,
  onPress,
  style,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const borderLeftColor = color ?? colors.primary;

  const formatDuration = (minutes?: number): string => {
    if (!minutes) return '';
    if (minutes < 60) return `${minutes} мин`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}ч ${mins}мин` : `${hours}ч`;
  };

  return (
    <TouchableOpacity
      style={[styles.card, { borderLeftColor }, style]}
      onPress={onPress}
      activeOpacity={0.7}
      disabled={!onPress}
    >
      <View style={styles.content}>
        <Text style={styles.title}>{title}</Text>
        {type && <Text style={styles.type}>{type}</Text>}

        {(startTime || duration || endTime) && (
          <View style={styles.timeContainer}>
            {startTime && (
              <View style={styles.timeItem}>
                <Text style={styles.timeLabel}>Почеток</Text>
                <Text style={styles.timeValue}>{startTime}</Text>
              </View>
            )}
            {duration && (
              <View style={styles.timeItem}>
                <Text style={styles.timeLabel}>Траење</Text>
                <Text style={styles.timeValue}>{formatDuration(duration)}</Text>
              </View>
            )}
            {endTime && (
              <View style={styles.timeItem}>
                <Text style={styles.timeLabel}>Крај</Text>
                <Text style={styles.timeValue}>{endTime}</Text>
              </View>
            )}
          </View>
        )}
      </View>
      {onPress && <Text style={styles.arrow}>→</Text>}
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surfaceOpaque,
    borderRadius: 16,
    padding: SPACING.md,
    borderLeftWidth: 4,
    ...SHADOWS.card,
    marginBottom: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
  title: {
    fontSize: FONTS.sizes.lg,
    fontWeight: FONTS.weights.bold as any,
    color: c.text,
    marginBottom: SPACING.xs,
  },
  type: {
    fontSize: FONTS.sizes.sm,
    fontWeight: FONTS.weights.medium as any,
    color: c.textSecondary,
    marginBottom: SPACING.sm,
  },
  timeContainer: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  timeItem: {
    flex: 1,
  },
  timeLabel: {
    fontSize: FONTS.sizes.xs,
    color: c.textLight,
    marginBottom: SPACING.xs / 2,
  },
  timeValue: {
    fontSize: FONTS.sizes.sm,
    fontWeight: FONTS.weights.semibold as any,
    color: c.text,
  },
  arrow: {
    fontSize: FONTS.sizes.xl,
    color: c.textLight,
    marginLeft: SPACING.sm,
  },
});

export default ActivityCard;
