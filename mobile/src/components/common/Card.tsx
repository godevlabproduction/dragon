/**
 * Card Component
 *
 * Container component with padding and variant support
 */

import React from 'react';
import { View, StyleSheet, ViewStyle, StyleProp, TouchableOpacity } from 'react-native';
import { SPACING } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  noPadding?: boolean;
  variant?: 'default' | 'surface' | 'accent';
  accentColor?: string;
}

const Card: React.FC<CardProps> = ({
  children,
  onPress,
  style,
  noPadding = false,
  variant = 'default',
  accentColor,
}) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const getVariantStyle = (): ViewStyle => {
    switch (variant) {
      case 'surface':
        return { backgroundColor: colors.surface };
      case 'accent':
        return { backgroundColor: colors.accent };
      default:
        return {};
    }
  };

  const cardStyle: StyleProp<ViewStyle> = [
    styles.card,
    getVariantStyle(),
    noPadding ? styles.noPadding : undefined,
    accentColor ? { borderLeftWidth: 4, borderLeftColor: accentColor } : undefined,
    style,
  ];

  if (onPress) {
    return (
      <TouchableOpacity style={cardStyle} onPress={onPress} activeOpacity={0.7}>
        {children}
      </TouchableOpacity>
    );
  }

  return <View style={cardStyle}>{children}</View>;
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.border,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  noPadding: {
    padding: 0,
  },
});

export default Card;
