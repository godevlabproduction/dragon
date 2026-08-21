/**
 * RecordsCard ('records') · the user's most recent personal records.
 * Taps through to Progress. Empty state when there are no PRs yet.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Trophy } from 'lucide-react-native';
import { usePrs } from '../../../hooks/useExerciseHistory';
import { useFocusRefetch } from '../../../hooks/useFocusRefetch';
import { FONTS, BORDER_RADIUS, SPACING } from '../../../utils/constants';
import { formatNumberMK } from '../../../utils/formatters';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

export const RecordsCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const { prs, refetch } = usePrs();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  // New PRs from a finished workout must show up when Home refocuses.
  useFocusRefetch(refetch, 5_000);

  const top = [...prs]
    .sort((a, b) => new Date(b.achieved_at).getTime() - new Date(a.achieved_at).getTime())
    .slice(0, 3);

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => navigation.navigate('Progress')}
    >
      <View style={styles.header}>
        <Trophy size={20} color={colors.primary} />
        <Text style={styles.title}>Рекорди</Text>
      </View>

      {top.length === 0 ? (
        <Text style={styles.empty}>Нема рекорди уште</Text>
      ) : (
        <View style={styles.list}>
          {top.map(pr => (
            <View key={pr.exercise_id} style={styles.row}>
              <Text style={styles.name} numberOfLines={1}>
                {pr.exercise_name}
              </Text>
              <Text style={styles.value} numberOfLines={1}>
                {formatNumberMK(pr.best_weight_kg)} кг × {formatNumberMK(pr.best_reps)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </TouchableOpacity>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.xxl,
    borderWidth: 1,
    borderColor: c.border,
    padding: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  title: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  empty: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: SPACING.sm,
  },
  list: {
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  name: {
    flex: 1,
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.textSecondary,
  },
  value: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.text,
  },
});
