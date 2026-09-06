/**
 * ProgramScreen (Weekly Plan)
 *
 * Restyled to the Dragon dark/glass theme.
 * Day selector + selected-day detail (rest day / workout summary,
 * trainer note, exercise list, start-workout CTA).
 */

import React, { useMemo, useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, RefreshControl, Modal,
} from 'react-native';
import { Image } from 'expo-image';
import { useNavigation } from '@react-navigation/native';
import { useFocusRefetch } from '../../hooks/useFocusRefetch';
import { StackNavigationProp } from '@react-navigation/stack';
import { Clock, Dumbbell, Brain, ChevronRight, ChevronLeft, ArrowRightLeft } from 'lucide-react-native';
import { startOfWeek, addWeeks, addDays, format } from 'date-fns';
import { mk } from 'date-fns/locale';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import { Avatar, Button, useToast } from '../../components/common';
import { useWeeklyPlan } from '../../hooks/useWeeklyPlan';
import { supabase } from '../../services/supabase';
import { FONTS, SPACING, DAYS_OF_WEEK_MK, DAYS_OF_WEEK_SHORT_MK } from '../../utils/constants';
import { formatKgMK } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { RootStackParamList } from '../../navigation/types';
import type { WorkoutDayWithWorkout, WorkoutExercise } from '../../types/database';
import { toUserMessage } from '../../utils/errors';

type NavigationProp = StackNavigationProp<RootStackParamList>;

const MIN_WEEK_OFFSET = -8;
const MAX_WEEK_OFFSET = 12;

