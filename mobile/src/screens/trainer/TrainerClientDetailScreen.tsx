/**
 * TrainerClientDetailScreen
 *
 * Trainer-only screen for a single client: view/assign the current week's
 * plan, leave a weekly coach note, and review the client's progress
 * (weight trend, body measurements, progress photos, PRs) — all read-only.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, ActivityIndicator } from 'react-native';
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
  Camera,
  Trophy,
} from 'lucide-react-native';
import { startOfWeek, endOfWeek, format } from 'date-fns';
import { mk } from 'date-fns/locale';
import { ScreenContainer, ScreenErrorBoundary, TrendLineChart, TrendPoint } from '../../components/ui';
import { MeasurementsCard } from '../../components/progress/MeasurementsCard';
import { Button, Input } from '../../components/common';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { useMealPlanBuilder } from '../../hooks/useMealPlanBuilder';
import { useProgressPhotos } from '../../hooks/useProgressPhotos';
import { usePrs } from '../../hooks/useExerciseHistory';
import { formatDateMK } from '../../utils/formatters';
import { FONTS, SPACING, DAYS_OF_WEEK_MK, PHOTO_TYPE_LABELS_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { Program, ProgressEntry, Workout, SetData } from '../../types/database';

type TrainerClientDetailParams = {
  TrainerClientDetail: { clientId: string; clientName: string };
};

type TrainerClientDetailRouteProp = RouteProp<TrainerClientDetailParams, 'TrainerClientDetail'>;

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
}

const WORKOUT_DAY_NUMBERS = [1, 3, 5]; // Пон / Сре / Пет

const formatWeight = (value: number): string => {
  return value.toFixed(1).replace('.', ',');
};

interface RecentLogRow {
  id: string;
  completedAt: string;
  workoutName: string;
  totalKg: number;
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

  const [currentPlan, setCurrentPlan] = useState<WeeklyPlanRow | null>(null);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);

  const [mealAssignment, setMealAssignment] = useState<MealPlanAssignmentRow | null>(null);
  const [mealCompliance, setMealCompliance] = useState<{ eaten: number; planned: number } | null>(null);
  const [selectedMealPlanId, setSelectedMealPlanId] = useState<string | null>(null);
  const [assigningMeal, setAssigningMeal] = useState(false);
  const [unassigningMeal, setUnassigningMeal] = useState(false);

  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [progressEntries, setProgressEntries] = useState<ProgressEntry[]>([]);
  const [recentLogs, setRecentLogs] = useState<RecentLogRow[]>([]);
  const [startingChat, setStartingChat] = useState(false);

  const weekStart = useMemo(() => startOfWeek(new Date(), { weekStartsOn: 1 }), []);
  const weekEnd = useMemo(() => endOfWeek(new Date(), { weekStartsOn: 1 }), []);
  const weekStartStr = useMemo(() => weekStart.toISOString().split('T')[0], [weekStart]);
  const weekEndStr = useMemo(() => weekEnd.toISOString().split('T')[0], [weekEnd]);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [planResult, programsResult, progressResult, mealAssignmentResult, mealComplianceResult] =
        await Promise.all([
          supabase
            .from('weekly_plans')
            .select('*, program:programs(name)')
            .eq('user_id', clientId)
            .eq('start_date', weekStartStr)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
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

      const plan = (planResult.data as WeeklyPlanRow | null) || null;
      setCurrentPlan(plan);
      setNoteText(plan?.coach_notes || '');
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
          .select('workout_log_id, sets_completed')
          .in('workout_log_id', logIds);

        if (logExercisesError) throw logExercisesError;

        const totalsByLog: Record<string, number> = {};
        (logExercises || []).forEach((row: { workout_log_id: string; sets_completed: SetData[] }) => {
          const sets = row.sets_completed || [];
          const total = sets.reduce((sum, set) => sum + (set.weight_kg || 0) * (set.reps || 0), 0);
          totalsByLog[row.workout_log_id] = (totalsByLog[row.workout_log_id] || 0) + total;
        });

        setRecentLogs(
          logRows.map(row => ({
            id: row.id,
            completedAt: row.completed_at,
            workoutName: row.workout?.name || 'Тренинг',
            totalKg: totalsByLog[row.id] || 0,
          }))
        );
      } else {
        setRecentLogs([]);
      }
    } catch (err: any) {
      console.error('❌ Error fetching client detail:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [clientId, weekStartStr]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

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

      const { data: newPlan, error: planError } = await supabase
        .from('weekly_plans')
        .insert({
          user_id: clientId,
          program_id: programId,
          week_number: 1,
          start_date: weekStartStr,
          end_date: weekEndStr,
          assigned_by: user.id,
        })
        .select()
        .single();

      if (planError) throw planError;

      const workoutDayRows = Array.from({ length: 7 }, (_, index) => {
        const dayNumber = index + 1;
        const dayName = DAYS_OF_WEEK_MK[index];
        const slotIndex = WORKOUT_DAY_NUMBERS.indexOf(dayNumber);
        const hasWorkoutSlot = slotIndex !== -1 && workoutList.length > 0;
        const workoutId = hasWorkoutSlot ? workoutList[slotIndex % workoutList.length].id : null;

        return {
          weekly_plan_id: newPlan.id,
          day_number: dayNumber,
          day_name: dayName,
          workout_id: workoutId,
          is_rest_day: !workoutId,
        };
      });

      const { error: daysError } = await supabase.from('workout_days').insert(workoutDayRows);
      if (daysError) throw daysError;

      Alert.alert('Успешно', 'Програмата е доделена за оваа недела.');
      setSelectedProgramId(null);
      await fetchData();
    } catch (err: any) {
      console.error('❌ Error assigning program:', err);
      Alert.alert('Грешка', err.message || 'Не успеа доделувањето на програмата.');
    } finally {
      setAssigning(false);
    }
  };

  const handleAssignProgram = () => {
    if (!selectedProgramId) return;

    if (currentPlan) {
      Alert.alert('Замени постоечки план?', 'Клиентот веќе има доделен план за оваа недела.', [
        { text: 'Откажи', style: 'cancel' },
        {
          text: 'Замени',
          style: 'destructive',
          onPress: async () => {
            try {
              setAssigning(true);
              const { error: deleteError } = await supabase
                .from('weekly_plans')
                .delete()
                .eq('id', currentPlan.id);
              if (deleteError) throw deleteError;
              await createPlanForProgram(selectedProgramId);
            } catch (err: any) {
              console.error('❌ Error replacing plan:', err);
              Alert.alert('Грешка', err.message || 'Не успеа бришењето на постојниот план.');
              setAssigning(false);
            }
          },
        },
      ]);
    } else {
      createPlanForProgram(selectedProgramId);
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
              Alert.alert('Грешка', err.message || 'Не успеа доделувањето на планот.');
              // assign() may have deactivated the old assignment before the
              // insert failed — refetch so the screen reflects the real DB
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
              Alert.alert('Грешка', err.message || 'Не успеа отстранувањето на планот.');
            } finally {
              setUnassigningMeal(false);
            }
          },
        },
      ]
    );
  };

  const handleSaveNote = async () => {
    if (!currentPlan) return;

    try {
      setSavingNote(true);
      const { error: updateError } = await supabase
        .from('weekly_plans')
        .update({ coach_notes: noteText })
        .eq('id', currentPlan.id);

      if (updateError) throw updateError;

      Alert.alert('Успешно', 'Забелешката е зачувана.');
      await fetchData();
    } catch (err: any) {
      console.error('❌ Error saving note:', err);
      Alert.alert('Грешка', err.message || 'Не успеа зачувувањето на забелешката.');
    } finally {
      setSavingNote(false);
    }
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
      Alert.alert('Грешка', err.message || 'Не успеа отворањето на разговорот.');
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

      {/* Current week plan status */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <CalendarDays size={18} color={colors.primary} />
          <Text style={styles.cardTitle}>План за оваа недела</Text>
        </View>
        {currentPlan ? (
          <>
            <Text style={styles.planName}>{currentPlan.program?.name || 'Програма'}</Text>
            {currentPlan.coach_notes ? (
              <Text style={styles.planNote}>{currentPlan.coach_notes}</Text>
            ) : null}
          </>
        ) : (
          <Text style={styles.planEmpty}>Нема доделен план</Text>
        )}
      </View>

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
          title="Додели за оваа недела"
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

      {/* Weekly coach note */}
      {currentPlan && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Забелешка за неделата</Text>
          <Input
            value={noteText}
            onChangeText={setNoteText}
            placeholder="Внесете забелешка за клиентот..."
            multiline
            numberOfLines={4}
            containerStyle={styles.noteInput}
          />
          <Button
            title="Зачувај забелешка"
            onPress={handleSaveNote}
            variant="primary"
            loading={savingNote}
            fullWidth
          />
        </View>
      )}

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
            {recentLogs.map((log, index) => (
              <View key={log.id}>
                <View style={styles.logRow}>
                  <View style={styles.logInfo}>
                    <Text style={styles.logName} numberOfLines={1}>
                      {log.workoutName}
                    </Text>
                    <Text style={styles.logDate}>
                      {format(new Date(log.completedAt), 'd MMMM', { locale: mk })}
                    </Text>
                  </View>
                  <Text style={styles.logWeight}>{Math.round(log.totalKg)} кг</Text>
                </View>
                {index < recentLogs.length - 1 && <View style={styles.divider} />}
              </View>
            ))}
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
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photosRow}>
            {photos.slice(0, 12).map(photo => (
              <View key={photo.id} style={styles.photoCard}>
                <Image source={{ uri: photo.photo_url }} style={styles.photoImage} />
                <View style={styles.photoOverlay} />
                <View style={styles.photoLabelWrap}>
                  <Text style={styles.photoLabel}>
                    {PHOTO_TYPE_LABELS_MK[photo.photo_type] || photo.photo_type}
                  </Text>
                  <Text style={styles.photoDate}>{formatDateMK(photo.taken_at)}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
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
    fontSize: FONTS.sizes.xxl,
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
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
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
  divider: {
    height: 1,
    backgroundColor: c.border,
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
    backgroundColor: 'rgba(0,0,0,0.55)',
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
