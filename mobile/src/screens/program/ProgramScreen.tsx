/**
 * ProgramScreen (Weekly Plan)
 *
 * Restyled to the Dragon dark/glass theme.
 * Day selector + selected-day detail (rest day / workout summary,
 * trainer note, exercise list, start-workout CTA).
 */

import React, { useMemo, useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { Clock, Dumbbell, Brain, ChevronRight, ChevronLeft } from 'lucide-react-native';
import { startOfWeek, addWeeks, addDays, format } from 'date-fns';
import { mk } from 'date-fns/locale';
import { ScreenContainer, ScreenErrorBoundary } from '../../components/ui';
import { Avatar, Button } from '../../components/common';
import { useWeeklyPlan } from '../../hooks/useWeeklyPlan';
import { FONTS, SPACING, DAYS_OF_WEEK_SHORT_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { RootStackParamList } from '../../navigation/types';
import type { WorkoutDayWithWorkout, WorkoutExercise } from '../../types/database';

type NavigationProp = StackNavigationProp<RootStackParamList>;

const MIN_WEEK_OFFSET = -8;
const MAX_WEEK_OFFSET = 1;

const ProgramContent: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const [weekOffset, setWeekOffset] = useState(0);
  const { weeklyPlan, loading, error, refetch } = useWeeklyPlan(weekOffset);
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

  return (
    <ScreenContainer loading={loading} error={error || null} onRetry={refetch} withHeader>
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
            <Text style={styles.workoutTitle}>{workout?.name || 'Недефиниран тренинг'}</Text>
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
                    <Text style={styles.exerciseSets}>
                      {we.sets} × {we.reps}
                    </Text>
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
    fontSize: 26,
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
    backgroundColor: 'rgba(56,189,248,0.16)',
    borderColor: 'rgba(56,189,248,0.45)',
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
  workoutTitle: {
    fontSize: FONTS.sizes.xl,
    fontFamily: FONTS.heading,
    color: c.text,
    marginBottom: SPACING.md,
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
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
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
  divider: {
    height: 1,
    backgroundColor: c.border,
    marginLeft: 80,
  },
  ctaButton: {
    borderRadius: 9999,
  },
});
