/**
 * NutritionScreen
 *
 * Daily meal log · day navigation, totals, entries list. Add/edit entries,
 * goals, and the weekly meal-plan viewer are separate full-screen routes.
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { ChevronLeft, ChevronRight, Trash2, Utensils, Pencil } from 'lucide-react-native';
import { format, parseISO } from 'date-fns';
import { mk } from 'date-fns/locale';
import { useNutrition, isOfflineEntryId } from '../../hooks/useNutrition';
import { useNutritionWeek } from '../../hooks/useNutritionWeek';
import { useMealPlan } from '../../hooks/useMealPlan';
import { useAuthContext } from '../../contexts/AuthContext';
import { Button, LoadingSpinner, EmptyState, ErrorMessage, ConfirmSheet, useToast } from '../../components/common';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { hapticSelect } from '../../utils/haptics';
import { localDateString } from '../../utils/formatters';
import { NutritionEntry, MealPlanItem, MEAL_SLOTS } from '../../types/database';
import { AmbientBackground } from '../../components/ui/Glass';
import MealCard from '../../components/nutrition/MealCard';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';

// Macedonian weekday initials, indexed by Date#getDay() (0 = Sunday).
const WEEKDAY_INITIALS_MK = ['Н', 'П', 'В', 'С', 'Ч', 'П', 'С'];

// Local-calendar day arithmetic (matches useNutrition/useHydration's
// localDateString-based "today") so day navigation never skips/repeats
// days for users east of UTC (e.g. Macedonia, UTC+2).
const addDays = (dateStr: string, amount: number) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return localDateString(new Date(y, m - 1, d + amount));
};

const NutritionScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const { profile } = useAuthContext();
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
    deleteEntry,
    refetch: nutritionRefetch,
  } = useNutrition(currentDate);
  const { days: weekDays, refetch: weekRefetch } = useNutritionWeek();
  const {
    plan,
    todayItems: planTodayItems,
    checkedItemIds: planCheckedIds,
    pendingIds: planPendingIds,
    checkOff: checkOffPlanItem,
    unCheck: unCheckPlanItem,
    refetch: planRefetch,
  } = useMealPlan();

  // Refresh diary/plan state whenever the screen regains focus · the hooks
  // only fetch on mount/user change, so without this a mutation made in a
  // child screen (add/edit entry, goals, weekly plan) would leave this
  // screen showing stale totals until the next natural refetch.
  useFocusEffect(
    useCallback(() => {
      nutritionRefetch();
      weekRefetch();
      planRefetch();
    }, [nutritionRefetch, weekRefetch, planRefetch])
  );

  // Delete confirmation for the row trash icon.
  const [deleteTarget, setDeleteTarget] = useState<NutritionEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const goal = profile?.daily_calorie_goal ?? null;
  const goalPercent = goal ? Math.round((totalCalories / goal) * 100) : 0;

  const proteinGoal = profile?.daily_protein_goal ?? null;
  const carbsGoal = profile?.daily_carbs_goal ?? null;
  const fatGoal = profile?.daily_fat_goal ?? null;

  const macroBarRows = [
    { key: 'protein', short: 'П', label: 'Протеини', current: totals.protein, goal: proteinGoal },
    { key: 'carbs', short: 'Ј', label: 'Јагл.', current: totals.carbs, goal: carbsGoal },
    { key: 'fat', short: 'М', label: 'Масти', current: totals.fat, goal: fatGoal },
  ];

  // Weekly summary · one useMemo instead of five reduce passes per render (P35).
  const { weekAvgCalories, weekAvgProtein, weekAvgCarbs, weekAvgFat, weekMaxCalories } =
    React.useMemo(() => {
      const weekCount = weekDays.length || 1;
      return {
        weekAvgCalories: Math.round(weekDays.reduce((s, d) => s + d.calories, 0) / weekCount),
        weekAvgProtein: Math.round(weekDays.reduce((s, d) => s + d.protein, 0) / weekCount),
        weekAvgCarbs: Math.round(weekDays.reduce((s, d) => s + d.carbs, 0) / weekCount),
        weekAvgFat: Math.round(weekDays.reduce((s, d) => s + d.fat, 0) / weekCount),
        weekMaxCalories: Math.max(1, ...weekDays.map(d => d.calories)),
      };
    }, [weekDays]);

  const [refreshing, setRefreshing] = useState(false);
  const handlePullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      // Entry-fetch failures surface via the list's ErrorMessage; the week
      // and plan hooks report success so a failure is never silent.
      const [, weekOk, planOk] = await Promise.all([
        nutritionRefetch(),
        weekRefetch(),
        planRefetch(),
      ]);
      if (weekOk === false || planOk === false) {
        toast.error('Не успеа освежувањето. Проверете ја интернет врската.');
      }
    } catch {
      toast.error('Не успеа освежувањето. Проверете ја интернет врската.');
    } finally {
      setRefreshing(false);
    }
  }, [nutritionRefetch, weekRefetch, planRefetch, toast]);

  const handleOpenMealDetail = (item: MealPlanItem) => {
    navigation.navigate('MealDetail', { item });
  };

  const handleTogglePlanItem = async (item: MealPlanItem, checked: boolean) => {
    hapticSelect();
    const result = checked ? await unCheckPlanItem(item) : await checkOffPlanItem(item);
    if (result.success) {
      nutritionRefetch();
      weekRefetch();
    } else if (!result.ignored) {
      // ignored = duplicate tap swallowed by the pending guard; only real
      // failures (offline, RLS, ...) get an error toast.
      toast.error('Не успеа да се зачува. Проверете ја интернет врската.');
    }
  };

  // ── Edit / delete logged entries ─────────────────────────────────────

  const openEditEntry = (entry: NutritionEntry) => {
    // Entries queued while offline don't exist on the server yet.
    if (isOfflineEntryId(entry.id)) {
      toast.error('Оброкот чека синхронизација. Обидете се повторно подоцна.');
      return;
    }
    navigation.navigate('EditMealEntry', { entry });
  };

  const requestDelete = (entry: NutritionEntry) => {
    // Entries queued while offline don't exist on the server yet.
    if (isOfflineEntryId(entry.id)) {
      toast.error('Оброкот чека синхронизација. Обидете се повторно подоцна.');
      return;
    }
    setDeleteTarget(entry);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    const result = await deleteEntry(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);

    if (result.success) {
      // Deleting an auto-logged plan entry must also un-check the
      // matching plan checkbox, so refresh the plan's checked state.
      planRefetch();
      weekRefetch();
      toast.success('Оброкот е избришан.');
    } else {
      toast.error('Неуспешно бришење. Проверете ја интернет врската.');
    }
  };

  const renderItem = ({ item }: { item: NutritionEntry }) => {
    const macros: string[] = [];
    if (item.protein_g != null) macros.push(`П ${item.protein_g}г`);
    if (item.carbs_g != null) macros.push(`Ј ${item.carbs_g}г`);
    if (item.fat_g != null) macros.push(`М ${item.fat_g}г`);

    return (
      <TouchableOpacity
        style={styles.entryRow}
        onPress={() => openEditEntry(item)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Уреди ${item.name}`}
      >
        <View style={styles.entryInfo}>
          <Text style={styles.entryName}>{item.name}</Text>
          {macros.length > 0 && <Text style={styles.entryMacros}>{macros.join(' • ')}</Text>}
        </View>
        <Text style={styles.entryCalories}>{item.calories}</Text>
        <TouchableOpacity
          onPress={() => requestDelete(item)}
          style={styles.deleteButton}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Избриши оброк"
        >
          <Trash2 color={colors.textMuted} size={18} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.safe}>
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

      <ScrollView
        style={styles.scrollFlex}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handlePullRefresh} tintColor={colors.primary} />
        }
      >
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

      <View style={styles.summaryCard}>
        <View style={styles.summaryHead}>
          <View>
            <Text style={styles.totalNumber}>{totalCalories}</Text>
            <Text style={styles.totalCaption}>{goal ? `од ${goal} кал` : 'калории вкупно'}</Text>
          </View>
          <TouchableOpacity
            onPress={() => navigation.navigate('NutritionGoals')}
            style={styles.editGoalsBtn}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Уреди цели за исхрана"
          >
            <Pencil size={13} color={colors.primary} />
            <Text style={styles.editGoalsText}>Цели</Text>
          </TouchableOpacity>
        </View>
        {goal ? (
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
        ) : null}
        <View style={styles.summaryDivider} />
        <View style={styles.macroBars}>
          {macroBarRows.map(row => {
            const pct = row.goal ? Math.min(100, (row.current / row.goal) * 100) : 0;
            const over = row.goal != null && row.current > row.goal;
            return (
              <View key={row.key} style={styles.macroCol}>
                <Text style={styles.macroColValue} numberOfLines={1}>
                  {Math.round(row.current)}
                  {row.goal != null ? (
                    <Text style={styles.macroColGoal}> /{Math.round(row.goal)}г</Text>
                  ) : (
                    <Text style={styles.macroColGoal}> г</Text>
                  )}
                </Text>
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
                <Text style={styles.macroColLabel}>{row.label}</Text>
              </View>
            );
          })}
        </View>
      </View>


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
                  const isSelectedDay = day.date === currentDate;
                  return (
                    <TouchableOpacity
                      key={day.date}
                      style={styles.weekBarCol}
                      onPress={() => setCurrentDate(day.date)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={`${day.calories} калории`}
                    >
                      <Text style={styles.weekBarValue} numberOfLines={1}>
                        {day.calories > 0 ? day.calories : ''}
                      </Text>
                      <View style={styles.weekBarTrack}>
                        <View
                          style={[
                            styles.weekBarFill,
                            {
                              height: `${heightPct}%`,
                              backgroundColor: overGoal
                                ? colors.warning
                                : isSelectedDay
                                  ? colors.primary
                                  : colors.primaryTintBorder,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.weekBarLabel, isSelectedDay && styles.weekBarLabelActive]}>
                        {WEEKDAY_INITIALS_MK[dow]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={styles.weekAvg}>
                Просек: {weekAvgCalories} кал · П {weekAvgProtein} г · Ј {weekAvgCarbs} г · М {weekAvgFat} г
              </Text>
            </>
          )}
        </View>

        {isToday && plan && (
          <View style={styles.planCard}>
            <View style={styles.planHeader}>
              <Text style={styles.planTitle}>Храна · денес</Text>
              <Text style={styles.planSubtitle}>{plan.name}</Text>
            </View>

            {planTodayItems.length === 0 ? (
              <Text style={styles.planEmpty}>Нема оброци за денес.</Text>
            ) : (
              MEAL_SLOTS.map(slot => {
                const slotItems = planTodayItems.filter(i => i.slot === slot);
                if (slotItems.length === 0) return null;
                return (
                  <View key={slot} style={styles.planSlotGroup}>
                    <Text style={styles.planSlotLabel}>{slot.toUpperCase()}</Text>
                    {slotItems.map(item => (
                      <View key={item.id} style={styles.planItemWrap}>
                        <MealCard
                          item={item}
                          checked={planCheckedIds.has(item.id)}
                          pending={planPendingIds.has(item.id)}
                          onToggle={i => handleTogglePlanItem(i, planCheckedIds.has(i.id))}
                          onPress={handleOpenMealDetail}
                        />
                      </View>
                    ))}
                  </View>
                );
              })
            )}

            <TouchableOpacity
              onPress={() => navigation.navigate('WeeklyMealPlan')}
              style={styles.planWeekLink}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Прикажи храна за цела недела"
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
      </ScrollView>

      <View style={styles.addButtonContainer}>
        <Button
          title="Додади оброк"
          onPress={() => navigation.navigate('AddMealEntry', { date: currentDate })}
          variant="primary"
          fullWidth
        />
      </View>

      <ConfirmSheet
        visible={deleteTarget != null}
        title="Избриши оброк?"
        message={deleteTarget?.name}
        confirmLabel="Избриши"
        cancelLabel="Откажи"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
      </SafeAreaView>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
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
  summaryCard: {
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.md,
    padding: SPACING.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.xl,
  },
  summaryHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  editGoalsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: SPACING.sm,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
    backgroundColor: c.primaryTint,
  },
  editGoalsText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.primaryBright,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: c.border,
    marginVertical: SPACING.md,
  },
  macroBars: {
    width: '100%',
    flexDirection: 'row',
    gap: SPACING.md,
  },
  macroCol: {
    flex: 1,
    gap: 5,
  },
  macroColValue: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.md,
    color: c.text,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  macroColGoal: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  macroColLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xxs,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: c.textSecondary,
    textAlign: 'center',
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
  scrollFlex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: SPACING.lg,
  },
  listContent: {
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.lg,
    paddingHorizontal: SPACING.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.lg,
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
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.md,
    padding: SPACING.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.lg,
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
  weekBarLabelActive: {
    color: c.primary,
    fontFamily: FONTS.bodyBold,
  },
  weekBarValue: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xxs,
    color: c.textMuted,
    fontVariant: ['tabular-nums'],
    marginBottom: 3,
    minHeight: 12,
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
  planItemWrap: {
    marginBottom: SPACING.xs,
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
});

export default NutritionScreen;
