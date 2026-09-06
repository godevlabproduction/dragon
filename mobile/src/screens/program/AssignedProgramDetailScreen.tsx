/**
 * AssignedProgramDetailScreen · read-only full detail of a coach-assigned
 * program, reached from "Мои програми". Mirrors the trainer's
 * ProgramDetailScreen layout (accordion of workouts → exercises) but with
 * no edit/delete controls, and uses the same set-details chip pattern as
 * the client's weekly "План" screen for exercise rows.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ChevronLeft, ChevronDown, ChevronUp, Dumbbell } from 'lucide-react-native';
import { NestableScrollContainer } from 'react-native-draggable-flatlist';
import { LoadingSpinner, EmptyState, ErrorMessage } from '../../components/common';
import { supabase } from '../../services/supabase';
import { FONTS, SPACING, BORDER_RADIUS, DAYS_OF_WEEK_MK } from '../../utils/constants';
import { formatKgMK } from '../../utils/formatters';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { RootStackParamList } from '../../navigation/types';
import type { Workout, WorkoutExercise, Program } from '../../types/database';
import { AmbientBackground } from '../../components/ui/Glass';
import { toUserMessage } from '../../utils/errors';

type RouteProp_ = RouteProp<RootStackParamList, 'AssignedProgramDetail'>;

const DIFFICULTY_LABEL_MK: Record<string, string> = {
  beginner: 'Почетник',
  intermediate: 'Средно',
  advanced: 'Напредно',
};

interface WorkoutWithExercisesRow extends Workout {
  workout_exercises: WorkoutExercise[];
}

const AssignedProgramDetailScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp_>();
  const { programId, programName } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [program, setProgram] = useState<Program | null>(null);
  const [workouts, setWorkouts] = useState<WorkoutWithExercisesRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [programResult, workoutsResult] = await Promise.all([
        supabase.from('programs').select('*').eq('id', programId).maybeSingle(),
        supabase
          .from('workouts')
          .select('*, workout_exercises(*, exercise:exercises(*))')
          .eq('program_id', programId)
          .order('day_numbers', { ascending: true, nullsFirst: false }),
      ]);

      if (programResult.error) throw programResult.error;
      if (workoutsResult.error) throw workoutsResult.error;

      setProgram((programResult.data as Program) || null);
      const rows: WorkoutWithExercisesRow[] = (workoutsResult.data || []).map((w: any) => ({
        ...w,
        workout_exercises: ([...(w.workout_exercises || [])] as WorkoutExercise[]).sort(
          (a, b) => a.order_index - b.order_index
        ),
      }));
      setWorkouts(rows);
    } catch (err: any) {
      console.error('❌ Error fetching assigned program:', err);
      setError(toUserMessage(err, 'Не успеа вчитувањето.'));
    } finally {
      setLoading(false);
    }
  }, [programId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const renderWorkoutCard = (workout: WorkoutWithExercisesRow) => {
    const expanded = expandedId === workout.id;
    const exerciseCount = workout.workout_exercises.length;
    const dayLabel = workout.day_numbers?.length
      ? workout.day_numbers.map(d => DAYS_OF_WEEK_MK[d - 1]).join(', ')
      : null;

    return (
      <View key={workout.id} style={styles.workoutCard}>
        <TouchableOpacity
          style={styles.workoutHeader}
          onPress={() => setExpandedId(expanded ? null : workout.id)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Тренинг ${workout.name}`}
        >
          <View style={styles.workoutHeaderInfo}>
            <Text style={styles.workoutName} numberOfLines={1}>
              {workout.name}
            </Text>
            <Text style={styles.workoutMeta}>
              {dayLabel ? `${dayLabel} · ` : ''}
              {exerciseCount} {exerciseCount === 1 ? 'вежба' : 'вежби'}
              {workout.estimated_duration_minutes ? ` · ${workout.estimated_duration_minutes} мин.` : ''}
            </Text>
          </View>
          {expanded ? (
            <ChevronUp size={18} color={colors.textSecondary} />
          ) : (
            <ChevronDown size={18} color={colors.textSecondary} />
          )}
        </TouchableOpacity>

        {expanded && (
          <View style={styles.workoutBody}>
            {exerciseCount === 0 ? (
              <Text style={styles.emptyExercisesText}>Нема додадени вежби</Text>
            ) : (
              workout.workout_exercises.map((we, index) => (
                <View key={we.id}>
                  <View style={styles.exerciseRow}>
                    <View style={styles.exerciseRowInfo}>
                      <Text style={styles.exerciseName} numberOfLines={1}>
                        {we.exercise?.name_mk || 'Вежба'}
                      </Text>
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
                        <Text style={styles.exerciseMeta}>
                          {we.sets} × {we.reps}
                        </Text>
                      )}
                    </View>
                  </View>
                  {index < workout.workout_exercises.length - 1 && <View style={styles.divider} />}
                </View>
              ))
            )}
          </View>
        )}
      </View>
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
          <Text style={styles.headerTitle} numberOfLines={1}>
            {programName}
          </Text>
          <View style={styles.headerButton} />
        </View>

        {loading ? (
          <LoadingSpinner text="Вчитување..." />
        ) : error ? (
          <ErrorMessage message={error} onRetry={fetchData} />
        ) : (
          <NestableScrollContainer contentContainerStyle={styles.scrollContent}>
            {program && (program.description || program.duration_weeks || program.difficulty) && (
              <View style={styles.metaCard}>
                {program.description ? (
                  <Text style={styles.metaDescription}>{program.description}</Text>
                ) : null}
                <View style={styles.metaRow}>
                  {program.duration_weeks ? (
                    <Text style={styles.metaChip}>{program.duration_weeks} нед.</Text>
                  ) : null}
                  {program.days_per_week ? (
                    <Text style={styles.metaChip}>{program.days_per_week}x неделно</Text>
                  ) : null}
                  {program.difficulty ? (
                    <Text style={styles.metaChip}>
                      {DIFFICULTY_LABEL_MK[program.difficulty] ?? program.difficulty}
                    </Text>
                  ) : null}
                </View>
              </View>
            )}

            {workouts.length === 0 ? (
              <EmptyState
                iconElement={<Dumbbell size={40} color={colors.textMuted} />}
                title="Нема тренинзи"
              />
            ) : (
              workouts.map(renderWorkoutCard)
            )}
          </NestableScrollContainer>
        )}
      </SafeAreaView>
    </View>
  );
};

export default AssignedProgramDetailScreen;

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
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.lg,
    gap: SPACING.sm,
  },
  metaCard: {
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    marginBottom: SPACING.sm,
    gap: SPACING.sm,
  },
  metaDescription: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaChip: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    color: c.primary,
    backgroundColor: c.primaryTint,
    borderRadius: BORDER_RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  workoutCard: {
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
    marginBottom: SPACING.sm,
  },
  workoutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  workoutHeaderInfo: {
    flex: 1,
  },
  workoutName: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  workoutMeta: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 2,
  },
  workoutBody: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  emptyExercisesText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    paddingVertical: SPACING.sm,
  },
  exerciseRow: {
    paddingVertical: SPACING.sm,
  },
  exerciseRowInfo: {
    minWidth: 0,
  },
  exerciseName: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  exerciseMeta: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 2,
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
  },
});
