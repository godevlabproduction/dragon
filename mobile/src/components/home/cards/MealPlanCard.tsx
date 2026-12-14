/**
 * MealPlanCard ('mealplan') · today's assigned meals with a check-off toggle
 * and a checked/total count. Empty state when no plan is assigned.
 * Taps through to the Nutrition diary.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Utensils, Check } from 'lucide-react-native';
import { useMealPlan } from '../../../hooks/useMealPlan';
import { useFocusRefetch } from '../../../hooks/useFocusRefetch';
import { MealPlanItem } from '../../../types/database';
import { FONTS, BORDER_RADIUS, SPACING } from '../../../utils/constants';
import { formatNumberMK } from '../../../utils/formatters';
import { hapticSelect } from '../../../utils/haptics';
import { useToast } from '../../common';
import { useTheme } from '../../../theme/ThemeContext';
import type { AppColors } from '../../../theme/palettes';

export const MealPlanCard: React.FC = () => {
  const navigation = useNavigation<any>();
  const toast = useToast();
  const { plan, todayItems, checkedItemIds, pendingIds, checkOff, unCheck, loading, refetch } =
    useMealPlan();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  // Meals checked off on the Nutrition tab must show up when Home refocuses.
  useFocusRefetch(refetch, 5_000);

  const goToNutrition = () => navigation.navigate('Nutrition');

  if (!loading && !plan) {
    return (
      <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={goToNutrition}>
        <View style={styles.header}>
          <Utensils size={20} color={colors.primary} />
          <Text style={styles.title}>Оброци денес</Text>
        </View>
        <Text style={styles.empty}>Нема доделен план</Text>
      </TouchableOpacity>
    );
  }

  const checkedCount = todayItems.filter(i => checkedItemIds.has(i.id)).length;
  // Show the WHOLE day plan (the old slice(0, 2) hid meals). Only past 5
  // rows do we collapse into a "+N уште" link to the Nutrition tab.
  const preview = todayItems.length > 5 ? todayItems.slice(0, 5) : todayItems;
  const hiddenCount = todayItems.length - preview.length;

  const toggle = async (item: MealPlanItem) => {
    hapticSelect();
    const result = checkedItemIds.has(item.id) ? await unCheck(item) : await checkOff(item);
    // ignored = duplicate tap swallowed by the pending guard, not a failure.
    if (!result.success && !result.ignored) {
      toast.error('Не успеа да се зачува. Проверете ја интернет врската.');
    }
  };

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.9} onPress={goToNutrition}>
      <View style={styles.header}>
        <Utensils size={20} color={colors.primary} />
        <Text style={styles.title}>Оброци денес</Text>
        <Text style={styles.count}>
          {formatNumberMK(checkedCount)}/{formatNumberMK(todayItems.length)}
        </Text>
      </View>

      {todayItems.length === 0 ? (
        <Text style={styles.empty}>Нема оброци за денес</Text>
      ) : (
        <View style={styles.list}>
          {preview.map(item => {
            const checked = checkedItemIds.has(item.id);
            const pending = pendingIds.has(item.id);
            return (
              <TouchableOpacity
                key={item.id}
                style={styles.itemRow}
                activeOpacity={0.7}
                disabled={pending}
                onPress={() => toggle(item)}
              >
                <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                  {checked ? <Check size={14} color={colors.onPrimary} /> : null}
                </View>
                <Text
                  style={[styles.itemName, checked && styles.itemNameChecked]}
                  numberOfLines={1}
                >
                  {item.name}
                </Text>
              </TouchableOpacity>
            );
          })}
          {hiddenCount > 0 ? (
            <TouchableOpacity
              style={styles.moreRow}
              activeOpacity={0.7}
              onPress={goToNutrition}
              accessibilityRole="button"
              accessibilityLabel={`Уште ${hiddenCount} оброци во Исхрана`}
            >
              <Text style={styles.moreText}>+{formatNumberMK(hiddenCount)} уште</Text>
            </TouchableOpacity>
          ) : null}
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
    flex: 1,
  },
  count: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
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
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: BORDER_RADIUS.sm,
    borderWidth: 1,
    borderColor: c.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: c.primary,
    borderColor: c.primary,
  },
  itemName: {
    flex: 1,
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.textSecondary,
  },
  itemNameChecked: {
    color: c.textMuted,
    textDecorationLine: 'line-through',
  },
  moreRow: {
    paddingVertical: 2,
    paddingLeft: 22 + SPACING.sm,
  },
  moreText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
  },
});
