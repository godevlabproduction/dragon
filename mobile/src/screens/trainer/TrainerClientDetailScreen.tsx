/**
 * TrainerClientDetailScreen
 *
 * Trainer-only screen for a single client: view/assign the current week's
 * plan, leave a weekly coach note, and review the client's progress
 * (weight trend, body measurements, progress photos, PRs) · all read-only.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, FlatList, ScrollView, ActivityIndicator, Modal } from 'react-native';
import { Image } from 'expo-image';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import {
  ArrowLeft,
  CalendarDays,
  Scale,
  ClipboardList,
  MessageCircle,
  Dumbbell,
  Utensils,
  Apple,
  Camera,
  Trophy,
  ChevronDown,
  ChevronUp,
} from 'lucide-react-native';
import { startOfWeek, addDays, subDays, format } from 'date-fns';
import { mk } from 'date-fns/locale';
import { ScreenContainer, ScreenErrorBoundary, TrendLineChart, TrendPoint } from '../../components/ui';
import { MeasurementsCard } from '../../components/progress/MeasurementsCard';
import { Button, Input, DatePill, EmptyState } from '../../components/common';
import FoodListCard, { macroLine } from '../../components/nutrition/FoodListCard';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { useMealPlanBuilder } from '../../hooks/useMealPlanBuilder';
import { useProgressPhotos } from '../../hooks/useProgressPhotos';
import { usePrs } from '../../hooks/useExerciseHistory';
import { useFocusRefetch } from '../../hooks/useFocusRefetch';
import { formatDateMK, formatKgMK, localDateString } from '../../utils/formatters';
import { hapticSelect } from '../../utils/haptics';
import { FONTS, SPACING, DAYS_OF_WEEK_MK, DAYS_OF_WEEK_SHORT_MK, PHOTO_TYPE_LABELS_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { Program, ProgressEntry, Workout, SetData, NutritionEntry } from '../../types/database';
import { toUserMessage } from '../../utils/errors';

type TrainerClientDetailParams = {
  TrainerClientDetail: { clientId: string; clientName: string };
};

type TrainerClientDetailRouteProp = RouteProp<TrainerClientDetailParams, 'TrainerClientDetail'>;

interface WeeklyPlanDayRow {
  id: string;
  day_number: number;
  day_name: string;
  workout_id: string | null;
  is_rest_day: boolean;
  workout: { id: string; name: string } | null;
}

interface WeeklyPlanRow {
  id: string;
  user_id: string;
  program_id: string | null;
  week_number: number;
  start_date: string;
  end_date: string;
  coach_notes: string | null;
  assigned_by: string;
  created_at: string;
  program?: { name: string } | null;
  workout_days?: WeeklyPlanDayRow[];
}

/**
 * Build the week's 7 workout_days rows from a program's workouts, honoring
 * each workout's own day_numbers (set via the weekly grid) instead of
 * forcing a fixed Mon/Wed/Fri template. A workout placed on several days
 * (e.g. Грб/Бицепс run twice a week) claims every one of its open days · the
 * same workout_id ends up on more than one output row, sharing one workout
 * rather than duplicating it. Workouts without any explicit day (or whose
 * requested days all collided) fill whatever days are still open, in order,
 * so nothing gets silently dropped.
 */
const buildWorkoutDayRows = (
  workoutList: { id: string; day_numbers: number[] | null }[],
  weeklyPlanId: string
) => {
  const assigned = new Map<number, { id: string }>();
  const unplaced: { id: string }[] = [];
  for (const w of workoutList) {
    const validDays = [...new Set(w.day_numbers ?? [])].filter(d => d >= 1 && d <= 7);
    if (validDays.length === 0) {
      unplaced.push(w);
      continue;
    }
    let placedAny = false;
    for (const day of validDays) {
      if (!assigned.has(day)) {
        assigned.set(day, w);
        placedAny = true;
      }
    }
    if (!placedAny) unplaced.push(w);
  }
  for (let day = 1; day <= 7 && unplaced.length; day++) {
    if (!assigned.has(day)) assigned.set(day, unplaced.shift()!);
  }

  return Array.from({ length: 7 }, (_, index) => {
    const dayNumber = index + 1;
    const workout = assigned.get(dayNumber);
    return {
      weekly_plan_id: weeklyPlanId,
      day_number: dayNumber,
      day_name: DAYS_OF_WEEK_MK[index],
      workout_id: workout?.id ?? null,
      is_rest_day: !workout,
    };
  });
};

const formatWeight = (value: number): string => {
  return value.toFixed(1).replace('.', ',');
};

/**
 * One assigned program's card: day grid, its own coach note (each
 * concurrently-assigned plan keeps its own note), and a remove action.
 * Owns its note-editing state locally so several of these can coexist on
 * the screen without a shared "selected plan" concept.
 */
