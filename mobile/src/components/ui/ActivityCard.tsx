import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ArrowUpRight } from 'lucide-react-native';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface ActivityCardProps {
  title: string;
  start: string;
  end: string;
  duration: string;
  statusLabel?: string;
}

export const ActivityCard: React.FC<ActivityCardProps> = ({ title, start, end, duration, statusLabel = 'Старт' }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.card}>
      <View style={styles.arrow}>
        <ArrowUpRight size={16} color={colors.textMuted} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.row}>
        <View>
          <Text style={styles.bold}>{start}</Text>
          <Text style={styles.muted}>{statusLabel}</Text>
        </View>
        <Text style={styles.badge}>{duration}</Text>
        <View style={styles.alignEnd}>
          <Text style={styles.bold}>{end}</Text>
          <Text style={styles.muted}>Крај</Text>
        </View>
      </View>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surface,
    padding: 20,
    borderRadius: 24,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: c.border,
  },
  arrow: {
    position: 'absolute',
    top: 18,
    right: 18,
  },
  title: {
    fontSize: FONTS.sizes.lg,
    fontWeight: FONTS.weights.bold as never,
    color: c.text,
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bold: {
    fontWeight: FONTS.weights.semibold as never,
    color: c.text,
  },
  muted: {
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginTop: 2,
  },
  badge: {
    backgroundColor: c.surfaceHigh,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
  },
  alignEnd: {
    alignItems: 'flex-end',
  },
});
