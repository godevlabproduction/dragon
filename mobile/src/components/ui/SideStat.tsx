import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface SideStatProps {
  value: string;
  label: string;
}

export const SideStat: React.FC<SideStatProps> = ({ value, label }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.container}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    width: 56,
    height: 64,
    backgroundColor: c.surfaceHighest,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    color: c.text,
    fontWeight: FONTS.weights.semibold as never,
  },
  label: {
    color: c.textMuted,
    fontSize: FONTS.sizes.xs,
  },
});