function PlanCard({
  plan,
  colors,
  styles,
  removing,
  onOpenMove,
  onRemove,
  onSaved,
}: {
  plan: WeeklyPlanRow;
  colors: AppColors;
  styles: ReturnType<typeof makeStyles>;
  removing: boolean;
  onOpenMove: (plan: WeeklyPlanRow, day: WeeklyPlanDayRow) => void;
  onRemove: (plan: WeeklyPlanRow) => void;
  onSaved: () => void;
}) {
  const [noteText, setNoteText] = useState(plan.coach_notes ?? '');
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    setNoteText(plan.coach_notes ?? '');
  }, [plan.id, plan.coach_notes]);

  const handleSaveNote = async () => {
    setSavingNote(true);
    try {
      const { error: updateError } = await supabase
        .from('weekly_plans')
        .update({ coach_notes: noteText })
        .eq('id', plan.id);
      if (updateError) throw updateError;
      onSaved();
    } catch (err: any) {
      console.error('❌ Error saving note:', err);
      Alert.alert('Грешка', toUserMessage(err, 'Не успеа зачувувањето на забелешката.'));
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHeaderRowBetween}>
        <View style={styles.cardHeaderLeft}>
          <CalendarDays size={18} color={colors.primary} />
          <Text style={styles.cardTitle}>{plan.program?.name || 'Програма'}</Text>
        </View>
        <TouchableOpacity onPress={() => onRemove(plan)} disabled={removing} hitSlop={8}>
          <Text style={styles.openLinkText}>{removing ? 'Се отстранува…' : 'Отстрани'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.dayGridRow}>
        {DAYS_OF_WEEK_SHORT_MK.map((label, index) => {
          const dayNumber = index + 1;
          const dayData = plan.workout_days?.find(d => d.day_number === dayNumber);
          const workoutName = dayData && !dayData.is_rest_day ? dayData.workout?.name : null;
          return (
            <TouchableOpacity
              key={dayNumber}
              style={[styles.dayCell, workoutName && styles.dayCellActive]}
              activeOpacity={0.7}
              disabled={!dayData}
              onPress={() => dayData && onOpenMove(plan, dayData)}
            >
              <Text style={styles.dayCellLabel}>{label.toUpperCase()}</Text>
              <Text style={styles.dayCellValue} numberOfLines={2}>
                {workoutName || 'Одмор'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Text style={styles.dayGridHint}>Допри ден за да ја преместиш тренинг на друг ден.</Text>

      <Input
        value={noteText}
        onChangeText={setNoteText}
        placeholder="Внесете забелешка за клиентот..."
        multiline
        numberOfLines={3}
        containerStyle={styles.noteInput}
      />
      <Button
        title="Зачувај забелешка"
        onPress={handleSaveNote}
        variant="secondary"
        loading={savingNote}
        disabled={noteText === (plan.coach_notes ?? '')}
        fullWidth
      />
    </View>
  );
}

interface LoggedExerciseRow {
  name: string;
  sets: SetData[];
}

interface RecentLogRow {
  id: string;
  completedAt: string;
  workoutName: string;
  setsCount: number;
  exercises: LoggedExerciseRow[];
}

interface MealPlanAssignmentRow {
  id: string;
  plan_id: string;
  meal_plan: { name: string } | null;
}

const TrainerClientDetailContent: React.FC = () => {
  const route = useRoute<TrainerClientDetailRouteProp>();
  const navigation = useNavigation();
  const { clientId, clientName } = route.params;
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { plans: mealPlans, assign: assignMealPlan, unassign: unassignMealPlan, complianceFor } = useMealPlanBuilder();
  const { photos, loading: photosLoading } = useProgressPhotos(clientId);
  const { prs, loading: prsLoading } = usePrs(clientId);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /** Every program currently assigned to this client · a client can have
   * several concurrent plans now. */
  const [currentPlans, setCurrentPlans] = useState<WeeklyPlanRow[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [removingPlanId, setRemovingPlanId] = useState<string | null>(null);
  const [moveModalPlan, setMoveModalPlan] = useState<WeeklyPlanRow | null>(null);
  const [moveModalDay, setMoveModalDay] = useState<WeeklyPlanDayRow | null>(null);
  const [moving, setMoving] = useState(false);

  const [mealAssignment, setMealAssignment] = useState<MealPlanAssignmentRow | null>(null);
  const [mealCompliance, setMealCompliance] = useState<{ eaten: number; planned: number } | null>(null);
  const [selectedMealPlanId, setSelectedMealPlanId] = useState<string | null>(null);
  const [assigningMeal, setAssigningMeal] = useState(false);
  const [unassigningMeal, setUnassigningMeal] = useState(false);

  const [progressEntries, setProgressEntries] = useState<ProgressEntry[]>([]);
  const [recentLogs, setRecentLogs] = useState<RecentLogRow[]>([]);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [startingChat, setStartingChat] = useState(false);

  const [nutritionEntries, setNutritionEntries] = useState<NutritionEntry[]>([]);
  const [selectedNutritionDate, setSelectedNutritionDate] = useState<string>(() => localDateString());
  const nutritionDefaultSetRef = useRef(false);

  const weekStart = useMemo(() => startOfWeek(new Date(), { weekStartsOn: 1 }), []);
  const weekStartStr = useMemo(() => localDateString(weekStart), [weekStart]);

  const last7Dates = useMemo(() => Array.from({ length: 7 }, (_, i) => subDays(new Date(), 6 - i)), []);
  const sevenDaysAgoStr = useMemo(() => localDateString(last7Dates[0]), [last7Dates]);
  const todayStr = useMemo(() => localDateString(last7Dates[6]), [last7Dates]);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [planResult, programsResult, progressResult, mealAssignmentResult, mealComplianceResult] =
        await Promise.all([
          supabase
            .from('weekly_plans')
            .select(
              '*, program:programs(name), workout_days(id, day_number, day_name, workout_id, is_rest_day, workout:workouts(id, name))'
            )
            .eq('user_id', clientId)
            .eq('start_date', weekStartStr)
            .order('created_at', { ascending: false }),
          supabase.from('programs').select('*').order('created_at', { ascending: false }),
          supabase
            .from('progress_entries')
            .select('*')
            .eq('user_id', clientId)
            .order('date', { ascending: false })
            .limit(90),
          supabase
            .from('meal_plan_assignments')
            .select('id, plan_id, meal_plan:meal_plans(name)')
            .eq('user_id', clientId)
            .eq('is_active', true)
            .maybeSingle(),
          complianceFor(clientId),
        ]);

      if (planResult.error) throw planResult.error;
      if (programsResult.error) throw programsResult.error;
      if (progressResult.error) throw progressResult.error;
      if (mealAssignmentResult.error) throw mealAssignmentResult.error;

      setCurrentPlans((planResult.data as WeeklyPlanRow[]) || []);
      setPrograms(programsResult.data || []);
      setProgressEntries(progressResult.data || []);
      setMealAssignment((mealAssignmentResult.data as unknown as MealPlanAssignmentRow | null) || null);
      setMealCompliance(mealComplianceResult);

      // Recent completed workouts
      const { data: logs, error: logsError } = await supabase
        .from('workout_logs')
        .select('id, completed_at, workout:workouts(name)')
        .eq('user_id', clientId)
        .not('completed_at', 'is', null)
        .order('completed_at', { ascending: false })
        .limit(5);

      if (logsError) throw logsError;

      const logRows = (logs || []) as unknown as {
        id: string;
        completed_at: string;
        workout: { name: string } | null;
      }[];

      if (logRows.length > 0) {
        const logIds = logRows.map(row => row.id);
        const { data: logExercises, error: logExercisesError } = await supabase
          .from('workout_log_exercises')
          .select('workout_log_id, sets_completed, exercise:exercises(name_mk)')
          .in('workout_log_id', logIds)
          .order('created_at', { ascending: true });

        if (logExercisesError) throw logExercisesError;

        const logExerciseRows = (logExercises || []) as unknown as {
          workout_log_id: string;
          sets_completed: SetData[];
          exercise: { name_mk: string } | null;
        }[];

        const setsByLog: Record<string, number> = {};
        const exercisesByLog: Record<string, LoggedExerciseRow[]> = {};
        logExerciseRows.forEach(row => {
          const sets = row.sets_completed || [];
          setsByLog[row.workout_log_id] = (setsByLog[row.workout_log_id] || 0) + sets.length;
          (exercisesByLog[row.workout_log_id] ||= []).push({
            name: row.exercise?.name_mk || 'Вежба',
            sets,
          });
        });

        setRecentLogs(
          logRows.map(row => ({
            id: row.id,
            completedAt: row.completed_at,
            workoutName: row.workout?.name || 'Тренинг',
            setsCount: setsByLog[row.id] || 0,
            exercises: exercisesByLog[row.id] || [],
          }))
        );
      } else {
        setRecentLogs([]);
      }

      // Nutrition log · last 7 days.
      const { data: nutritionRows, error: nutritionError } = await supabase
        .from('nutrition_entries')
        .select('id, user_id, name, calories, protein_g, carbs_g, fat_g, eaten_at, meal_plan_item_id, created_at')
        .eq('user_id', clientId)
        .gte('eaten_at', sevenDaysAgoStr)
        .lte('eaten_at', todayStr)
        .order('created_at', { ascending: true });

      if (nutritionError) throw nutritionError;

      const entries = (nutritionRows as NutritionEntry[]) || [];
      setNutritionEntries(entries);

      if (!nutritionDefaultSetRef.current) {
        nutritionDefaultSetRef.current = true;
        const hasToday = entries.some(e => e.eaten_at === todayStr);
        if (hasToday || entries.length === 0) {
          setSelectedNutritionDate(todayStr);
        } else {
          const mostRecent = entries.reduce(
            (latest, e) => (e.eaten_at > latest ? e.eaten_at : latest),
            entries[0].eaten_at
          );
          setSelectedNutritionDate(mostRecent);
        }
      }
    } catch (err: any) {
      console.error('❌ Error fetching client detail:', err);
      setError(toUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [clientId, weekStartStr, sevenDaysAgoStr, todayStr]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Refetch whenever this screen regains focus · fetchData only otherwise
  // runs on mount, so re-opening the same client after assigning/removing a
  // plan elsewhere (or from a different session) would show stale state.
  useFocusRefetch(fetchData);

  const createPlanForProgram = async (programId: string) => {
    if (!user) return;

    try {
      setAssigning(true);

      const { data: workouts, error: workoutsError } = await supabase
        .from('workouts')
        .select('*')
        .eq('program_id', programId)
        .order('created_at', { ascending: true });

      if (workoutsError) throw workoutsError;

      const workoutList: Workout[] = workouts || [];
      const totalWeeks = Math.max(1, programs.find((p) => p.id === programId)?.duration_weeks || 1);

      // Assign every week of the program upfront, each repeating the same
      // day/workout layout, so a 4-week program shows all 4 weeks right
      // away instead of only ever having week 1.
      for (let week = 1; week <= totalWeeks; week++) {
        const weekMonday = addDays(weekStart, (week - 1) * 7);
        const weekSunday = addDays(weekMonday, 6);

        const { data: newPlan, error: planError } = await supabase
          .from('weekly_plans')
          .insert({
            user_id: clientId,
            program_id: programId,
            week_number: week,
            start_date: localDateString(weekMonday),
            end_date: localDateString(weekSunday),
            assigned_by: user.id,
          })
          .select()
          .single();

        if (planError) throw planError;

        const workoutDayRows = buildWorkoutDayRows(workoutList, newPlan.id);

        const { error: daysError } = await supabase.from('workout_days').insert(workoutDayRows);
        if (daysError) throw daysError;
      }

      Alert.alert('Успешно', 'Програмата е доделена.');
      setSelectedProgramId(null);
      await fetchData();
    } catch (err: any) {
      console.error('❌ Error assigning program:', err);
      Alert.alert('Грешка', toUserMessage(err, 'Не успеа доделувањето на програмата.'));
    } finally {
      setAssigning(false);
    }
  };

  /**
   * Assigning is always additive · a client can have several concurrent
   * programs. Guards only against assigning the exact same program twice
   * while it's already running.
   */
  const handleAssignProgram = () => {
    if (!selectedProgramId) return;
    if (currentPlans.some((p) => p.program_id === selectedProgramId)) {
      Alert.alert('Веќе доделена', 'Оваа програма веќе е доделена на клиентот.');
      return;
    }
    createPlanForProgram(selectedProgramId);
  };

  /** Remove one specific program from the client's concurrently-assigned
   * plans, leaving any others untouched. */
  const handleRemoveProgram = (plan: WeeklyPlanRow) => {
    if (!plan.program_id) return;
    Alert.alert(
      'Отстрани програма?',
      `„${plan.program?.name ?? 'Програма'}“ ќе биде отстранета од клиентот.`,
      [
        { text: 'Откажи', style: 'cancel' },
        {
          text: 'Отстрани',
          style: 'destructive',
          onPress: async () => {
            setRemovingPlanId(plan.id);
            try {
              const { error: deleteError } = await supabase
                .from('weekly_plans')
                .delete()
                .eq('user_id', clientId)
                .eq('program_id', plan.program_id as string)
                .gte('start_date', weekStartStr);
              if (deleteError) throw deleteError;
              await fetchData();
            } catch (err: any) {
              console.error('❌ Error removing program:', err);
              Alert.alert('Грешка', toUserMessage(err, 'Не успеа отстранувањето.'));
            } finally {
              setRemovingPlanId(null);
            }
          },
        },
      ]
    );
  };

  /**
   * Move this client's workout from moveModalDay onto another day of the
   * same week (e.g. couldn't train Thursday · coach moves it to Friday).
   * Swaps the two workout_days rows' content rather than reassigning
   * day_number, so a target day that already has a workout trades places
   * instead of losing it. Only affects this one client's plan · workout_days
   * rows are per-weekly_plan, never shared with another client on the same
   * program.
   */
  const handleMoveWorkout = async (targetDayNumber: number) => {
    if (!moveModalDay || moving) return;
    const planDays = moveModalPlan?.workout_days ?? [];
    const targetDay = planDays.find(d => d.day_number === targetDayNumber);
    if (!targetDay) return;

    setMoving(true);
    try {
      const [sourceRes, targetRes] = await Promise.all([
        supabase
          .from('workout_days')
          .update({ workout_id: targetDay.workout_id ?? null, is_rest_day: targetDay.is_rest_day })
          .eq('id', moveModalDay.id),
        supabase
          .from('workout_days')
          .update({ workout_id: moveModalDay.workout_id ?? null, is_rest_day: moveModalDay.is_rest_day })
          .eq('id', targetDay.id),
      ]);
      if (sourceRes.error) throw sourceRes.error;
      if (targetRes.error) throw targetRes.error;

      setMoveModalDay(null);
      setMoveModalPlan(null);
      await fetchData();
    } catch (err: any) {
      console.error('❌ Error moving workout day:', err);
      Alert.alert('Грешка', toUserMessage(err, 'Преместувањето не успеа.'));
    } finally {
      setMoving(false);
    }
  };

  const handleAssignMealPlan = () => {
    if (!selectedMealPlanId) return;

    Alert.alert(
      'Додели план за исхрана?',
      'Клиентот ќе го гледа овој план во делот Исхрана. Ако веќе има доделен план, тој ќе биде заменет.',
      [
        { text: 'Откажи', style: 'cancel' },
        {
          text: 'Додели',
          onPress: async () => {
            try {
              setAssigningMeal(true);
              const result = await assignMealPlan(selectedMealPlanId, clientId);
              if (!result.success) throw new Error(result.error || 'Не успеа доделувањето на планот.');
              setSelectedMealPlanId(null);
              await fetchData();
            } catch (err: any) {
              console.error('❌ Error assigning meal plan:', err);
              Alert.alert('Грешка', toUserMessage(err, 'Не успеа доделувањето на планот.'));
              // assign() may have deactivated the old assignment before the
              // insert failed · refetch so the screen reflects the real DB
              // state instead of keeping the old plan on display.
              await fetchData();
            } finally {
              setAssigningMeal(false);
            }
          },
        },
      ]
    );
  };

  const handleUnassignMealPlan = () => {
    Alert.alert(
      'Отстрани план за исхрана?',
      'Клиентот повеќе нема да го гледа овој план во делот Исхрана.',
      [
        { text: 'Откажи', style: 'cancel' },
        {
          text: 'Отстрани',
          style: 'destructive',
          onPress: async () => {
            try {
              setUnassigningMeal(true);
              const result = await unassignMealPlan(clientId);
              if (!result.success) throw new Error('Не успеа отстранувањето на планот.');
              await fetchData();
            } catch (err: any) {
              console.error('❌ Error unassigning meal plan:', err);
              Alert.alert('Грешка', toUserMessage(err, 'Не успеа отстранувањето на планот.'));
            } finally {
              setUnassigningMeal(false);
            }
          },
        },
      ]
    );
  };

  const handleMessageClient = async () => {
    if (!user) return;

    try {
      setStartingChat(true);

      const { data: existingConversation, error: findError } = await supabase
        .from('conversations')
        .select('id')
        .eq('user_id', clientId)
        .maybeSingle();

      if (findError) throw findError;

      let conversationId = existingConversation?.id;

      if (!conversationId) {
        const { data: newConversation, error: createError } = await supabase
          .from('conversations')
          .insert({ user_id: clientId, trainer_id: user.id })
          .select('id')
          .single();

        if (createError) throw createError;
        conversationId = newConversation.id;
      }

      const navigate = navigation.navigate as unknown as (routeName: string, params?: object) => void;
      navigate('Chat', { conversationId, title: clientName });
    } catch (err: any) {
      console.error('❌ Error starting conversation:', err);
      Alert.alert('Грешка', toUserMessage(err, 'Не успеа отворањето на разговорот.'));
    } finally {
      setStartingChat(false);
    }
  };

  const latestEntry = progressEntries[0] || null;
  const previousEntry = progressEntries[1] || null;
  const weightDelta = latestEntry && previousEntry ? latestEntry.weight_kg - previousEntry.weight_kg : null;

  // progressEntries is fetched newest-first; the chart needs ascending order.
  const weightPoints = useMemo<TrendPoint[]>(
    () => [...progressEntries].reverse().map(entry => ({ date: entry.date, value: entry.weight_kg })),
    [progressEntries]
  );

  const sortedPrs = useMemo(
    () => [...prs].sort((a, b) => new Date(b.achieved_at).getTime() - new Date(a.achieved_at).getTime()),
    [prs]
  );

  const toggleLogExpanded = (logId: string) => {
    hapticSelect();
    setExpandedLogId(prev => (prev === logId ? null : logId));
  };

  const selectedDayEntries = useMemo(
    () => nutritionEntries.filter(e => e.eaten_at === selectedNutritionDate),
    [nutritionEntries, selectedNutritionDate]
  );

  const selectedDayTotals = useMemo(
    () =>
      selectedDayEntries.reduce(
        (acc, e) => ({
          kcal: acc.kcal + (e.calories || 0),
          protein: acc.protein + (e.protein_g || 0),
          carbs: acc.carbs + (e.carbs_g || 0),
          fat: acc.fat + (e.fat_g || 0),
        }),
        { kcal: 0, protein: 0, carbs: 0, fat: 0 }
      ),
    [selectedDayEntries]
  );

  const renderPhotoItem = useCallback(
    ({ item: photo }: { item: (typeof photos)[number] }) => (
      <View style={styles.photoCard}>
        <Image source={{ uri: photo.photo_url }} style={styles.photoImage} />
        <View style={styles.photoOverlay} />
        <View style={styles.photoLabelWrap}>
          <Text style={styles.photoLabel}>
            {PHOTO_TYPE_LABELS_MK[photo.photo_type] || photo.photo_type}
          </Text>
          <Text style={styles.photoDate}>{formatDateMK(photo.taken_at)}</Text>
        </View>
      </View>
    ),
    [styles]
  );

  return (
    <ScreenContainer loading={loading} error={error} onRetry={fetchData} hasDock={false}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={8} style={styles.backButton}>
          <ArrowLeft size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.header} numberOfLines={1}>{clientName}</Text>
        <TouchableOpacity
          style={styles.messageButton}
          onPress={handleMessageClient}
          activeOpacity={0.8}
          disabled={startingChat}
        >
          <MessageCircle size={16} color={colors.background} />
          <Text style={styles.messageButtonText}>Прати порака</Text>
        </TouchableOpacity>
      </View>

      {/* Currently assigned programs · a client can have several at once */}
      {currentPlans.length === 0 ? (
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <CalendarDays size={18} color={colors.primary} />
            <Text style={styles.cardTitle}>Програми</Text>
          </View>
          <Text style={styles.planEmpty}>Нема доделен план</Text>
        </View>
      ) : (
        currentPlans.map(plan => (
          <PlanCard
            key={plan.id}
            plan={plan}
            colors={colors}
            styles={styles}
            removing={removingPlanId === plan.id}
            onOpenMove={(p, day) => {
              setMoveModalPlan(p);
              setMoveModalDay(day);
            }}
            onRemove={handleRemoveProgram}
            onSaved={fetchData}
          />
        ))
      )}

      {/* Assign program */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <ClipboardList size={18} color={colors.primary} />
          <Text style={styles.cardTitle}>Додели програма</Text>
        </View>

        {programs.length === 0 ? (
          <Text style={styles.planEmpty}>Нема достапни програми</Text>
        ) : (
          <View style={styles.programList}>
            {programs.map(program => {
              const isSelected = program.id === selectedProgramId;
              return (
                <TouchableOpacity
                  key={program.id}
                  style={[styles.programRow, isSelected && styles.programRowSelected]}
                  onPress={() => setSelectedProgramId(program.id)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.programName, isSelected && styles.programNameSelected]}>
                    {program.name}
                  </Text>
                  <Text style={styles.programMeta}>
                    {program.duration_weeks} нед. • {program.days_per_week}x неделно
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <Button
          title="Додели план"
          onPress={handleAssignProgram}
          variant="primary"
          disabled={!selectedProgramId}
          loading={assigning}
          fullWidth
          style={styles.assignButton}
        />
      </View>

      {/* Meal plan assignment */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Utensils size={18} color={colors.primary} />
          <Text style={styles.cardTitle}>План за исхрана</Text>
        </View>

        {mealAssignment ? (
          <>
            <Text style={styles.planName}>{mealAssignment.meal_plan?.name || 'План'}</Text>
            {mealCompliance && (
              <Text style={styles.planNote}>
                Оваа недела: {mealCompliance.eaten}/{mealCompliance.planned} оброци
              </Text>
            )}
            <Button
              title="Отстрани"
              onPress={handleUnassignMealPlan}
              variant="outline"
              loading={unassigningMeal}
              fullWidth
              style={styles.assignButton}
            />
          </>
        ) : (
          <>
            <Text style={styles.planEmpty}>Нема доделен план</Text>

            {mealPlans.length === 0 ? (
              <Text style={styles.planEmpty}>Нема достапни планови за исхрана</Text>
            ) : (
              <View style={styles.programList}>
                {mealPlans.map(mealPlan => {
                  const isSelected = mealPlan.id === selectedMealPlanId;
                  return (
                    <TouchableOpacity
                      key={mealPlan.id}
                      style={[styles.programRow, isSelected && styles.programRowSelected]}
                      onPress={() => setSelectedMealPlanId(mealPlan.id)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.programName, isSelected && styles.programNameSelected]}>
                        {mealPlan.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <Button
              title="Додели план за исхрана"
              onPress={handleAssignMealPlan}
              variant="primary"
              disabled={!selectedMealPlanId}
              loading={assigningMeal}
              fullWidth
              style={styles.assignButton}
            />
          </>
        )}
      </View>

      {/* Исхрана · нутритивен дневник */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Apple size={18} color={colors.primary} />
          <Text style={styles.cardTitle}>Исхрана</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.nutritionDayRow}
        >
          {last7Dates.map(date => {
            const dateStr = localDateString(date);
            const isActive = dateStr === selectedNutritionDate;
            return (
              <DatePill
                key={dateStr}
                date={date}
                active={isActive}
                onPress={() => setSelectedNutritionDate(dateStr)}
              />
            );
          })}
        </ScrollView>

        {selectedDayEntries.length === 0 ? (
          <EmptyState title="Нема запишана исхрана за овој ден." />
        ) : (
          <>
            <View style={styles.nutritionTotalsRow}>
              <Text style={styles.nutritionTotalsKcal}>
                {Math.round(selectedDayTotals.kcal)}
                <Text style={styles.nutritionTotalsKcalUnit}> кал</Text>
              </Text>
              <Text style={styles.nutritionTotalsMacros}>
                П {Math.round(selectedDayTotals.protein)} г · Ј {Math.round(selectedDayTotals.carbs)} г · М{' '}
                {Math.round(selectedDayTotals.fat)} г
              </Text>
            </View>

            <View style={styles.nutritionEntriesList}>
              {selectedDayEntries.map(entry => (
                <FoodListCard key={entry.id} title={entry.name} macros={macroLine(entry)} />
              ))}
            </View>
          </>
        )}
      </View>


      {/* Recent workouts */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Dumbbell size={18} color={colors.primary} />
          <Text style={styles.cardTitle}>Последни тренинзи</Text>
        </View>
        {recentLogs.length === 0 ? (
          <Text style={styles.planEmpty}>Нема тренинзи</Text>
        ) : (
          <View style={styles.logsList}>
            {recentLogs.map((log, index) => {
              const isExpanded = expandedLogId === log.id;
              return (
                <View key={log.id}>
                  <TouchableOpacity
                    style={styles.logRow}
                    onPress={() => toggleLogExpanded(log.id)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isExpanded }}
                    accessibilityLabel={`${log.workoutName}, ${format(new Date(log.completedAt), 'd MMMM', { locale: mk })}`}
                  >
                    <View style={styles.logInfo}>
                      <Text style={styles.logName} numberOfLines={1}>
                        {log.workoutName}
                      </Text>
                      <Text style={styles.logDate}>
                        {format(new Date(log.completedAt), 'd MMMM', { locale: mk })}
                      </Text>
                    </View>
                    <View style={styles.logRowRight}>
                      <Text style={styles.logWeight}>{log.setsCount} сетови</Text>
                      {isExpanded ? (
                        <ChevronUp size={16} color={colors.textMuted} />
                      ) : (
                        <ChevronDown size={16} color={colors.textMuted} />
                      )}
                    </View>
                  </TouchableOpacity>

                  {isExpanded && (
                    <View style={styles.logDetail}>
                      {log.exercises.length === 0 ? (
                        <Text style={styles.logDetailEmpty}>Нема запишани вежби.</Text>
                      ) : (
                        log.exercises.map((exercise, exIndex) => (
                          <View key={`${log.id}-${exIndex}`} style={styles.exerciseBlock}>
                            <Text style={styles.exerciseName} numberOfLines={1}>
                              {exercise.name}
                            </Text>
                            <Text style={styles.setsLine}>
                              {exercise.sets.length === 0
                                ? 'Нема сетови'
                                : exercise.sets
                                    .map(s => `${formatKgMK(s.weight_kg || 0)} × ${s.reps || 0}`)
                                    .join(' · ')}
                            </Text>
                          </View>
                        ))
                      )}
                    </View>
                  )}

                  {index < recentLogs.length - 1 && <View style={styles.divider} />}
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Напредок */}
      <Text style={styles.sectionHeading}>Напредок</Text>

      {/* Тежина */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Scale size={18} color={colors.primary} />
          <Text style={styles.cardTitle}>Тежина</Text>
        </View>
        {latestEntry ? (
          <>
            <TrendLineChart points={weightPoints} unit="кг" />
            <Text style={styles.weightText}>
              {formatWeight(latestEntry.weight_kg)} кг
              {weightDelta !== null
                ? ` • ${weightDelta > 0 ? '+' : ''}${formatWeight(weightDelta)} кг`
                : ''}
            </Text>
          </>
        ) : (
          <Text style={styles.planEmpty}>Нема мерења на тежина</Text>
        )}
      </View>

      {/* Мерења */}
      <MeasurementsCard userId={clientId} readOnly />

      {/* Фотографии */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRowBetween}>
          <View style={styles.cardHeaderLeft}>
            <Camera size={18} color={colors.primary} />
            <Text style={styles.cardTitle}>Фотографии</Text>
          </View>
          <TouchableOpacity
            onPress={() => (navigation as any).navigate('ProgressPhotos', { userId: clientId })}
            hitSlop={8}
            accessibilityLabel="Отвори ги сите фотографии"
          >
            <Text style={styles.openLinkText}>Отвори</Text>
          </TouchableOpacity>
        </View>

        {photosLoading ? (
          <ActivityIndicator size="small" color={colors.primary} style={styles.photosLoading} />
        ) : photos.length === 0 ? (
          <Text style={styles.planEmpty}>Нема фотографии</Text>
        ) : (
          <FlatList
            data={photos.slice(0, 12)}
            keyExtractor={p => p.id}
            renderItem={renderPhotoItem}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.photosRow}
          />
        )}
      </View>

      {/* Рекорди */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Trophy size={18} color={colors.primary} />
          <Text style={styles.cardTitle}>Рекорди</Text>
        </View>

        {prsLoading ? (
          <ActivityIndicator size="small" color={colors.primary} style={styles.photosLoading} />
        ) : sortedPrs.length === 0 ? (
          <Text style={styles.planEmpty}>Нема рекорди</Text>
        ) : (
          <View style={styles.logsList}>
            {sortedPrs.map((pr, index) => (
              <View key={pr.exercise_id}>
                <View style={styles.prRow}>
                  <View style={styles.prRowLeft}>
                    <Text style={styles.prExerciseName} numberOfLines={1}>
                      {pr.exercise_name}
                    </Text>
                    <Text style={styles.prDate}>{formatDateMK(pr.achieved_at)}</Text>
                  </View>
                  <Text style={styles.prValue}>
                    {pr.best_weight_kg} кг × {pr.best_reps}
                  </Text>
                </View>
                {index < sortedPrs.length - 1 && <View style={styles.divider} />}
              </View>
            ))}
          </View>
        )}
      </View>

      <Modal
        visible={moveModalDay != null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setMoveModalDay(null);
          setMoveModalPlan(null);
        }}
      >
        <View style={styles.moveOverlay}>
          <View style={styles.moveSheet}>
            <Text style={styles.moveTitle}>Премести на друг ден</Text>
            <Text style={styles.moveSubtitle}>
              {moveModalDay?.is_rest_day
                ? `Одмор на ${moveModalDay ? DAYS_OF_WEEK_MK[moveModalDay.day_number - 1] : ''}`
                : `${moveModalDay?.workout?.name ?? 'Тренингот'} моментално е на ${
                    moveModalDay ? DAYS_OF_WEEK_MK[moveModalDay.day_number - 1] : ''
                  }.`}
            </Text>
            <View style={styles.moveList}>
              {(moveModalPlan?.workout_days ?? [])
                .filter(d => d.day_number !== moveModalDay?.day_number)
                .sort((a, b) => a.day_number - b.day_number)
                .map((d, index, arr) => (
                  <TouchableOpacity
                    key={d.day_number}
                    style={[styles.moveRow, index === arr.length - 1 && styles.moveRowLast]}
                    activeOpacity={0.7}
                    disabled={moving}
                    onPress={() => handleMoveWorkout(d.day_number)}
                  >
                    <Text style={styles.moveRowDay}>{DAYS_OF_WEEK_MK[d.day_number - 1]}</Text>
                    <Text
                      style={[styles.moveRowStatus, !d.is_rest_day && styles.moveRowStatusBusy]}
                    >
                      {d.is_rest_day ? 'Одмор · слободно' : `Замени со „${d.workout?.name ?? 'тренинг'}“`}
                    </Text>
                  </TouchableOpacity>
                ))}
            </View>
            <TouchableOpacity
              style={styles.moveCancel}
              onPress={() => {
                setMoveModalDay(null);
                setMoveModalPlan(null);
              }}
              disabled={moving}
            >
              <Text style={styles.moveCancelText}>{moving ? '…' : 'Откажи'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
};

const TrainerClientDetailScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <TrainerClientDetailContent />
  </ScreenErrorBoundary>
);

export default TrainerClientDetailScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  backButton: {
    marginRight: 10,
    padding: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: SPACING.md,
  },
  header: {
    fontSize: FONTS.sizes.xl,
    fontFamily: FONTS.heading,
    color: c.text,
    flexShrink: 1,
  },
  messageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: c.primary,
    borderRadius: 9999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  messageButtonText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.background,
  },
  card: {
    padding: SPACING.md,
    borderRadius: 12,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    marginBottom: SPACING.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: 12,
  },
  cardHeaderRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  cardTitle: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  sectionHeading: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
    marginBottom: 12,
  },
  openLinkText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
  },
  planName: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.headingMedium,
    color: c.primary,
    marginBottom: 6,
  },
  planNote: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textSecondary,
    lineHeight: 20,
  },
  planEmpty: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  dayGridRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  dayCell: {
    flexBasis: '13%',
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  dayCellActive: {
    backgroundColor: c.primaryTint,
    borderColor: c.primaryTintBorder,
  },
  dayCellLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.textMuted,
    marginBottom: 2,
  },
  dayCellValue: {
    fontSize: 10,
    fontFamily: FONTS.bodyMedium,
    color: c.text,
    textAlign: 'center',
  },
  dayGridHint: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 8,
  },
  moveOverlay: {
    flex: 1,
    backgroundColor: c.scrim,
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  moveSheet: {
    backgroundColor: c.surfaceOpaque,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: c.border,
    padding: SPACING.xl,
  },
  moveTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginBottom: SPACING.xs,
  },
  moveSubtitle: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    lineHeight: 20,
    marginBottom: SPACING.md,
  },
  moveList: {
    borderRadius: 12,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
    marginBottom: SPACING.md,
  },
  moveRow: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  moveRowLast: {
    borderBottomWidth: 0,
  },
  moveRowDay: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    marginBottom: 2,
  },
  moveRowStatus: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  moveRowStatusBusy: {
    color: c.primary,
  },
  moveCancel: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: c.border,
  },
  moveCancelText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  programList: {
    marginBottom: 12,
    gap: SPACING.sm,
  },
  programRow: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  programRowSelected: {
    borderColor: c.primary,
    backgroundColor: c.primaryTint,
  },
  programName: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.text,
    marginBottom: 2,
  },
  programNameSelected: {
    color: c.primaryLight,
  },
  programMeta: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  assignButton: {
    borderRadius: 9999,
  },
  noteInput: {
    marginBottom: SPACING.sm,
  },
  weightText: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.headingMedium,
    color: c.text,
    marginTop: SPACING.sm,
  },
  logsList: {
    gap: 0,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  logInfo: {
    flex: 1,
    marginRight: 12,
  },
  logName: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.text,
    marginBottom: 2,
  },
  logDate: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  logWeight: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.headingMedium,
    color: c.primary,
  },
  logRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logDetail: {
    paddingBottom: 12,
    gap: SPACING.sm,
  },
  logDetailEmpty: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  exerciseBlock: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  exerciseName: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.text,
    marginBottom: 2,
  },
  setsLine: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
  },
  nutritionDayRow: {
    gap: 0,
    paddingBottom: SPACING.md,
  },
  nutritionTotalsRow: {
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  nutritionTotalsKcal: {
    fontSize: FONTS.sizes.xxl,
    fontFamily: FONTS.headingBold,
    color: c.primary,
    fontVariant: ['tabular-nums'],
  },
  nutritionTotalsKcalUnit: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  nutritionTotalsMacros: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.textSecondary,
    marginTop: SPACING.xs,
    fontVariant: ['tabular-nums'],
  },
  nutritionEntriesList: {
    gap: SPACING.xs,
  },
  photosLoading: {
    marginVertical: 12,
  },
  photosRow: {
    paddingBottom: SPACING.xs,
  },
  photoCard: {
    width: 120,
    height: 176,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: c.surfaceHigh,
    marginRight: 10,
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  photoOverlay: {
    ...StyleSheet.absoluteFillObject,
    top: '50%',
    backgroundColor: c.scrim,
  },
  photoLabelWrap: {
    position: 'absolute',
    left: 10,
    bottom: 10,
  },
  photoLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.text,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  photoDate: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
    marginTop: 2,
  },
  prRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  prRowLeft: {
    flex: 1,
    marginRight: 12,
  },
  prExerciseName: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.text,
    marginBottom: 2,
  },
  prDate: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.body,
    color: c.textMuted,
  },
  prValue: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.headingMedium,
    color: c.primary,
  },
});
