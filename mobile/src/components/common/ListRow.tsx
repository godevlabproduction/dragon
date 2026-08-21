/**
 * ListRow + RowDivider · one list-row anatomy (U37): consistent vertical
 * padding and a single divider inset rule.
 */

import React from 'react';
import { View, StyleSheet, ViewStyle, TouchableOpacity } from 'react-native';
import { SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';

interface ListRowProps {
  children: React.ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

export const ListRow: React.FC<ListRowProps> = ({ children, onPress, style, accessibilityLabel }) => {
  const content = <View style={[styles.row, style]}>{children}</View>;
  if (!onPress) return content;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {content}
    </TouchableOpacity>
  );
};

export const RowDivider: React.FC<{ inset?: number }> = ({ inset = SPACING.md }) => {
  const { colors } = useTheme();
  return <View style={[styles.divider, { marginLeft: inset, backgroundColor: colors.border }]} />;
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
});

export default ListRow;
