/**
 * Button Component
 *
 * Reusable button with primary/secondary/danger/gradient variants
 */

import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { FONTS, SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'outline' | 'gradient';
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  fullWidth = false,
  style,
  textStyle,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const isBordered = variant === 'secondary' || variant === 'outline';

  const getButtonStyle = (): ViewStyle => {
    const base: ViewStyle = {
      ...styles.button,
      ...(fullWidth ? styles.fullWidth : {}),
    };

    if (disabled || loading) {
      return { ...base, ...styles.disabled };
    }

    switch (variant) {
      case 'primary':
      case 'gradient':
        return { ...base, backgroundColor: colors.primary };
      case 'secondary':
      case 'outline':
        return {
          ...base,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderTopColor: colors.surfaceHighest,
        };
      case 'danger':
        return { ...base, backgroundColor: colors.error };
      default:
        return { ...base, backgroundColor: colors.primary };
    }
  };

  const getTextStyle = (): TextStyle => {
    if (disabled || loading) {
      return { ...styles.text, color: colors.textMuted };
    }
    if (isBordered) {
      return { ...styles.text, color: colors.text };
    }
    if (variant === 'primary' || variant === 'gradient') {
      return { ...styles.text, color: colors.onPrimary };
    }
    // danger
    return { ...styles.text, color: colors.white };
  };

  const indicatorColor = isBordered ? colors.text : colors.onPrimary;

  return (
    <TouchableOpacity
      style={[getButtonStyle(), style]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.7}
    >
      {loading ? (
        <ActivityIndicator color={indicatorColor} />
      ) : (
        <Text style={[getTextStyle(), textStyle]}>{title}</Text>
      )}
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  button: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xl,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  text: {
    fontSize: 16,
    fontFamily: FONTS.bodySemiBold,
    color: c.onPrimary,
  },
});

export default Button;
