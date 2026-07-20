import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface MetricCardProps {
  icon: LucideIcon;
  title: string;
  value: string;
  unit?: string;
  variant?: 'primary' | 'dark';
  style?: ViewStyle;
}

export const MetricCard: React.FC<MetricCardProps> = ({ icon: Icon, title, value, unit, variant = 'primary', style }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.card, variant === 'primary' ? styles.primary : styles.dark, style]}>
      <Icon size={22} color={colors.primary} />
      <Text style={styles.label}>{title}</Text>
      <Text style={styles.value}>{value}</Text>
      {unit && <Text style={styles.label}>{unit}</Text>}
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: c.border,
  },
  primary: {
    backgroundColor: c.surface,
  },
  dark: {
    backgroundColor: c.surfaceHigh,
  },
  label: {
    color: c.textMuted,
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
  },
  value: {
    color: c.primary,
    fontFamily: FONTS.heading,
    fontSize: 32,
    marginTop: 6,
  },
});
