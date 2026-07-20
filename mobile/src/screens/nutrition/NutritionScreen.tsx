/**
 * NutritionScreen
 *
 * Daily meal log — day navigation, totals, entries list, add-entry modal.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { ChevronLeft, ChevronRight, Trash2, Utensils, CheckCircle2, Circle } from 'lucide-react-native';
import { format, parseISO } from 'date-fns';
import { mk } from 'date-fns/locale';
import { useNutrition } from '../../hooks/useNutrition';
import { useFoods } from '../../hooks/useFoods';
import { useNutritionWeek } from '../../hooks/useNutritionWeek';
import { useMealPlan } from '../../hooks/useMealPlan';
import { useAuthContext } from '../../contexts/AuthContext';
import { supabase } from '../../services/supabase';
import { Button, Input, LoadingSpinner, EmptyState, ErrorMessage } from '../../components/common';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { localDateString } from '../../utils/formatters';
import { NutritionEntry, Food, MealPlanItem, MEAL_SLOTS } from '../../types/database';
import { AmbientBackground, GlassSheet } from '../../components/ui/Glass';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

// Macedonian weekday initials, indexed by Date#getDay() (0 = Sunday).
const WEEKDAY_INITIALS_MK = ['Н', 'П', 'В', 'С', 'Ч', 'П', 'С'];

// Full Macedonian weekday names, indexed by weekday (0 = Monday, matches
// meal_plan_items.weekday).
const WEEKDAY_NAMES_MK = ['Понеделник', 'Вторник', 'Среда', 'Четврток', 'Петок', 'Сабота', 'Недела'];

const round1 = (n: number) => Math.round(n * 10) / 10;

// Local-calendar day arithmetic (matches useNutrition/useHydration's
// localDateString-based "today") so day navigation never skips/repeats
// days for users east of UTC (e.g. Macedonia, UTC+2).
const addDays = (dateStr: string, amount: number) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return localDateString(new Date(y, m - 1, d + amount));
};

const NutritionScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { profile, user, refreshProfile } = useAuthContext();
  const todayStr = localDateString();
  const [currentDate, setCurrentDate] = useState(todayStr);
  const isToday = currentDate === todayStr;

  // Label computed against the screen's own local today/yesterday so it
  // never disagrees with the ›-chevron disabled state near midnight.
  const dayLabel =
    currentDate === todayStr
      ? 'Денес'
      : currentDate === addDays(todayStr, -1)
        ? 'Вчера'
        : format(parseISO(currentDate), 'd MMM', { locale: mk });

  const {
    entries,
    totalCalories,
    totals,
    loading,
    error,
    addEntry,
    deleteEntry,
    getRecentMeals,
    refetch: nutritionRefetch,
  } = useNutrition(currentDate);
  const { days: weekDays, refetch: weekRefetch } = useNutritionWeek();
  const {
    plan,
    items: planItems,
    todayItems: planTodayItems,
    checkedItemIds: planCheckedIds,
    pendingIds: planPendingIds,
    checkOff: checkOffPlanItem,
    unCheck: unCheckPlanItem,
    refetch: planRefetch,
  } = useMealPlan();

  // Refresh plan/checked state whenever the screen regains focus — the
  // hook itself only fetches on mount/user change, so without this a
  // deleted auto-logged entry (or a new assignment) elsewhere in the app
  // would leave the checklist stale.
  useFocusEffect(
    useCallback(() => {
      planRefetch();
    }, [planRefetch])
  );

  const [modalVisible, setModalVisible] = useState(false);
  const [weekPlanVisible, setWeekPlanVisible] = useState(false);
  const [addMode, setAddMode] = useState<'search' | 'manual'>('search');
  const [name, setName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [recentMeals, setRecentMeals] = useState<NutritionEntry[]>([]);

  // Food-search add flow
  const { results: foodResults, search: searchFoods, loading: foodsLoading } = useFoods();
  const [foodQuery, setFoodQuery] = useState('');
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [grams, setGrams] = useState('100');

  // Goals editor
  const [goalsModalVisible, setGoalsModalVisible] = useState(false);
  const [goalCalories, setGoalCalories] = useState('');
  const [goalProtein, setGoalProtein] = useState('');
  const [goalCarbs, setGoalCarbs] = useState('');
  const [goalFat, setGoalFat] = useState('');
  const [goalsError, setGoalsError] = useState<string | null>(null);
  const [goalsSaving, setGoalsSaving] = useState(false);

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
  }, [isToday, entries]);

  const goal = profile?.daily_calorie_goal ?? null;
  const goalPercent = goal ? Math.round((totalCalories / goal) * 100) : 0;

  const proteinGoal = profile?.daily_protein_goal ?? null;
  const carbsGoal = profile?.daily_carbs_goal ?? null;
  const fatGoal = profile?.daily_fat_goal ?? null;

  const macroBarRows = [
    { key: 'protein', short: 'П', current: totals.protein, goal: proteinGoal },
    { key: 'carbs', short: 'Ј', current: totals.carbs, goal: carbsGoal },
    { key: 'fat', short: 'М', current: totals.fat, goal: fatGoal },
  ];

  // Food-search live macro preview for the currently entered grams.
  // users type '150,5' — normalize the decimal comma to a dot before Number()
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

  // Weekly summary
  const weekCount = weekDays.length || 1;
  const weekAvgCalories = Math.round(weekDays.reduce((s, d) => s + d.calories, 0) / weekCount);
  const weekAvgProtein = Math.round(weekDays.reduce((s, d) => s + d.protein, 0) / weekCount);
  const weekAvgCarbs = Math.round(weekDays.reduce((s, d) => s + d.carbs, 0) / weekCount);
  const weekAvgFat = Math.round(weekDays.reduce((s, d) => s + d.fat, 0) / weekCount);
  const weekMaxCalories = Math.max(1, ...weekDays.map(d => d.calories));

  const resetForm = () => {
    setAddMode('search');
    setName('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setFoodQuery('');
    setSelectedFood(null);
    setGrams('100');
    setFormError(null);
  };

  const handleOpenModal = () => {
    resetForm();
    setModalVisible(true);
  };

  const handleQuickAdd = (meal: NutritionEntry) => {
    resetForm();
    setAddMode('manual');
    setFormError(null);
    setName(meal.name);
    setCalories(String(meal.calories));
    setProtein(meal.protein_g != null ? String(meal.protein_g) : '');
    setCarbs(meal.carbs_g != null ? String(meal.carbs_g) : '');
    setFat(meal.fat_g != null ? String(meal.fat_g) : '');
    setModalVisible(true);
  };

  const handleCloseModal = () => {
    setModalVisible(false);
    resetForm();
  };

  const handleSubmitManual = async () => {
    const trimmedName = name.trim();
    // users type '350,5' — normalize the decimal comma to a dot before Number()
    const caloriesNumber = Number(calories.trim().replace(',', '.'));

    if (!trimmedName) {
      setFormError('Внесете име на оброкот.');
      return;
    }

    if (!calories.trim() || !Number.isInteger(caloriesNumber) || caloriesNumber < 0) {
      setFormError('Внесете важечки број на калории.');
      return;
    }

    // Optional macro fields: if filled in, they must be valid non-negative numbers.
    const parseMacro = (value: string): number | undefined | null => {
      if (!value.trim()) return undefined;
      // users type '12,5' — normalize the decimal comma to a dot before Number()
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
      weekRefetch();
      handleCloseModal();
    } else {
      setFormError(result.error ?? 'Неуспешно зачувување.');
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
      weekRefetch();
      handleCloseModal();
    } else {
      setFormError(result.error ?? 'Неуспешно зачувување.');
    }
  };

  const handleSubmit = () => (addMode === 'search' ? handleSubmitFood() : handleSubmitManual());

  const openGoalsModal = () => {
    setGoalCalories(profile?.daily_calorie_goal != null ? String(profile.daily_calorie_goal) : '');
    setGoalProtein(profile?.daily_protein_goal != null ? String(profile.daily_protein_goal) : '');
    setGoalCarbs(profile?.daily_carbs_goal != null ? String(profile.daily_carbs_goal) : '');
    setGoalFat(profile?.daily_fat_goal != null ? String(profile.daily_fat_goal) : '');
    setGoalsError(null);
    setGoalsModalVisible(true);
  };

  const closeGoalsModal = () => setGoalsModalVisible(false);

  // Empty string clears the goal (null); a filled-in negative or
  // non-numeric value is rejected rather than silently coerced.
  const parseGoalValue = (value: string): number | null | undefined => {
    if (!value.trim()) return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return undefined;
    return n;
  };

  const handleSaveGoals = async () => {
    if (!user) return;

    const cal = parseGoalValue(goalCalories);
    const proteinGoalValue = parseGoalValue(goalProtein);
    const carbsGoalValue = parseGoalValue(goalCarbs);
    const fatGoalValue = parseGoalValue(goalFat);

    if (cal === undefined || proteinGoalValue === undefined || carbsGoalValue === undefined || fatGoalValue === undefined) {
      setGoalsError('Внесете важечки позитивни броеви.');
      return;
    }

    setGoalsError(null);
    setGoalsSaving(true);

    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        daily_calorie_goal: cal || null,
        daily_protein_goal: proteinGoalValue || null,
        daily_carbs_goal: carbsGoalValue || null,
        daily_fat_goal: fatGoalValue || null,
      })
      .eq('id', user.id);

    await refreshProfile();

    setGoalsSaving(false);

    if (updateError) {
      setGoalsError('Неуспешно зачувување.');
    } else {
      setGoalsModalVisible(false);
    }
  };

  const handleTogglePlanItem = async (item: MealPlanItem, checked: boolean) => {
    const result = checked ? await unCheckPlanItem(item) : await checkOffPlanItem(item);
    if (result.success) {
      nutritionRefetch();
      weekRefetch();
    } else if (!result.ignored) {
      // ignored = duplicate tap swallowed by the pending guard; only real
      // failures (offline, RLS, ...) get an error alert.
      Alert.alert('Грешка', 'Не успеа да се зачува. Проверете ја интернет врската.');
    }
  };

  const handleDelete = (id: string) => {
    Alert.alert('Избриши оброк?', undefined, [
      { text: 'Откажи', style: 'cancel' },
      {
        text: 'Избриши',
        style: 'destructive',
        onPress: async () => {
          const result = await deleteEntry(id);
          // Deleting an auto-logged plan entry must also un-check the
          // matching plan checkbox, so refresh the plan's checked state.
          if (result.success) {
            planRefetch();
            weekRefetch();
          }
        },
      },
    ]);
  };

  const renderItem = ({ item }: { item: NutritionEntry }) => {
    const macros: string[] = [];
    if (item.protein_g != null) macros.push(`П ${item.protein_g}г`);
    if (item.carbs_g != null) macros.push(`Ј ${item.carbs_g}г`);
    if (item.fat_g != null) macros.push(`М ${item.fat_g}г`);

    return (
      <View style={styles.entryRow}>
        <View style={styles.entryInfo}>
          <Text style={styles.entryName}>{item.name}</Text>
          {macros.length > 0 && <Text style={styles.entryMacros}>{macros.join(' • ')}</Text>}
        </View>
        <Text style={styles.entryCalories}>{item.calories}</Text>
        <TouchableOpacity
          onPress={() => handleDelete(item.id)}
          style={styles.deleteButton}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Избриши оброк"
        >
          <Trash2 color={colors.textMuted} size={18} />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <AmbientBackground />
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.headerButton}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Назад"
        >
          <ChevronLeft color={colors.text} size={24} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Дневник на исхрана</Text>
        <View style={styles.headerButton} />
      </View>

      <View style={styles.dayNav}>
        <TouchableOpacity
          onPress={() => setCurrentDate(prev => addDays(prev, -1))}
          style={styles.dayNavButton}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Претходен ден"
        >
          <ChevronLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.dayLabel}>{dayLabel}</Text>
        <TouchableOpacity
          onPress={() => setCurrentDate(prev => addDays(prev, 1))}
          style={[styles.dayNavButton, isToday && styles.dayNavButtonDisabled]}
          activeOpacity={0.7}
          disabled={isToday}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Следен ден"
        >
          <ChevronRight color={colors.text} size={20} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.totalContainer}
        onPress={openGoalsModal}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel="Уреди цели за исхрана"
      >
        <Text style={styles.totalNumber}>{totalCalories}</Text>
        {goal ? (
          <>
            <Text style={styles.totalCaption}>
              {totalCalories} / {goal} кал
            </Text>
            <View style={styles.goalBarTrack}>
              <View
                style={[
                  styles.goalBarFill,
                  {
                    width: `${Math.min(goalPercent, 100)}%`,
                    backgroundColor: goalPercent > 100 ? colors.error : colors.primary,
                  },
                ]}
              />
            </View>
          </>
        ) : (
          <Text style={styles.totalCaption}>калории вкупно</Text>
        )}

        <View style={styles.macroBars}>
          {macroBarRows.map(row => {
            const pct = row.goal ? Math.min(100, (row.current / row.goal) * 100) : 0;
            const over = row.goal != null && row.current > row.goal;
            return (
              <View key={row.key} style={styles.macroBarRow}>
                <Text style={styles.macroBarShort}>{row.short}</Text>
                <View style={styles.macroBarTrack}>
                  <View
                    style={[
                      styles.macroBarFill,
                      {
                        width: `${pct}%`,
                        backgroundColor: over ? colors.error : colors.primary,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.macroBarValue}>
                  {Math.round(row.current)}
                  {row.goal != null ? ` / ${Math.round(row.goal)}` : ''} г
                </Text>
              </View>
            );
          })}
        </View>
      </TouchableOpacity>
      <Text style={styles.editGoalsHint}>Допри за уредување на целите</Text>

      {isToday && recentMeals.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickAddRow}
        >
          <Text style={styles.quickAddLabel}>Брзо додади</Text>
          {recentMeals.map(meal => (
            <TouchableOpacity
              key={meal.id}
              style={styles.quickAddChip}
              onPress={() => handleQuickAdd(meal)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Брзо додади ${meal.name}`}
            >
              <Text style={styles.quickAddChipText}>{meal.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <ScrollView style={styles.scrollFlex} contentContainerStyle={styles.scrollContent}>
        {isToday && plan && (
          <View style={styles.planCard}>
            <View style={styles.planHeader}>
              <Text style={styles.planTitle}>Мој план — денес</Text>
              <Text style={styles.planSubtitle}>{plan.name}</Text>
            </View>

            {planTodayItems.length === 0 ? (
              <Text style={styles.planEmpty}>Нема оброци во планот за денес.</Text>
            ) : (
              MEAL_SLOTS.map(slot => {
                const slotItems = planTodayItems.filter(i => i.slot === slot);
                if (slotItems.length === 0) return null;
                return (
                  <View key={slot} style={styles.planSlotGroup}>
                    <Text style={styles.planSlotLabel}>{slot.toUpperCase()}</Text>
                    {slotItems.map(item => {
                      const checked = planCheckedIds.has(item.id);
                      const pending = planPendingIds.has(item.id);
                      return (
                        <View key={item.id} style={styles.planItemRow}>
                          <TouchableOpacity
                            onPress={() => handleTogglePlanItem(item, checked)}
                            style={[styles.planCheckButton, pending && styles.planCheckButtonPending]}
                            disabled={pending}
                            activeOpacity={0.7}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            accessibilityRole="button"
                            accessibilityLabel={checked ? `Отштиклирај ${item.name}` : `Штиклирај ${item.name}`}
                          >
                            {checked ? (
                              <CheckCircle2 color={colors.primary} size={22} />
                            ) : (
                              <Circle color={colors.textMuted} size={22} />
                            )}
                          </TouchableOpacity>
                          <Text style={[styles.planItemName, checked && styles.planItemNameChecked]}>
                            {item.name}
                          </Text>
                          <Text style={styles.planItemCalories}>{item.calories} кал</Text>
                        </View>
                      );
                    })}
                  </View>
                );
              })
            )}

            <TouchableOpacity
              onPress={() => setWeekPlanVisible(true)}
              style={styles.planWeekLink}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Прикажи цела недела"
            >
              <Text style={styles.planWeekLinkText}>Цела недела →</Text>
            </TouchableOpacity>
          </View>
        )}

        {loading ? (
          <LoadingSpinner text="Вчитување..." />
        ) : error ? (
          <ErrorMessage message={error} />
        ) : entries.length === 0 ? (
          <EmptyState
            iconElement={<Utensils size={40} color={colors.textMuted} />}
            title="Нема внесови за овој ден"
          />
        ) : (
          <View style={styles.listContent}>
            {entries.map((item, index) => (
              <View key={item.id}>
                {index > 0 && <View style={styles.divider} />}
                {renderItem({ item })}
              </View>
            ))}
          </View>
        )}

        <View style={styles.weekSection}>
          <Text style={styles.weekTitle}>Оваа недела</Text>
          {weekDays.length > 0 && (
            <>
              <View style={styles.weekBarsRow}>
                {weekDays.map(day => {
                  const [y, m, d] = day.date.split('-').map(Number);
                  const dow = new Date(y, m - 1, d).getDay();
                  const heightPct = (day.calories / weekMaxCalories) * 100;
                  const overGoal = goal != null && day.calories > goal;
                  return (
                    <View key={day.date} style={styles.weekBarCol}>
                      <View style={styles.weekBarTrack}>
                        <View
                          style={[
                            styles.weekBarFill,
                            {
                              height: `${heightPct}%`,
                              backgroundColor: overGoal ? 'rgba(56,189,248,0.35)' : colors.primary,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.weekBarLabel}>{WEEKDAY_INITIALS_MK[dow]}</Text>
                    </View>
                  );
                })}
              </View>
              <Text style={styles.weekAvg}>
                Просек: {weekAvgCalories} кал · П {weekAvgProtein} г · Ј {weekAvgCarbs} г · М {weekAvgFat} г
              </Text>
            </>
          )}
        </View>
      </ScrollView>

      {isToday && (
        <View style={styles.addButtonContainer}>
          <Button title="Додади оброк" onPress={handleOpenModal} variant="primary" fullWidth />
        </View>
      )}

      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={handleCloseModal}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <GlassSheet style={styles.modalContent}>
            <Text style={styles.modalTitle}>Додади оброк</Text>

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

            <ScrollView keyboardShouldPersistTaps="handled">
              {addMode === 'manual' ? (
                <>
                  <Input
                    label="Име"
                    required
                    value={name}
                    onChangeText={setName}
                    placeholder="пр. Пилешки гради"
                  />
                  <Input
                    label="Калории"
                    required
                    value={calories}
                    onChangeText={setCalories}
                    placeholder="пр. 350"
                    keyboardType="numeric"
                  />
                  <View style={styles.macroRow}>
                    <Input
                      label="П (г)"
                      value={protein}
                      onChangeText={setProtein}
                      keyboardType="numeric"
                      containerStyle={styles.macroInput}
                    />
                    <Input
                      label="Ј (г)"
                      value={carbs}
                      onChangeText={setCarbs}
                      keyboardType="numeric"
                      containerStyle={styles.macroInput}
                    />
                    <Input
                      label="М (г)"
                      value={fat}
                      onChangeText={setFat}
                      keyboardType="numeric"
                      containerStyle={styles.macroInput}
                    />
                  </View>
                  <Text style={styles.macroHelper}>Макронутриенти — незадолжително</Text>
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

                  {!selectedFood && foodQuery.trim().length >= 2 && (
                    <View style={styles.foodResults}>
                      {foodsLoading && <Text style={styles.macroHelper}>Пребарување...</Text>}
                      {!foodsLoading && foodResults.length === 0 && (
                        <Text style={styles.macroHelper}>Нема резултати.</Text>
                      )}
                      {foodResults.map(food => (
                        <TouchableOpacity
                          key={food.id}
                          style={styles.foodRow}
                          onPress={() => {
                            setSelectedFood(food);
                            setGrams('100');
                          }}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.foodRowName}>{food.name_mk}</Text>
                          <Text style={styles.foodRowKcal}>{food.kcal_per_100} кал / 100 г</Text>
                        </TouchableOpacity>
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
                      <Input
                        label="Грами"
                        value={grams}
                        onChangeText={setGrams}
                        keyboardType="numeric"
                        placeholder="100"
                      />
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

              <Button
                title="Зачувај"
                onPress={handleSubmit}
                variant="primary"
                fullWidth
                loading={saving}
                disabled={addMode === 'search' && (!selectedFood || !computedMacros)}
              />
              <Button
                title="Откажи"
                onPress={handleCloseModal}
                variant="outline"
                fullWidth
                style={styles.cancelButton}
              />
            </ScrollView>
          </GlassSheet>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={goalsModalVisible} animationType="slide" transparent onRequestClose={closeGoalsModal}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <GlassSheet style={styles.modalContent}>
            <Text style={styles.modalTitle}>Цели</Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Input
                label="Калории"
                value={goalCalories}
                onChangeText={setGoalCalories}
                placeholder="пр. 2200"
                keyboardType="numeric"
              />
              <Input
                label="Протеини (г)"
                value={goalProtein}
                onChangeText={setGoalProtein}
                placeholder="пр. 150"
                keyboardType="numeric"
              />
              <Input
                label="Јаглехидрати (г)"
                value={goalCarbs}
                onChangeText={setGoalCarbs}
                placeholder="пр. 220"
                keyboardType="numeric"
              />
              <Input
                label="Масти (г)"
                value={goalFat}
                onChangeText={setGoalFat}
                placeholder="пр. 70"
                keyboardType="numeric"
              />

              {goalsError && <ErrorMessage message={goalsError} />}

              <Button title="Зачувај" onPress={handleSaveGoals} variant="primary" fullWidth loading={goalsSaving} />
              <Button
                title="Откажи"
                onPress={closeGoalsModal}
                variant="outline"
                fullWidth
                style={styles.cancelButton}
              />
            </ScrollView>
          </GlassSheet>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={weekPlanVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setWeekPlanVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <GlassSheet style={styles.modalContent}>
            <Text style={styles.modalTitle}>Цела недела</Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              {WEEKDAY_NAMES_MK.map((dayName, weekday) => {
                const dayItems = planItems.filter(i => i.weekday === weekday);
                if (dayItems.length === 0) return null;
                return (
                  <View key={weekday} style={styles.weekPlanDayGroup}>
                    <Text style={styles.weekPlanDayHeader}>{dayName}</Text>
                    {MEAL_SLOTS.map(slot => {
                      const slotItems = dayItems.filter(i => i.slot === slot);
                      if (slotItems.length === 0) return null;
                      return (
                        <View key={slot} style={styles.weekPlanSlotGroup}>
                          <Text style={styles.weekPlanSlotLabel}>{slot.toUpperCase()}</Text>
                          {slotItems.map(item => {
                            const macros: string[] = [];
                            if (item.protein_g != null) macros.push(`П ${item.protein_g}г`);
                            if (item.carbs_g != null) macros.push(`Ј ${item.carbs_g}г`);
                            if (item.fat_g != null) macros.push(`М ${item.fat_g}г`);
                            return (
                              <View key={item.id} style={styles.weekPlanItemRow}>
                                <Text style={styles.weekPlanItemName}>{item.name}</Text>
                                <Text style={styles.weekPlanItemMacros}>
                                  {item.calories} кал{macros.length > 0 ? ` • ${macros.join(' • ')}` : ''}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      );
                    })}
                  </View>
                );
              })}
              {planItems.length === 0 && <Text style={styles.planEmpty}>Планот нема оброци.</Text>}

              <Button
                title="Затвори"
                onPress={() => setWeekPlanVisible(false)}
                variant="outline"
                fullWidth
                style={styles.cancelButton}
              />
            </ScrollView>
          </GlassSheet>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: c.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  headerButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginHorizontal: SPACING.sm,
  },
  dayNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.md,
  },
  dayNavButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNavButtonDisabled: {
    opacity: 0.3,
  },
  dayLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.text,
    marginHorizontal: SPACING.md,
  },
  totalContainer: {
    alignItems: 'center',
    paddingBottom: SPACING.lg,
  },
  totalNumber: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.hero,
    color: c.primary,
  },
  totalCaption: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginTop: SPACING.xs,
  },
  goalBarTrack: {
    width: 140,
    height: 6,
    borderRadius: BORDER_RADIUS.sm,
    backgroundColor: c.surfaceHigh,
    overflow: 'hidden',
    marginTop: SPACING.sm,
  },
  goalBarFill: {
    height: '100%',
    borderRadius: BORDER_RADIUS.sm,
  },
  editGoalsHint: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: -SPACING.md,
    marginBottom: SPACING.md,
  },
  macroBars: {
    width: '100%',
    maxWidth: 280,
    marginTop: SPACING.md,
    gap: SPACING.xs,
  },
  macroBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  macroBarShort: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    width: 14,
  },
  macroBarTrack: {
    flex: 1,
    height: 4,
    borderRadius: BORDER_RADIUS.sm,
    backgroundColor: c.surfaceHigh,
    overflow: 'hidden',
  },
  macroBarFill: {
    height: '100%',
    borderRadius: BORDER_RADIUS.sm,
  },
  macroBarValue: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    minWidth: 64,
    textAlign: 'right',
  },
  quickAddRow: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.md,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  quickAddLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    marginRight: SPACING.xs,
  },
  quickAddChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  quickAddChipText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  scrollFlex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: SPACING.lg,
  },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.lg,
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
  },
  entryInfo: {
    flex: 1,
  },
  entryName: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  entryMacros: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: SPACING.xs,
  },
  entryCalories: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.md,
    color: c.primary,
    marginLeft: SPACING.md,
  },
  deleteButton: {
    marginLeft: SPACING.md,
    padding: SPACING.xs,
  },
  weekSection: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  weekTitle: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginBottom: SPACING.md,
  },
  weekBarsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 90,
  },
  weekBarCol: {
    flex: 1,
    alignItems: 'center',
  },
  weekBarTrack: {
    width: 16,
    height: 64,
    borderRadius: BORDER_RADIUS.sm,
    backgroundColor: c.surfaceHigh,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  weekBarFill: {
    width: '100%',
    borderRadius: BORDER_RADIUS.sm,
  },
  weekBarLabel: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: SPACING.xs,
  },
  weekAvg: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: SPACING.md,
  },
  addButtonContainer: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  modalContent: {
    padding: SPACING.lg,
    maxHeight: '85%',
  },
  modalTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginBottom: SPACING.md,
  },
  cancelButton: {
    marginTop: SPACING.sm,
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
    color: c.textMuted,
    marginTop: -SPACING.sm,
    marginBottom: SPACING.md,
  },
  segmentRow: {
    flexDirection: 'row',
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
  foodResults: {
    marginBottom: SPACING.md,
  },
  foodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  foodRowName: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginRight: SPACING.sm,
  },
  foodRowKcal: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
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
  planCard: {
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.lg,
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  planHeader: {
    marginBottom: SPACING.md,
  },
  planTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  planSubtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: SPACING.xs,
  },
  planEmpty: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  planSlotGroup: {
    marginBottom: SPACING.sm,
  },
  planSlotLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    letterSpacing: 1,
    marginBottom: SPACING.xs,
  },
  planItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  planCheckButton: {
    marginRight: SPACING.sm,
  },
  planCheckButtonPending: {
    opacity: 0.5,
  },
  planItemName: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginRight: SPACING.sm,
  },
  planItemNameChecked: {
    color: c.textMuted,
    textDecorationLine: 'line-through',
  },
  planItemCalories: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  planWeekLink: {
    marginTop: SPACING.sm,
    alignSelf: 'flex-start',
  },
  planWeekLinkText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.primary,
  },
  weekPlanDayGroup: {
    marginBottom: SPACING.lg,
  },
  weekPlanDayHeader: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.md,
    color: c.text,
    marginBottom: SPACING.sm,
  },
  weekPlanSlotGroup: {
    marginBottom: SPACING.sm,
  },
  weekPlanSlotLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    letterSpacing: 1,
    marginBottom: SPACING.xs,
  },
  weekPlanItemRow: {
    paddingVertical: SPACING.xs,
  },
  weekPlanItemName: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  weekPlanItemMacros: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 2,
  },
});

export default NutritionScreen;
