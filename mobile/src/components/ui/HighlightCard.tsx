import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { FONTS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

interface HighlightCardProps {
  icon: LucideIcon;
  title: string;
  value: string;
  label: string;
  hint?: string;
}

export const HighlightCard: React.FC<HighlightCardProps> = ({ icon: Icon, title, value, label, hint }) => {
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.iconCircle}>
            <Icon size={18} color={colors.text} />
          </View>
          <Text style={styles.title}>{title}</Text>
        </View>
        <View style={styles.smallCircle}>
          <Icon size={16} color={colors.text} />
        </View>
      </View>
      <View style={styles.valueWrapper}>
        <Text style={styles.value}>{value}</Text>
        <Text style={styles.label}>{label}</Text>
        {hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surfaceHigh,
    borderRadius: 32,
    padding: 20,
    height: 240,
    marginTop: 10,
    borderWidth: 1,
    borderColor: c.border,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  title: {
    color: c.text,
    fontSize: FONTS.sizes.md,
    fontWeight: FONTS.weights.medium as never,
  },
  smallCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: c.surfaceHighest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontSize: 48,
    color: c.text,
    fontWeight: FONTS.weights.bold as never,
  },
  label: {
    color: c.textSecondary,
    marginTop: 4,
  },
  hint: {
    color: c.textMuted,
    marginTop: 10,
  },
});
