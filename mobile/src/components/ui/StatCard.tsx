import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ArrowUpRight } from 'lucide-react-native';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface StatCardProps {
  icon: React.ReactNode;
  title: string;
  value: string;
  extra?: string;
}

export const StatCard: React.FC<StatCardProps> = ({ icon, title, value, extra }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.card}>
      {icon}
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.value}>{value}</Text>
      {extra && <Text style={styles.extra}>{extra}</Text>}
      <View style={styles.iconRow}>
        <ArrowUpRight size={16} color={colors.textMuted} />
      </View>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: c.surface,
    padding: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: c.border,
  },
  title: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 8,
  },
  value: {
    fontSize: 22,
    fontFamily: FONTS.heading,
    color: c.primary,
  },
  extra: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 4,
  },
  iconRow: {
    alignItems: 'flex-end',
    marginTop: 10,
  },
});
