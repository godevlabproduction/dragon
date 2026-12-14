/**
 * CaloriesCard ('calories') · today's calorie total vs the daily goal.
 * Taps through to the Nutrition diary.
 */

import React, { useEffect } from 'react';
import { Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Flame } from 'lucide-react-native';
import { useNutrition } from '../../../hooks/useNutrition';
import { useFocusRefetch } from '../../../hooks/useFocusRefetch';
import { useInitialLoading } from '../../../hooks/useInitialLoading';
import { onNutritionChanged } from '../../../services/nutritionEvents';
import { useAuthContext } from '../../../contexts/AuthContext';
import { FONTS, BORDER_RADIUS, SPACING } from '../../../utils/constants';
import { formatNumberMK } from '../../../utils/formatters';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

export const CaloriesCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const { profile } = useAuthContext();
  const { totalCalories, loading, refetch } = useNutrition();
  const initialLoading = useInitialLoading(loading);
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  // Meals logged on the Nutrition tab must show up as soon as Home refocuses.
  useFocusRefetch(refetch, 5_000);
  // ...and so must a meal checked off on the plan card right next to this one.
  useEffect(() => onNutritionChanged(refetch), [refetch]);

  const goal = profile?.daily_calorie_goal;
  const value = goal
    ? `${formatNumberMK(Math.round(totalCalories))} / ${formatNumberMK(Math.round(goal))}`
    : formatNumberMK(Math.round(totalCalories));

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => navigation.navigate('Nutrition')}
    >
      <Flame size={22} color={colors.primary} />
      <Text
        style={styles.value}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.65}
      >
        {initialLoading ? '--' : value}
      </Text>
      <Text style={styles.caption}>Калории денес</Text>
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
});