const ProgramContent: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [weekOffset, setWeekOffset] = useState(0);
  const { weeklyPlans, loading, error, refetch } = useWeeklyPlan(weekOffset);
  /** Which of the client's concurrently-assigned programs is showing ·
   * defaults to the first one, reset whenever the set of plans changes
   * (new week, or the previously-selected plan is no longer present). */
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  useEffect(() => {
    if (weeklyPlans.length === 0) {
      setSelectedPlanId(null);
      return;
    }
    if (!weeklyPlans.some(p => p.id === selectedPlanId)) {
      setSelectedPlanId(weeklyPlans[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weeklyPlans]);
  const weeklyPlan = weeklyPlans.find(p => p.id === selectedPlanId) ?? weeklyPlans[0] ?? null;
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const handlePullRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try { await Promise.all([refetch()]); } finally { setRefreshing(false); }
  }, [refetch]);

  // Refetch whenever this screen regains focus · useWeeklyPlan only fetches
  // on mount/user change, so without this a plan a coach just assigned (or
  // removed) while the client was elsewhere in the app would stay invisible
  // here until a manual pull-to-refresh.
  useFocusRefetch(refetch);

  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(() => {
    const today = new Date().getDay();
    return today === 0 ? 7 : today;
  });

  const days: WorkoutDayWithWorkout[] = weeklyPlan?.workout_days || [];

  const weekStart = useMemo(
    () => startOfWeek(addWeeks(new Date(), weekOffset), { weekStartsOn: 1 }),
    [weekOffset]
  );
  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);
  const weekLabel = useMemo(() => {
    if (weekOffset === 0) return 'Оваа недела';
    return `${format(weekStart, 'dd.MM', { locale: mk })} – ${format(weekEnd, 'dd.MM', {
      locale: mk,
    })}`;
  }, [weekOffset, weekStart, weekEnd]);

  const handlePrevWeek = () => {
    setWeekOffset(offset => Math.max(MIN_WEEK_OFFSET, offset - 1));
  };

  const handleNextWeek = () => {
    setWeekOffset(offset => Math.min(MAX_WEEK_OFFSET, offset + 1));
  };

  useEffect(() => {
    if (!days.length) return;
    if (!days.some(day => day.day_number === selectedDayNumber)) {
      setSelectedDayNumber(days[0].day_number);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weeklyPlan]);

  const selectedDay = useMemo(
    () => days.find(day => day.day_number === selectedDayNumber) || null,
    [days, selectedDayNumber]
  );

  const workout = selectedDay?.workout;
  const exercises = workout?.workout_exercises || [];
  const hasTrainerNote = Boolean(weeklyPlan?.coach_notes && weeklyPlan.coach_notes.trim().length > 0);

  const handleStartWorkout = () => {
    if (workout) {
      navigation.navigate('WorkoutExecution', { workoutId: workout.id });
    }
  };

  /**
   * Move the selected day's workout onto another day of the same week
   * (e.g. couldn't train Thursday · move it to Friday instead). Swaps the
   * two workout_days rows' content rather than reassigning day_number, so
   * a target day that already has a workout trades places instead of
   * losing it.
   */
  const handleMoveWorkout = async (targetDayNumber: number) => {
    if (!selectedDay || moving) return;
    const targetDay = days.find(d => d.day_number === targetDayNumber);
    if (!targetDay) return;

    setMoving(true);
    try {
      const [sourceRes, targetRes] = await Promise.all([
        supabase
          .from('workout_days')
          .update({ workout_id: targetDay.workout_id ?? null, is_rest_day: targetDay.is_rest_day })
          .eq('id', selectedDay.id),
        supabase
          .from('workout_days')
          .update({ workout_id: selectedDay.workout_id ?? null, is_rest_day: selectedDay.is_rest_day })
          .eq('id', targetDay.id),
      ]);
      if (sourceRes.error) throw sourceRes.error;
      if (targetRes.error) throw targetRes.error;

      setMoveModalOpen(false);
      setSelectedDayNumber(targetDayNumber);
      await refetch();
      toast.success(
        targetDay.is_rest_day
          ? `Тренингот е преместен на ${DAYS_OF_WEEK_MK[targetDayNumber - 1]}.`
          : `Деновите се заменија · „${targetDay.workout?.name ?? 'тренинг'}“ сега е на ${
              DAYS_OF_WEEK_MK[selectedDay.day_number - 1]
            }.`
      );
    } catch (err: any) {
      toast.error(toUserMessage(err, 'Преместувањето не успеа.'));
    } finally {
      setMoving(false);
    }
  };

  return (
    <ScreenContainer loading={loading} error={error || null} onRetry={refetch} withHeader
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handlePullRefresh} tintColor={colors.primary} />}
    >
      <Text style={styles.header}>План</Text>

      <View style={styles.weekNavRow}>
        <TouchableOpacity
          style={styles.weekNavButton}
          onPress={handlePrevWeek}
          disabled={weekOffset <= MIN_WEEK_OFFSET}
          activeOpacity={0.8}
        >
          <ChevronLeft
            size={20}
            color={weekOffset <= MIN_WEEK_OFFSET ? colors.textMuted : colors.text}
          />
        </TouchableOpacity>
        <Text style={styles.weekNavLabel}>{weekLabel}</Text>
        <TouchableOpacity
          style={styles.weekNavButton}
          onPress={handleNextWeek}
          disabled={weekOffset >= MAX_WEEK_OFFSET}
          activeOpacity={0.8}
        >
          <ChevronRight
            size={20}
            color={weekOffset >= MAX_WEEK_OFFSET ? colors.textMuted : colors.text}
          />
        </TouchableOpacity>
      </View>

      {weeklyPlans.length > 1 && (
        <View style={styles.planTabRow}>
          {weeklyPlans.map(plan => {
            const isSelected = plan.id === selectedPlanId;
            return (
              <TouchableOpacity
                key={plan.id}
                style={[styles.planTab, isSelected && styles.planTabSelected]}
                onPress={() => setSelectedPlanId(plan.id)}
                activeOpacity={0.8}
              >
                <Text
                  style={[styles.planTabText, isSelected && styles.planTabTextSelected]}
                  numberOfLines={1}
                >
                  {plan.program?.name || 'Програма'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <View style={styles.dayRow}>
        {DAYS_OF_WEEK_SHORT_MK.map((label, index) => {
          const dayNumber = index + 1;
          const dayData = days.find(day => day.day_number === dayNumber);
          const isSelected = dayNumber === selectedDayNumber;
          const isWorkoutDay = Boolean(dayData && !dayData.is_rest_day);

          return (
            <TouchableOpacity
              key={dayNumber}
              style={[styles.dayPill, isSelected && styles.dayPillSelected]}
              onPress={() => setSelectedDayNumber(dayNumber)}
              activeOpacity={0.8}
            >
              <Text style={[styles.dayLabel, isSelected && styles.dayLabelSelected]}>
                {label.toUpperCase()}
              </Text>
              {dayData && (
                <View
                  style={[
                    styles.dayDot,
                    isWorkoutDay ? styles.dayDotWorkout : styles.dayDotRest,
                    isSelected && isWorkoutDay && styles.dayDotSelected,
                  ]}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {!selectedDay ? (
        <View style={styles.restCard}>
          <Text style={styles.restTitle}>Нема закажан тренинг</Text>
          <Text style={styles.restSubtitle}>Контактирајте го тренерот за да ажурира распоред.</Text>
          <Button
            title="Прати порака"
            onPress={() => navigation.navigate('Chat')}
            variant="outline"
            style={styles.contactButton}
          />
        </View>
      ) : selectedDay.is_rest_day ? (
        <View style={styles.restCard}>
          <Text style={styles.restTitle}>Ден за одмор</Text>
          <Text style={styles.restSubtitle}>Искористете го денот за опоравување. Утре продолжуваме силно!</Text>
        </View>
      ) : (
        <>
          <View style={styles.summaryCard}>
            <View style={styles.summaryHeaderRow}>
              <Text style={styles.workoutTitle}>{workout?.name || 'Недефиниран тренинг'}</Text>
              <TouchableOpacity
                style={styles.moveButton}
                onPress={() => setMoveModalOpen(true)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Премести на друг ден"
              >
                <ArrowRightLeft size={14} color={colors.primary} />
                <Text style={styles.moveButtonText}>Премести</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.metaRow}>
              <View style={styles.metaItem}>
                <Clock size={18} color={colors.primary} />
                <Text style={styles.metaText}>
                  {workout?.estimated_duration_minutes ? `${workout.estimated_duration_minutes} мин` : 'Персонализирано'}
                </Text>
              </View>
              <View style={styles.metaItem}>
                <Dumbbell size={18} color={colors.primary} />
                <Text style={styles.metaText}>{exercises.length} вежби</Text>
              </View>
            </View>
          </View>

          {hasTrainerNote && (
            <View style={styles.noteCard}>
              <View style={styles.noteHeader}>
                <Avatar initials="ДЈ" size={32} />
                <View style={styles.noteHeaderText}>
                  <Brain size={16} color={colors.primary} />
                  <Text style={styles.noteLabel}>Забелешка од тренерот</Text>
                </View>
              </View>
              <Text style={styles.noteBody}>{weeklyPlan?.coach_notes}</Text>
            </View>
          )}

          <Text style={styles.listHeading}>Листа на вежби</Text>
          <View style={styles.exerciseList}>
            {exercises.map((we: WorkoutExercise, index: number) => (
              <View key={we.id}>
                <TouchableOpacity
                  style={styles.exerciseRow}
                  activeOpacity={0.7}
                  onPress={() => navigation.navigate('ExerciseDetail', { exerciseId: we.exercise_id })}
                >
                  <View style={styles.exerciseThumbWrapper}>
                    {we.exercise?.thumbnail_url ? (
                      <Image source={{ uri: we.exercise.thumbnail_url }} style={styles.exerciseThumb} />
                    ) : (
                      <View style={[styles.exerciseThumb, styles.exerciseThumbPlaceholder]}>
                        <Dumbbell size={20} color={colors.textMuted} />
                      </View>
                    )}
                  </View>
                  <View style={styles.exerciseInfo}>
                    <Text style={styles.exerciseName}>{we.exercise?.name_mk || 'Вежба'}</Text>
                    {we.set_details && we.set_details.length > 0 ? (
                      <View style={styles.setChipsRow}>
                        {we.set_details.map((sd, setIndex) => (
                          <View key={setIndex} style={styles.setChip}>
                            <Text style={styles.setChipText}>
                              {sd.weight_kg != null ? formatKgMK(sd.weight_kg) : '—'}
                              {sd.reps ? ` × ${sd.reps}` : ''}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text style={styles.exerciseSets}>
                        {we.sets} × {we.reps}
                      </Text>
                    )}
                  </View>
                  <ChevronRight size={20} color={colors.textMuted} />
                </TouchableOpacity>
                {index < exercises.length - 1 && <View style={styles.divider} />}
              </View>
            ))}
          </View>

          <Button
            title="Започни тренинг"
            onPress={handleStartWorkout}
            variant="primary"
            disabled={!workout}
            fullWidth
            style={styles.ctaButton}
          />
        </>
      )}

      <Modal
        visible={moveModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMoveModalOpen(false)}
      >
        <View style={styles.moveOverlay}>
          <View style={styles.moveSheet}>
            <Text style={styles.moveTitle}>Премести на друг ден</Text>
            <Text style={styles.moveSubtitle}>
              {workout?.name || 'Тренингот'} моментално е на{' '}
              {selectedDay ? DAYS_OF_WEEK_MK[selectedDay.day_number - 1] : ''}.
            </Text>
            <View style={styles.moveList}>
              {days
                .filter(d => d.day_number !== selectedDayNumber)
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
              onPress={() => setMoveModalOpen(false)}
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

const ProgramScreen: React.FC = () => (
  <ScreenErrorBoundary>
    <ProgramContent />
  </ScreenErrorBoundary>
);

export default ProgramScreen;

const makeStyles = (c: AppColors) => StyleSheet.create({
  header: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.display,
    letterSpacing: -0.5,
    color: c.text,
    marginBottom: SPACING.md,
  },
  weekNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  weekNavButton: {
    padding: SPACING.sm,
  },
  weekNavLabel: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.textSecondary,
    marginHorizontal: SPACING.md,
    minWidth: 120,
    textAlign: 'center',
  },
  planTabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: SPACING.md,
  },
  planTab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9999,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  planTabSelected: {
    backgroundColor: c.primary,
    borderColor: c.primary,
  },
  planTabText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.textSecondary,
    maxWidth: 160,
  },
  planTabTextSelected: {
    color: c.onPrimary,
    fontFamily: FONTS.bodyBold,
  },
  dayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: SPACING.sm,
    marginBottom: SPACING.md,
  },
  dayPill: {
    flex: 1,
    marginHorizontal: 2,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: SPACING.xs,
    borderRadius: 16,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  dayPillSelected: {
    backgroundColor: c.primaryTint,
    borderColor: c.primaryTintBorder,
  },
  dayLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.textMuted,
    letterSpacing: 0.5,
  },
  dayLabelSelected: {
    color: c.primaryLight,
  },
  dayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: SPACING.sm,
  },
  dayDotWorkout: {
    backgroundColor: c.primary,
  },
  dayDotRest: {
    backgroundColor: c.textMuted,
    opacity: 0.4,
  },
  dayDotSelected: {
    backgroundColor: c.onPrimary,
  },
  restCard: {
    padding: SPACING.lg,
    borderRadius: 24,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    alignItems: 'center',
  },
  restTitle: {
    fontSize: FONTS.sizes.lg,
    fontFamily: FONTS.heading,
    color: c.text,
    marginBottom: SPACING.sm,
  },
  restSubtitle: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.textMuted,
    textAlign: 'center',
    marginBottom: SPACING.md,
  },
  contactButton: {
    borderRadius: 9999,
  },
  summaryCard: {
    padding: 20,
    borderRadius: 24,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    marginBottom: SPACING.md,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  workoutTitle: {
    flex: 1,
    fontSize: FONTS.sizes.xl,
    fontFamily: FONTS.heading,
    color: c.text,
  },
  moveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9999,
    backgroundColor: c.primaryTint,
  },
  moveButtonText: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
  },
  metaRow: {
    flexDirection: 'row',
    gap: SPACING.lg,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  metaText: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyMedium,
    color: c.textSecondary,
  },
  noteCard: {
    padding: SPACING.md,
    borderRadius: 12,
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primary,
    marginBottom: SPACING.md,
  },
  noteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: SPACING.sm,
  },
  noteHeaderText: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  noteLabel: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  noteBody: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.body,
    color: c.text,
    lineHeight: 20,
  },
  listHeading: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.textMuted,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: SPACING.sm,
  },
  exerciseList: {
    borderRadius: 12,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    marginBottom: SPACING.lg,
    overflow: 'hidden',
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    gap: SPACING.md,
  },
  exerciseThumbWrapper: {
    width: 48,
    height: 48,
    borderRadius: 12,
    overflow: 'hidden',
  },
  exerciseThumb: {
    width: 48,
    height: 48,
  },
  exerciseThumbPlaceholder: {
    backgroundColor: c.surfaceHighest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseInfo: {
    flex: 1,
  },
  exerciseName: {
    fontSize: FONTS.sizes.md,
    fontFamily: FONTS.heading,
    color: c.text,
    marginBottom: 2,
  },
  exerciseSets: {
    fontSize: FONTS.sizes.sm,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
  },
  setChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  setChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: c.primaryTint,
  },
  setChipText: {
    fontSize: FONTS.sizes.xs,
    fontFamily: FONTS.bodyBold,
    color: c.primary,
  },
  divider: {
    height: 1,
    backgroundColor: c.border,
    marginLeft: 80,
  },
  ctaButton: {
    borderRadius: 9999,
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
});
