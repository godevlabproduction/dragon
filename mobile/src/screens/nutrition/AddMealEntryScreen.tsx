/**
 * AddMealEntryScreen · full-screen add-entry flow for a nutrition day.
 * Search a food (with a recent-meals quick-add list) or enter one manually.
 */

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ChevronLeft, Plus } from 'lucide-react-native';
import { useNutrition } from '../../hooks/useNutrition';
import { useFoods } from '../../hooks/useFoods';
import { Button, Input, ErrorMessage, useToast } from '../../components/common';
import { RootStackParamList } from '../../navigation/types';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { localDateString } from '../../utils/formatters';
import { NutritionEntry } from '../../types/database';
import FoodListCard, { macroLine } from '../../components/nutrition/FoodListCard';
import { useTheme } from '../../theme/ThemeContext';
import { AmbientBackground } from '../../components/ui/Glass';
import type { AppColors } from '../../theme/palettes';

const round1 = (n: number) => Math.round(n * 10) / 10;

const AddMealEntryScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'AddMealEntry'>>();
  const { date } = route.params;
  const isToday = date === localDateString();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const { addEntry, getRecentMeals } = useNutrition(date);
  const { results: foodResults, search: searchFoods, loading: foodsLoading } = useFoods();

  const [addMode, setAddMode] = useState<'search' | 'manual'>('search');
  const [name, setName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [recentMeals, setRecentMeals] = useState<NutritionEntry[]>([]);

  const [foodQuery, setFoodQuery] = useState('');
  const [selectedFood, setSelectedFood] = useState<import('../../types/database').Food | null>(null);
  const [grams, setGrams] = useState('100');

  useEffect(() => {
    if (!isToday) return;
    let cancelled = false;
    getRecentMeals().then(meals => {
      if (!cancelled) setRecentMeals(meals);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isToday]);

  const gramsNumber = Number(grams.trim().replace(',', '.'));
  const validGrams = grams.trim() !== '' && Number.isFinite(gramsNumber) && gramsNumber > 0;
  const computedMacros =
    selectedFood && validGrams
      ? {
          kcal: round1((selectedFood.kcal_per_100 * gramsNumber) / 100),
          protein: round1((selectedFood.protein_per_100 * gramsNumber) / 100),
          carbs: round1((selectedFood.carbs_per_100 * gramsNumber) / 100),
          fat: round1((selectedFood.fat_per_100 * gramsNumber) / 100),
        }
      : null;

  const handleQuickAdd = (meal: NutritionEntry) => {
    setAddMode('manual');
    setFormError(null);
    setName(meal.name);
    setCalories(String(meal.calories));
    setProtein(meal.protein_g != null ? String(meal.protein_g) : '');
    setCarbs(meal.carbs_g != null ? String(meal.carbs_g) : '');
    setFat(meal.fat_g != null ? String(meal.fat_g) : '');
  };

  const handleSubmitManual = async () => {
    const trimmedName = name.trim();
    const caloriesNumber = Number(calories.trim().replace(',', '.'));

    if (!trimmedName) {
      setFormError('Внесете име на оброкот.');
      return;
    }

    if (!calories.trim() || !Number.isInteger(caloriesNumber) || caloriesNumber < 0) {
      setFormError('Внесете важечки број на калории.');
      return;
    }

    const parseMacro = (value: string): number | undefined | null => {
      if (!value.trim()) return undefined;
      const n = Number(value.trim().replace(',', '.'));
      return Number.isFinite(n) && n >= 0 ? n : null;
    };

    const proteinValue = parseMacro(protein);
    const carbsValue = parseMacro(carbs);
    const fatValue = parseMacro(fat);

    if (proteinValue === null || carbsValue === null || fatValue === null) {
      setFormError('Внесете важечки број на грамови за макронутриентите.');
      return;
    }

    setFormError(null);
    setSaving(true);

    const result = await addEntry({
      name: trimmedName,
      calories: caloriesNumber,
      protein_g: proteinValue,
      carbs_g: carbsValue,
      fat_g: fatValue,
    });

    setSaving(false);

    if (result.success) {
      if (result.offline) toast.info('Нема интернет · оброкот ќе се зачува автоматски');
      navigation.goBack();
    } else {
      setFormError('Неуспешно зачувување. Проверете ја интернет врската.');
    }
  };

  const handleSubmitFood = async () => {
    if (!selectedFood || !computedMacros) {
      setFormError('Изберете храна и внесете важечки број на грамови.');
      return;
    }

    setFormError(null);
    setSaving(true);

    const result = await addEntry({
      name: `${selectedFood.name_mk} ${grams.trim()} г`,
      calories: Math.round(computedMacros.kcal),
      protein_g: computedMacros.protein,
      carbs_g: computedMacros.carbs,
      fat_g: computedMacros.fat,
    });

    setSaving(false);

    if (result.success) {
      if (result.offline) toast.info('Нема интернет · оброкот ќе се зачува автоматски');
      navigation.goBack();
    } else {
      setFormError('Неуспешно зачувување. Проверете ја интернет врската.');
    }
  };

  const handleSubmit = () => (addMode === 'search' ? handleSubmitFood() : handleSubmitManual());

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ChevronLeft size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.heading}>Додади оброк</Text>
        <View style={styles.spacer} />
      </View>

      <View style={styles.segmentRow}>
        <TouchableOpacity
          style={[styles.segmentButton, addMode === 'search' && styles.segmentButtonActive]}
          onPress={() => setAddMode('search')}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Пребарај храна"
        >
          <Text style={[styles.segmentText, addMode === 'search' && styles.segmentTextActive]}>
            Пребарај
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segmentButton, addMode === 'manual' && styles.segmentButtonActive]}
          onPress={() => setAddMode('manual')}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Рачен внес"
        >
          <Text style={[styles.segmentText, addMode === 'manual' && styles.segmentTextActive]}>
            Рачно
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {addMode === 'manual' ? (
          <>
            <Input label="Име" required value={name} onChangeText={setName} placeholder="пр. Пилешки гради" />
            <Input
              label="Калории"
              required
              value={calories}
              onChangeText={setCalories}
              placeholder="пр. 350"
              keyboardType="numeric"
            />
            <View style={styles.macroRow}>
              <Input label="П (г)" value={protein} onChangeText={setProtein} keyboardType="numeric" containerStyle={styles.macroInput} />
              <Input label="Ј (г)" value={carbs} onChangeText={setCarbs} keyboardType="numeric" containerStyle={styles.macroInput} />
              <Input label="М (г)" value={fat} onChangeText={setFat} keyboardType="numeric" containerStyle={styles.macroInput} />
            </View>
            <Text style={styles.macroHelper}>Макронутриенти · незадолжително</Text>
          </>
        ) : (
          <>
            <Input
              placeholder="Пребарај храна…"
              value={foodQuery}
              onChangeText={text => {
                setFoodQuery(text);
                setSelectedFood(null);
                searchFoods(text);
              }}
            />

            {!selectedFood && foodQuery.trim().length < 2 && isToday && recentMeals.length > 0 && (
              <View style={styles.recentList}>
                <Text style={styles.recentTitle}>Брзо додади</Text>
                {recentMeals.map(meal => (
                  <FoodListCard
                    key={meal.id}
                    title={meal.name}
                    macros={macroLine(meal)}
                    onPress={() => handleQuickAdd(meal)}
                    accessibilityLabel={`Брзо додади ${meal.name}`}
                    trailing={<Plus size={17} color={colors.primary} />}
                  />
                ))}
              </View>
            )}

            {!selectedFood && foodQuery.trim().length >= 2 && (
              <View style={styles.foodResults}>
                {foodsLoading && <Text style={styles.macroHelper}>Пребарување...</Text>}
                {!foodsLoading && foodResults.length === 0 && (
                  <Text style={styles.macroHelper}>Нема резултати.</Text>
                )}
                {foodResults.map(food => (
                  <FoodListCard
                    key={food.id}
                    title={food.name_mk}
                    macros={`${macroLine({
                      calories: food.kcal_per_100,
                      protein_g: food.protein_per_100,
                      carbs_g: food.carbs_per_100,
                      fat_g: food.fat_per_100,
                    })} · на 100 г`}
                    onPress={() => {
                      setSelectedFood(food);
                      setGrams('100');
                    }}
                    accessibilityLabel={`Избери ${food.name_mk}`}
                    trailing={<Plus size={17} color={colors.primary} />}
                  />
                ))}
              </View>
            )}

            {selectedFood && (
              <View style={styles.selectedFoodBox}>
                <View style={styles.selectedFoodHeader}>
                  <Text style={styles.selectedFoodName}>{selectedFood.name_mk}</Text>
                  <TouchableOpacity
                    onPress={() => setSelectedFood(null)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="Промени храна"
                  >
                    <Text style={styles.changeFoodText}>Промени</Text>
                  </TouchableOpacity>
                </View>
                <Input label="Грами" value={grams} onChangeText={setGrams} keyboardType="numeric" placeholder="100" />
                {computedMacros ? (
                  <Text style={styles.computedLine}>
                    {computedMacros.kcal} кал · П {computedMacros.protein} г · Ј {computedMacros.carbs} г · М{' '}
                    {computedMacros.fat} г
                  </Text>
                ) : (
                  <Text style={styles.macroHelper}>Внесете важечки број на грамови.</Text>
                )}
              </View>
            )}
          </>
        )}

        {formError && <ErrorMessage message={formError} />}
      </ScrollView>

      <View style={styles.footer}>
        <Button
          title="Зачувај"
          onPress={handleSubmit}
          variant="primary"
          fullWidth
          loading={saving}
          disabled={addMode === 'search' && (!selectedFood || !computedMacros)}
        />
      </View>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

export default AddMealEntryScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  flex: {
    flex: 1,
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
  segmentRow: {
    flexDirection: 'row',
    marginHorizontal: 20,
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: 4,
    marginBottom: SPACING.md,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.md,
    alignItems: 'center',
  },
  segmentButtonActive: {
    backgroundColor: c.surfaceHighest,
  },
  segmentText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  segmentTextActive: {
    color: c.text,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  macroRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  macroInput: {
    flex: 1,
  },
  macroHelper: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textSecondary,
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
  recentList: {
    marginTop: SPACING.md,
    gap: SPACING.xs,
  },
  recentTitle: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xxs,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: c.textSecondary,
    marginBottom: 2,
  },
  foodResults: {
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  selectedFoodBox: {
    backgroundColor: c.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  selectedFoodHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  selectedFoodName: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.text,
    marginRight: SPACING.sm,
  },
  changeFoodText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.primary,
  },
  computedLine: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginTop: SPACING.xs,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
});
