/**
 * HydrationCard ('hydration') · today's water intake vs the daily goal, with
 * inline quick-add (+250мл) and undo controls. Mirrors the HomeScreen
 * hydration UI.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Droplet } from 'lucide-react-native';
import { useToast } from '../../common';
import { useHydration } from '../../../hooks/useHydration';
import { useFocusRefetch } from '../../../hooks/useFocusRefetch';
import { FONTS, BORDER_RADIUS, SPACING, HYDRATION_GOAL_ML } from '../../../utils/constants';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

export const HydrationCard: React.FC = () => {
  const { totalMl, loading, addWater, undoLast, refetch } = useHydration();
  const toast = useToast();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  // Water logged elsewhere (Nutrition tab) must show up when Home refocuses.
  useFocusRefetch(refetch, 5_000);

  const change = async (action: typeof undoLast) => {
    const result = await action();
    if (!result.success && !result.ignored) {
      toast.error(result.error ?? 'Не успеа да се зачува.');
    }
  };

  const current = (totalMl / 1000).toFixed(1).replace('.', ',');
  const goal = (HYDRATION_GOAL_ML / 1000).toFixed(1).replace('.', ',');
  const liters = `${current} / ${goal}л`;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Droplet size={22} color={colors.primary} />
      </View>
      <Text
        style={styles.value}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.65}
      >
        {loading && totalMl === 0 ? '--' : liters}
      </Text>
      <Text style={styles.caption}>Хидратација</Text>

      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={styles.addButton}
          activeOpacity={0.85}
          onPress={() => change(() => addWater(250))}
        >
          <Text style={styles.addText}>+250мл</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.undoButton}
          activeOpacity={0.85}
          onPress={() => change(undoLast)}
        >
          <Text style={styles.undoText}>Врати</Text>
        </TouchableOpacity>
      </View>
    </View>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  value: {
    fontSize: 22,
    fontFamily: FONTS.headingBold,
    color: c.text,
    letterSpacing: -0.5,
    marginTop: SPACING.sm,
  },
  caption: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: SPACING.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    marginTop: SPACING.md,
  },
  addButton: {
    backgroundColor: c.primary,
    borderRadius: BORDER_RADIUS.full,
    paddingVertical: 10,
    paddingHorizontal: 20,
    marginRight: SPACING.sm,
  },
  addText: {
    fontFamily: FONTS.bodyBold,
    color: c.onPrimary,
  },
  undoButton: {
    borderRadius: BORDER_RADIUS.full,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: c.border,
  },
  undoText: {
    fontFamily: FONTS.bodyBold,
    color: c.textMuted,
  },
});
