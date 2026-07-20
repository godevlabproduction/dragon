import React from 'react';
import { TouchableOpacity, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface CircleIconButtonProps {
  icon: LucideIcon;
  size?: number;
  tint?: 'light' | 'dark';
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export const CircleIconButton: React.FC<CircleIconButtonProps> = ({ icon: Icon, size = 40, tint = 'light', onPress, style }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={[styles.base, tint === 'light' ? styles.light : styles.dark, { width: size, height: size, borderRadius: size / 2 }, style]}
      activeOpacity={0.85}
      onPress={onPress}
    >
      <Icon color={tint === 'light' ? colors.textSecondary : colors.text} size={18} />
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  light: {
    backgroundColor: c.surfaceHigh,
  },
  dark: {
    backgroundColor: c.surfaceHighest,
  },
});
