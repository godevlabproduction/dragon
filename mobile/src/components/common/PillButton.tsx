/**
 * PillButton Component
 *
 * Rounded chip/badge component for filters and selections
 */

import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface PillButtonProps {
  label: string;
  active?: boolean;
  variant?: 'filled' | 'outlined' | 'soft';
  onPress?: () => void;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

const PillButton: React.FC<PillButtonProps> = ({
  label,
  active = false,
  variant = 'outlined',
  onPress,
  style,
  textStyle,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const getButtonStyle = (): ViewStyle => {
    if (active) {
      return {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
      };
    }

    switch (variant) {
      case 'filled':
        return {
          backgroundColor: colors.accent,
          borderColor: 'transparent',
        };
      case 'soft':
        return {
          backgroundColor: colors.primary + '10',
          borderColor: 'transparent',
        };
      case 'outlined':
      default:
        return {
          backgroundColor: colors.surfaceOpaque,
          borderColor: colors.primary,
        };
    }
  };

  const getTextStyle = (): TextStyle => {
    if (active) {
      return { color: colors.onPrimary };
    }

    switch (variant) {
      case 'filled':
        return { color: colors.text };
      case 'soft':
      case 'outlined':
      default:
        return { color: colors.primary };
    }
  };

  return (
    <TouchableOpacity
      style={[styles.button, getButtonStyle(), style]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={[styles.text, getTextStyle(), textStyle]}>{label}</Text>
    </TouchableOpacity>
  );
};

const makeStyles = (_c: AppColors) => StyleSheet.create({
  button: {
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.xxl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  text: {
    fontSize: FONTS.sizes.sm,
    fontWeight: FONTS.weights.medium as any,
  },
});

export default PillButton;
