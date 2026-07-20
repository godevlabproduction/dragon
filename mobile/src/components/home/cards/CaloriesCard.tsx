/**
 * CaloriesCard ('calories') — today's calorie total vs the daily goal.
 * Taps through to the Nutrition diary.
 */

import React from 'react';
import { Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Flame } from 'lucide-react-native';
import { useNutrition } from '../../../hooks/useNutrition';
import { useAuthContext } from '../../../contexts/AuthContext';
import { FONTS, BORDER_RADIUS, SPACING } from '../../../utils/constants';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

export const CaloriesCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const { profile } = useAuthContext();
  const { totalCalories, loading } = useNutrition();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const goal = profile?.daily_calorie_goal;
  const value = goal
    ? `${Math.round(totalCalories).toLocaleString('mk-MK')} / ${Math.round(goal).toLocaleString('mk-MK')}`
    : Math.round(totalCalories).toLocaleString('mk-MK');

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
        {loading ? '--' : value}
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
