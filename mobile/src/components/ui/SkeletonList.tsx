/**
 * SkeletonList · shared initial-loading placeholders that mirror the two most
 * common list layouts (avatar rows and tall cards), so screens hold their
 * shape while data loads instead of showing a bare spinner (U21).
 */

import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { Skeleton } from '../common';
import { SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';

interface SkeletonRowsProps {
  /** How many rows to draw. */
  count?: number;
  style?: ViewStyle;
}

/** Avatar + two text lines per row · friends, inbox, clients, notifications. */
export const SkeletonRows: React.FC<SkeletonRowsProps> = ({ count = 6, style }) => {
  const { colors } = useTheme();
  return (
    <View style={style}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Skeleton circle width={46} />
          <View style={styles.rowText}>
            <Skeleton width="55%" height={14} />
            <Skeleton width="35%" height={11} style={styles.rowSubLine} />
          </View>
        </View>
      ))}
    </View>
  );
};

interface SkeletonCardsProps {
  count?: number;
  /** Card height in px. */
  height?: number;
  style?: ViewStyle;
}

/** Tall rounded cards · feed posts, history entries. */
export const SkeletonCards: React.FC<SkeletonCardsProps> = ({ count = 3, height = 170, style }) => (
  <View style={style}>
    {Array.from({ length: count }, (_, i) => (
      <Skeleton key={i} height={height} radius={BORDER_RADIUS.xl} style={styles.card} />
    ))}
  </View>
);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: BORDER_RADIUS.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    marginBottom: SPACING.sm,
  },
  rowText: {
    flex: 1,
    marginLeft: 12,
  },
  rowSubLine: {
    marginTop: 6,
  },
  card: {
    marginBottom: SPACING.sm,
  },
});
