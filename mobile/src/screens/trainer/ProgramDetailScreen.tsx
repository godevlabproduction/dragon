/**
 * ProgramDetailScreen
 *
 * Trainer-only root-stack screen for one program: manage its workouts
 * (create / rename / delete) and each workout's exercises
 * (add / edit sets-reps-rest / remove, ordered by order_index).
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect, RouteProp } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { Image } from 'expo-image';
import NestableDraggableFlatList, {
  NestableScrollContainer,
  ScaleDecorator,
  RenderItemParams,
} from 'react-native-draggable-flatlist';
import {
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Pencil,
  Copy,
  Trash2,
  Dumbbell,
} from 'lucide-react-native';
import { Button, LoadingSpinner, EmptyState, ErrorMessage, useToast } from '../../components/common';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { FONTS, SPACING, BORDER_RADIUS, DAYS_OF_WEEK_SHORT_MK } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { Workout, WorkoutExercise } from '../../types/database';
import type { RootStackParamList } from '../../navigation/types';
import { AmbientBackground } from '../../components/ui/Glass';
import { toUserMessage } from '../../utils/errors';

type ProgramDetailParams = {
  ProgramDetail: { programId: string; programName: string };
};

type ProgramDetailRouteProp = RouteProp<ProgramDetailParams, 'ProgramDetail'>;

interface WorkoutWithExercisesRow extends Workout {
  workout_exercises: WorkoutExercise[];
}

const ProgramDetailScreen: React.FC = () => {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<ProgramDetailRouteProp>();
  const { programId, programName } = route.params;
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const { user } = useAuthContext();

  const [workouts, setWorkouts] = useState<WorkoutWithExercisesRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedWorkoutId, setExpandedWorkoutId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  const fetchWorkouts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('workouts')
        .select('*, workout_exercises(*, exercise:exercises(*))')
        .eq('program_id', programId)
        .order('created_at', { ascending: true });

      if (fetchError) throw fetchError;

      const rows: WorkoutWithExercisesRow[] = (data || []).map((workout: any) => ({
        ...workout,
        workout_exercises: ([...(workout.workout_exercises || [])] as WorkoutExercise[]).sort(
          (a, b) => a.order_index - b.order_index
        ),
      }));
      setWorkouts(rows);
    } catch (err: any) {
      console.error('❌ Error fetching workouts:', err);
      setError(toUserMessage(err, 'Не успеа вчитувањето на тренинзите.'));
    } finally {
      setLoading(false);
    }
  }, [programId]);

  // Covers first load AND every return from a child screen (exercise
  // picker, workout/exercise edit) that may have changed this program's data.
  useFocusEffect(
    useCallback(() => {
      fetchWorkouts();
    }, [fetchWorkouts])
  );

  // ---------- Workout create / edit / delete ----------

  const openNewWorkoutModal = () => {
    (navigation as any).navigate('WorkoutForm', { programId });
  };

  const openEditWorkoutModal = (workout: WorkoutWithExercisesRow) => {
    (navigation as any).navigate('WorkoutForm', { programId, workout });
  };

  /**
   * Deep-copy a workout (name, description, duration, and every exercise)
   * into a new one on the same program, then open it straight in the edit
   * form so the coach can rename it right away. The copy starts with no
   * day assigned · placing it on the same day(s) as the source would
   * immediately collide with it.
   */
  const handleDuplicateWorkout = async (workout: WorkoutWithExercisesRow) => {
    if (!user || duplicatingId) return;
    setDuplicatingId(workout.id);
    try {
      const { data: newWorkout, error: insertError } = await supabase
        .from('workouts')
        .insert({
          program_id: programId,
          name: `${workout.name} (копија)`,
          description: workout.description,
          estimated_duration_minutes: workout.estimated_duration_minutes,
          day_numbers: null,
          created_by: user.id,
        })
        .select()
        .single();
      if (insertError || !newWorkout) throw insertError ?? new Error('Копирањето не успеа.');

      if (workout.workout_exercises.length) {
        const { error: exercisesError } = await supabase.from('workout_exercises').insert(
          workout.workout_exercises.map((we) => ({
            workout_id: newWorkout.id,
            exercise_id: we.exercise_id,
            order_index: we.order_index,
            sets: we.sets,
            reps: we.reps,
            rest_seconds: we.rest_seconds,
            notes: we.notes,
            set_details: we.set_details,
          }))
        );
        if (exercisesError) throw exercisesError;
      }

      await fetchWorkouts();
      (navigation as any).navigate('WorkoutForm', { programId, workout: newWorkout });
    } catch (err: any) {
      console.error('❌ Error duplicating workout:', err);
      Alert.alert('Грешка', toUserMessage(err, 'Не успеа копирањето на тренингот.'));
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleDeleteWorkout = (workout: WorkoutWithExercisesRow) => {
    Alert.alert(
      'Избриши тренинг?',
      `„${workout.name}“ и сите негови вежби ќе бидат избришани.`,
      [
        { text: 'Откажи', style: 'cancel' },
        {
          text: 'Избриши',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error: deleteError } = await supabase
                .from('workouts')
                .delete()
                .eq('id', workout.id);

              if (deleteError) throw deleteError;
              Alert.alert('Успешно', 'Тренингот е избришан.');
              await fetchWorkouts();
            } catch (err: any) {
              console.error('❌ Error deleting workout:', err);
              Alert.alert('Грешка', toUserMessage(err, 'Не успеа бришењето на тренингот.'));
            }
          },
        },
      ]
    );
  };

  // ---------- Workout-exercise add / edit / remove ----------

  const openExercisePicker = (workoutId: string) => {
    (navigation as any).navigate('ExercisePicker', { workoutId });
  };

  const openEditExerciseModal = (workoutExercise: WorkoutExercise) => {
    (navigation as any).navigate('WorkoutExerciseForm', { workoutExercise });
  };

  /**
   * Drag-and-drop reorder within a workout. Optimistic local reorder (the
   * order the list already ended up in after the drag), then order_index is
   * persisted for every row whose position changed; on failure the previous
   * order is restored and a toast shows.
   */
  const handleReorderWorkoutExercises = async (workoutId: string, reordered: WorkoutExercise[]) => {
    const previousWorkouts = workouts;
    setWorkouts(prev =>
      prev.map(item =>
        item.id === workoutId
          ? {
              ...item,
              workout_exercises: reordered.map((row, i) => ({ ...row, order_index: i + 1 })),
            }
          : item
      )
    );

    try {
      for (let i = 0; i < reordered.length; i++) {
        if (reordered[i].order_index === i + 1) continue;
        const { error: updateError } = await supabase
          .from('workout_exercises')
          .update({ order_index: i + 1 })
          .eq('id', reordered[i].id);
        if (updateError) throw updateError;
      }
    } catch (err: any) {
      console.error('❌ Error reordering workout exercises:', err);
      setWorkouts(previousWorkouts);
      toast.error(toUserMessage(err, 'Не успеа промената на редоследот.'));
    }
  };

  const handleRemoveWorkoutExercise = (workoutExercise: WorkoutExercise) => {
    const exerciseName = workoutExercise.exercise?.name_mk || 'вежбата';
    Alert.alert('Отстрани вежба?', `„${exerciseName}“ ќе биде отстранета од тренингот.`, [
      { text: 'Откажи', style: 'cancel' },
      {
        text: 'Отстрани',
        style: 'destructive',
        onPress: async () => {
          try {
            const { error: deleteError } = await supabase
              .from('workout_exercises')
              .delete()
              .eq('id', workoutExercise.id);

            if (deleteError) throw deleteError;
            Alert.alert('Успешно', 'Вежбата е отстранета.');
            await fetchWorkouts();
          } catch (err: any) {
            console.error('❌ Error removing workout exercise:', err);
            Alert.alert('Грешка', toUserMessage(err, 'Не успеа отстранувањето на вежбата.'));
          }
        },
      },
    ]);
  };

  // ---------- Render ----------

  // Exercise as a draggable row · grip handle reorders, tap opens the
  // client-facing detail screen, pencil/trash sit at the end of the row.
  const renderExerciseRow = ({ item, drag, isActive }: RenderItemParams<WorkoutExercise>) => (
    <ScaleDecorator>
      <TouchableOpacity
        style={[styles.exerciseRow, isActive && styles.exerciseRowActive]}
        onPress={() => navigation.navigate('ExerciseDetail', { exerciseId: item.exercise_id })}
        activeOpacity={0.8}
        disabled={isActive}
        accessibilityRole="button"
        accessibilityLabel={`Отвори вежба ${item.exercise?.name_mk || ''}`}
      >
        {item.exercise?.thumbnail_url ? (
          <Image
            source={{ uri: item.exercise.thumbnail_url }}
            style={styles.exerciseRowThumb}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={item.exercise_id}
          />
        ) : (
          <View style={[styles.exerciseRowThumb, styles.exerciseRowThumbEmpty]}>
            <Dumbbell size={18} color={colors.textMuted} />
          </View>
        )}
        <View style={styles.exerciseRowInfo}>
          <Text style={styles.exerciseName} numberOfLines={1}>
            {item.exercise?.name_mk || 'Вежба'}
          </Text>
          <Text style={styles.exerciseMeta}>
            {item.sets}×{item.reps}
          </Text>
        </View>
        <View style={styles.exerciseRowActions}>
          <TouchableOpacity
            onPress={() => openEditExerciseModal(item)}
            style={styles.cardIconButton}
            activeOpacity={0.7}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Измени вежба"
          >
            <Pencil size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleRemoveWorkoutExercise(item)}
            style={styles.cardIconButton}
            activeOpacity={0.7}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Отстрани вежба"
          >
            <Trash2 size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            onPressIn={drag}
            disabled={isActive}
            style={styles.exerciseDragHandle}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Повлечи за да го промениш редоследот"
          >
            <GripVertical size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </ScaleDecorator>
  );

  const renderWorkoutCard = (workout: WorkoutWithExercisesRow) => {
    const expanded = expandedWorkoutId === workout.id;
    const exerciseCount = workout.workout_exercises.length;

    return (
      <View key={workout.id} style={styles.workoutCard}>
        <TouchableOpacity
          style={styles.workoutHeader}
          onPress={() => setExpandedWorkoutId(expanded ? null : workout.id)}
          onLongPress={() => openEditWorkoutModal(workout)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Тренинг ${workout.name}`}
        >
          <View style={styles.workoutHeaderInfo}>
            <Text style={styles.workoutName} numberOfLines={1}>
              {workout.name}
            </Text>
            <Text style={styles.workoutMeta}>
              {exerciseCount} {exerciseCount === 1 ? 'вежба' : 'вежби'}
              {workout.estimated_duration_minutes
                ? ` • ${workout.estimated_duration_minutes} мин.`
                : ''}
              {workout.day_numbers?.length
                ? ` • ${workout.day_numbers.map(d => DAYS_OF_WEEK_SHORT_MK[d - 1]).join(', ')}`
                : ' • без ден'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => openEditWorkoutModal(workout)}
            style={styles.iconButton}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Измени тренинг"
          >
            <Pencil size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleDuplicateWorkout(workout)}
            disabled={duplicatingId === workout.id}
            style={styles.iconButton}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Копирај тренинг"
          >
            <Copy size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleDeleteWorkout(workout)}
            style={styles.iconButton}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Избриши тренинг"
          >
            <Trash2 size={16} color={colors.textMuted} />
          </TouchableOpacity>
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
              // Nestable variant · this sits inside the page's own
              // NestableScrollContainer (accordion, not a hard virtualized
              // list boundary), so drag can coordinate with the outer scroll.
              <NestableDraggableFlatList
                data={workout.workout_exercises}
                keyExtractor={item => item.id}
                renderItem={renderExerciseRow}
                onDragEnd={({ data }) => handleReorderWorkoutExercises(workout.id, data)}
                activationDistance={12}
              />
            )}
            <TouchableOpacity
              style={styles.addExerciseButton}
              onPress={() => openExercisePicker(workout.id)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Додади вежба"
            >
              <Text style={styles.addExerciseButtonText}>+ Додади вежба</Text>
            </TouchableOpacity>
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
        <ErrorMessage message={error} onRetry={fetchWorkouts} />
      ) : (
        <NestableScrollContainer contentContainerStyle={styles.scrollContent}>
          {workouts.length === 0 ? (
            <EmptyState
              iconElement={<Dumbbell size={40} color={colors.textMuted} />}
              title="Нема тренинзи"
              description="Додадете го првиот тренинг на програмата."
            />
          ) : (
            workouts.map(renderWorkoutCard)
          )}
        </NestableScrollContainer>
      )}

      {!loading && !error && (
        <View style={styles.footer}>
          <Button title="Нов тренинг" onPress={openNewWorkoutModal} variant="primary" fullWidth />
        </View>
      )}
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
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.lg,
    gap: SPACING.sm,
  },
  workoutCard: {
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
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
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
    padding: SPACING.sm,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: BORDER_RADIUS.lg,
  },
  exerciseRowActive: {
    backgroundColor: c.primaryTint,
    borderColor: c.primaryTintBorder,
  },
  exerciseRowThumb: {
    width: 44,
    height: 44,
    borderRadius: BORDER_RADIUS.md,
    backgroundColor: c.surfaceHigh,
  },
  exerciseRowThumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseRowInfo: {
    flex: 1,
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
  exerciseRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  cardIconButton: {
    padding: SPACING.xs,
  },
  exerciseDragHandle: {
    padding: SPACING.xs,
    marginLeft: 2,
  },
  iconButton: {
    padding: SPACING.sm,
  },
  emptyExercisesText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
    paddingVertical: SPACING.sm,
  },
  addExerciseButton: {
    marginTop: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
    borderColor: c.primary,
    alignItems: 'center',
  },
  addExerciseButtonText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.primary,
  },
  footer: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
});

export default ProgramDetailScreen;
