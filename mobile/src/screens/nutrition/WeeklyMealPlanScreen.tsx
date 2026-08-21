/**
 * WeeklyMealPlanScreen · full-screen weekday viewer for the client's active
 * meal plan ("Храна" tab in the nutrition diary).
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { useMealPlan } from '../../hooks/useMealPlan';
import { MealPlanItem, MEAL_SLOTS } from '../../types/database';
import MealCard from '../../components/nutrition/MealCard';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';

const WEEKDAY_SHORT_MK = ['Пон', 'Вто', 'Сре', 'Чет', 'Пет', 'Саб', 'Нед'];

const todayWeekday = () => (new Date().getDay() + 6) % 7;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const WeeklyMealPlanScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { items: planItems } = useMealPlan();
  const [foodDay, setFoodDay] = useState(todayWeekday());

  const foodDayData = React.useMemo(() => {
    const dayItems = planItems.filter(i => i.weekday === foodDay);
    const slots = MEAL_SLOTS.map(slot => {
      const slotItems = dayItems.filter(i => i.slot === slot);
      return {
        slot,
        items: slotItems,
        kcal: slotItems.reduce((s, i) => s + i.calories, 0),
      };
    }).filter(g => g.items.length > 0);
    const totals = dayItems.reduce(
      (acc, i) => ({
        kcal: acc.kcal + i.calories,
        protein: acc.protein + (i.protein_g ?? 0),
        carbs: acc.carbs + (i.carbs_g ?? 0),
        fat: acc.fat + (i.fat_g ?? 0),
      }),
      { kcal: 0, protein: 0, carbs: 0, fat: 0 }
    );
    return { slots, totals, hasItems: dayItems.length > 0 };
  }, [planItems, foodDay]);

  const handleOpenMealDetail = (item: MealPlanItem) => {
    navigation.navigate('MealDetail', { item });
  };

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ChevronLeft size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.heading}>Храна</Text>
        <View style={styles.spacer} />
      </View>

      <View style={styles.foodDayRow}>
        {WEEKDAY_SHORT_MK.map((dayName, weekday) => {
          const active = weekday === foodDay;
          return (
            <TouchableOpacity
              key={dayName}
              style={[styles.foodDayChip, active && styles.foodDayChipActive]}
              onPress={() => setFoodDay(weekday)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={dayName}
            >
              <Text style={[styles.foodDayChipText, active && styles.foodDayChipTextActive]}>{dayName}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {!foodDayData.hasItems ? (
          <Text style={styles.planEmpty}>Нема оброци за овој ден.</Text>
        ) : (
          <>
            <View style={styles.foodTotalsCard}>
              <Text style={styles.foodTotalsKcal}>
                {foodDayData.totals.kcal}
                <Text style={styles.foodTotalsKcalUnit}> кал</Text>
              </Text>
              <Text style={styles.foodTotalsMacros}>
                П {Math.round(foodDayData.totals.protein)} г · Ј {Math.round(foodDayData.totals.carbs)} г · М{' '}
                {Math.round(foodDayData.totals.fat)} г
              </Text>
            </View>

            {foodDayData.slots.map(({ slot, items: slotItems, kcal }) => (
              <View key={slot} style={styles.foodSlotGroup}>
                <View style={styles.foodSlotHeader}>
                  <Text style={styles.foodSlotTitle}>{capitalize(slot)}</Text>
                  <Text style={styles.foodSlotKcal}>{kcal} кал</Text>
                </View>
                {slotItems.map(item => (
                  <View key={item.id} style={styles.planItemWrap}>
                    <MealCard item={item} onPress={handleOpenMealDetail} />
                  </View>
                ))}
              </View>
            ))}
          </>
        )}
      </ScrollView>
      </SafeAreaView>
    </View>
  );
};

export default WeeklyMealPlanScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  backButton: {
    padding: 2,
  },
  spacer: {
    width: 32,
  },
  heading: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.lg,
    color: c.text,
  },
  foodDayRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 20,
    marginBottom: SPACING.md,
  },
  foodDayChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  foodDayChipActive: {
    backgroundColor: c.primaryTint,
    borderColor: c.primaryTintBorder,
  },
  foodDayChipText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  foodDayChipTextActive: {
    color: c.primaryBright,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  planEmpty: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  planItemWrap: {
    marginBottom: SPACING.xs,
  },
  foodTotalsCard: {
    alignItems: 'center',
    padding: SPACING.md,
    marginBottom: SPACING.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.xl,
  },
  foodTotalsKcal: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.xxl,
    color: c.primary,
    fontVariant: ['tabular-nums'],
  },
  foodTotalsKcalUnit: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  foodTotalsMacros: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
    marginTop: SPACING.xs,
    fontVariant: ['tabular-nums'],
  },
  foodSlotGroup: {
    marginBottom: SPACING.md,
  },
  foodSlotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  foodSlotTitle: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  foodSlotKcal: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    fontVariant: ['tabular-nums'],
  },
});
