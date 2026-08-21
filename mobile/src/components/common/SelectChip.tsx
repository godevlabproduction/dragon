/**
 * SelectChip · the one selectable pill (U10) used by every picker/filter,
 * replacing per-modal reimplementations with drifting tint alphas.
 */

import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle } from 'react-native';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { hapticSelect } from '../../utils/haptics';

interface SelectChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  style?: ViewStyle;
}

export const SelectChip: React.FC<SelectChipProps> = ({ label, selected, onPress, style }) => {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      onPress={() => {
        hapticSelect();
        onPress();
      }}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? colors.primaryTint : 'transparent',
          borderColor: selected ? colors.primaryTintBorder : colors.border,
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.label,
          { color: selected ? colors.primaryBright : colors.textMuted },
          selected && { fontFamily: FONTS.bodyMedium },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
  },
});

export default SelectChip;
