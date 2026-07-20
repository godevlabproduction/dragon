/**
 * ProgramDetailScreen
 *
 * Trainer-only root-stack screen for one program: manage its workouts
 * (create / rename / delete) and each workout's exercises
 * (add / edit sets-reps-rest / remove, ordered by order_index).
 */

import React, { useCallback, useEffect, useState } from 'react';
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
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import {
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Pencil,
  Trash2,
  Dumbbell,
  Search,
} from 'lucide-react-native';
import { Button, Input, LoadingSpinner, EmptyState, ErrorMessage } from '../../components/common';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { FONTS, SPACING, BORDER_RADIUS } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import type { Exercise, Workout, WorkoutExercise } from '../../types/database';

type ProgramDetailParams = {
  ProgramDetail: { programId: string; programName: string };
};

type ProgramDetailRouteProp = RouteProp<ProgramDetailParams, 'ProgramDetail'>;

interface WorkoutWithExercisesRow extends Workout {
  workout_exercises: WorkoutExercise[];
}

const ProgramDetailScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<ProgramDetailRouteProp>();
  const { programId, programName } = route.params;
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);

  const [workouts, setWorkouts] = useState<WorkoutWithExercisesRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedWorkoutId, setExpandedWorkoutId] = useState<string | null>(null);

  // New / edit workout modal
  const [workoutModalVisible, setWorkoutModalVisible] = useState(false);
  const [editingWorkout, setEditingWorkout] = useState<WorkoutWithExercisesRow | null>(null);
  const [workoutName, setWorkoutName] = useState('');
  const [workoutDescription, setWorkoutDescription] = useState('');
  const [workoutDuration, setWorkoutDuration] = useState('');
  const [workoutFormError, setWorkoutFormError] = useState<string | null>(null);
  const [savingWorkout, setSavingWorkout] = useState(false);

  // Add / edit workout-exercise modal
  const [exerciseModalVisible, setExerciseModalVisible] = useState(false);
  const [exerciseModalWorkoutId, setExerciseModalWorkoutId] = useState<string | null>(null);
  const [editingWorkoutExercise, setEditingWorkoutExercise] = useState<WorkoutExercise | null>(null);
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const [sets, setSets] = useState('4');
  const [reps, setReps] = useState('8-10');
  const [restSeconds, setRestSeconds] = useState('90');
  const [exerciseFormError, setExerciseFormError] = useState<string | null>(null);
  const [savingExercise, setSavingExercise] = useState(false);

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
      setError(err.message || 'Не успеа вчитувањето на тренинзите.');
    } finally {
      setLoading(false);
    }
  }, [programId]);

  useEffect(() => {
    fetchWorkouts();
  }, [fetchWorkouts]);

  const fetchAllExercises = useCallback(async () => {
    try {
      const { data, error: fetchError } = await supabase
        .from('exercises')
        .select('*')
        .order('name_mk', { ascending: true });

      if (fetchError) throw fetchError;
      setAllExercises(data || []);
    } catch (err: any) {
      console.error('❌ Error fetching exercises:', err);
      Alert.alert('Грешка', err.message || 'Не успеа вчитувањето на вежбите.');
    }
  }, []);

  // ---------- Workout create / edit / delete ----------

  const openNewWorkoutModal = () => {
    setEditingWorkout(null);
    setWorkoutName('');
    setWorkoutDescription('');
    setWorkoutDuration('');
    setWorkoutFormError(null);
    setWorkoutModalVisible(true);
  };

  const openEditWorkoutModal = (workout: WorkoutWithExercisesRow) => {
    setEditingWorkout(workout);
    setWorkoutName(workout.name);
    setWorkoutDescription(workout.description || '');
    setWorkoutDuration(
      workout.estimated_duration_minutes != null ? String(workout.estimated_duration_minutes) : ''
    );
    setWorkoutFormError(null);
    setWorkoutModalVisible(true);
  };

  const closeWorkoutModal = () => {
    setWorkoutModalVisible(false);
    setEditingWorkout(null);
    setWorkoutFormError(null);
  };

  const handleSaveWorkout = async () => {
    if (!user) return;

    const trimmedName = workoutName.trim();
    if (!trimmedName) {
      setWorkoutFormError('Внесете име на тренингот.');
      return;
    }

    let durationValue: number | null = null;
    if (workoutDuration.trim()) {
      const parsed = Number(workoutDuration);
      if (!Number.isInteger(parsed) || parsed < 1) {
        setWorkoutFormError('Внесете важечко времетраење во минути.');
        return;
      }
      durationValue = parsed;
    }

    setWorkoutFormError(null);
    setSavingWorkout(true);

    try {
      if (editingWorkout) {
        const { error: updateError } = await supabase
          .from('workouts')
          .update({
            name: trimmedName,
            description: workoutDescription.trim() || null,
            estimated_duration_minutes: durationValue,
          })
          .eq('id', editingWorkout.id);

        if (updateError) throw updateError;
        Alert.alert('Успешно', 'Тренингот е ажуриран.');
      } else {
        const { error: insertError } = await supabase.from('workouts').insert({
          program_id: programId,
          name: trimmedName,
          description: workoutDescription.trim() || null,
          estimated_duration_minutes: durationValue,
          created_by: user.id,
        });

        if (insertError) throw insertError;
        Alert.alert('Успешно', 'Тренингот е креиран.');
      }

      closeWorkoutModal();
      await fetchWorkouts();
    } catch (err: any) {
      console.error('❌ Error saving workout:', err);
      setWorkoutFormError(err.message || 'Не успеа зачувувањето на тренингот.');
    } finally {
      setSavingWorkout(false);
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
              Alert.alert('Грешка', err.message || 'Не успеа бришењето на тренингот.');
            }
          },
        },
      ]
    );
  };

  // ---------- Workout-exercise add / edit / remove ----------

  const openAddExerciseModal = (workoutId: string) => {
    setExerciseModalWorkoutId(workoutId);
    setEditingWorkoutExercise(null);
    setSelectedExercise(null);
    setExerciseSearch('');
    setSets('4');
    setReps('8-10');
    setRestSeconds('90');
    setExerciseFormError(null);
    setExerciseModalVisible(true);
    if (allExercises.length === 0) fetchAllExercises();
  };

  const openEditExerciseModal = (workoutId: string, workoutExercise: WorkoutExercise) => {
    setExerciseModalWorkoutId(workoutId);
    setEditingWorkoutExercise(workoutExercise);
    setSelectedExercise(workoutExercise.exercise || null);
    setExerciseSearch('');
    setSets(String(workoutExercise.sets));
    setReps(workoutExercise.reps);
    setRestSeconds(String(workoutExercise.rest_seconds));
    setExerciseFormError(null);
    setExerciseModalVisible(true);
  };

  const closeExerciseModal = () => {
    setExerciseModalVisible(false);
    setExerciseModalWorkoutId(null);
    setEditingWorkoutExercise(null);
    setExerciseFormError(null);
  };

  const handleSaveWorkoutExercise = async () => {
    if (!exerciseModalWorkoutId) return;

    if (!editingWorkoutExercise && !selectedExercise) {
      setExerciseFormError('Изберете вежба од листата.');
      return;
    }

    const setsNumber = Number(sets);
    if (!sets.trim() || !Number.isInteger(setsNumber) || setsNumber < 1) {
      setExerciseFormError('Внесете важечки број на серии.');
      return;
    }

    const trimmedReps = reps.trim();
    if (!trimmedReps) {
      setExerciseFormError('Внесете повторувања (пр. 8-10 или AMRAP).');
      return;
    }

    const restNumber = Number(restSeconds);
    if (!restSeconds.trim() || !Number.isInteger(restNumber) || restNumber < 0) {
      setExerciseFormError('Внесете важечки одмор во секунди.');
      return;
    }

    setExerciseFormError(null);
    setSavingExercise(true);

    try {
      if (editingWorkoutExercise) {
        const { error: updateError } = await supabase
          .from('workout_exercises')
          .update({
            sets: setsNumber,
            reps: trimmedReps,
            rest_seconds: restNumber,
          })
          .eq('id', editingWorkoutExercise.id);

        if (updateError) throw updateError;
        Alert.alert('Успешно', 'Вежбата е ажурирана.');
      } else {
        const workout = workouts.find(item => item.id === exerciseModalWorkoutId);
        const currentCount = workout?.workout_exercises.length ?? 0;

        const { error: insertError } = await supabase.from('workout_exercises').insert({
          workout_id: exerciseModalWorkoutId,
          exercise_id: selectedExercise!.id,
          order_index: currentCount + 1,
          sets: setsNumber,
          reps: trimmedReps,
          rest_seconds: restNumber,
        });

        if (insertError) throw insertError;
        Alert.alert('Успешно', 'Вежбата е додадена.');
      }

      closeExerciseModal();
      await fetchWorkouts();
    } catch (err: any) {
      console.error('❌ Error saving workout exercise:', err);
      setExerciseFormError(err.message || 'Не успеа зачувувањето на вежбата.');
    } finally {
      setSavingExercise(false);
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
            Alert.alert('Грешка', err.message || 'Не успеа отстранувањето на вежбата.');
          }
        },
      },
    ]);
  };

  // ---------- Render ----------

  const filteredExercises = exerciseSearch.trim()
    ? allExercises.filter(exercise =>
        exercise.name_mk.toLowerCase().includes(exerciseSearch.trim().toLowerCase())
      )
    : allExercises;

  const renderWorkoutExerciseRow = (workoutId: string, item: WorkoutExercise) => (
    <View key={item.id} style={styles.exerciseRow}>
      <View style={styles.exerciseInfo}>
        <Text style={styles.exerciseName} numberOfLines={1}>
          {item.exercise?.name_mk || 'Вежба'}
        </Text>
        <Text style={styles.exerciseMeta}>
          {item.sets} × {item.reps} • одмор {item.rest_seconds} сек.
        </Text>
      </View>
      <TouchableOpacity
        onPress={() => openEditExerciseModal(workoutId, item)}
        style={styles.iconButton}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Измени вежба"
      >
        <Pencil size={16} color={colors.textMuted} />
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => handleRemoveWorkoutExercise(item)}
        style={styles.iconButton}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Отстрани вежба"
      >
        <Trash2 size={16} color={colors.textMuted} />
      </TouchableOpacity>
    </View>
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
              workout.workout_exercises.map(item => renderWorkoutExerciseRow(workout.id, item))
            )}
            <TouchableOpacity
              style={styles.addExerciseButton}
              onPress={() => openAddExerciseModal(workout.id)}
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
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {workouts.length === 0 ? (
            <EmptyState
              iconElement={<Dumbbell size={40} color={colors.textMuted} />}
              title="Нема тренинзи"
              description="Додадете го првиот тренинг на програмата."
            />
          ) : (
            workouts.map(renderWorkoutCard)
          )}
        </ScrollView>
      )}

      {!loading && !error && (
        <View style={styles.footer}>
          <Button title="Нов тренинг" onPress={openNewWorkoutModal} variant="primary" fullWidth />
        </View>
      )}

      {/* New / edit workout modal */}
      <Modal
        visible={workoutModalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeWorkoutModal}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {editingWorkout ? 'Измени тренинг' : 'Нов тренинг'}
            </Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Input
                label="Име"
                required
                value={workoutName}
                onChangeText={setWorkoutName}
                placeholder="пр. Туркање (Push)"
              />
              <Input
                label="Опис"
                value={workoutDescription}
                onChangeText={setWorkoutDescription}
                placeholder="Краток опис на тренингот..."
                multiline
                numberOfLines={3}
              />
              <Input
                label="Времетраење (минути)"
                value={workoutDuration}
                onChangeText={setWorkoutDuration}
                placeholder="пр. 60"
                keyboardType="numeric"
              />

              {workoutFormError && <ErrorMessage message={workoutFormError} />}

              <Button
                title="Зачувај"
                onPress={handleSaveWorkout}
                variant="primary"
                fullWidth
                loading={savingWorkout}
              />
              <Button
                title="Откажи"
                onPress={closeWorkoutModal}
                variant="outline"
                fullWidth
                style={styles.cancelButton}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add / edit workout-exercise modal */}
      <Modal
        visible={exerciseModalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeExerciseModal}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {editingWorkoutExercise ? 'Измени вежба' : 'Додади вежба'}
            </Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              {editingWorkoutExercise ? (
                <Text style={styles.selectedExerciseName}>
                  {editingWorkoutExercise.exercise?.name_mk || 'Вежба'}
                </Text>
              ) : selectedExercise ? (
                <View style={styles.selectedExerciseRow}>
                  <Text style={styles.selectedExerciseName} numberOfLines={1}>
                    {selectedExercise.name_mk}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setSelectedExercise(null)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="Промени вежба"
                  >
                    <Text style={styles.changeExerciseText}>Промени</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <Input
                    value={exerciseSearch}
                    onChangeText={setExerciseSearch}
                    placeholder="Пребарај вежба..."
                    leftIcon={<Search size={18} color={colors.textMuted} />}
                  />
                  <View style={styles.pickerList}>
                    {filteredExercises.length === 0 ? (
                      <Text style={styles.emptyExercisesText}>Нема пронајдени вежби</Text>
                    ) : (
                      filteredExercises.map(exercise => (
                        <TouchableOpacity
                          key={exercise.id}
                          style={styles.pickerRow}
                          onPress={() => setSelectedExercise(exercise)}
                          activeOpacity={0.7}
                          accessibilityRole="button"
                          accessibilityLabel={`Избери ${exercise.name_mk}`}
                        >
                          <Text style={styles.pickerRowText} numberOfLines={1}>
                            {exercise.name_mk}
                          </Text>
                        </TouchableOpacity>
                      ))
                    )}
                  </View>
                </>
              )}

              {(editingWorkoutExercise || selectedExercise) && (
                <>
                  <View style={styles.numberRow}>
                    <Input
                      label="Серии"
                      value={sets}
                      onChangeText={setSets}
                      keyboardType="numeric"
                      containerStyle={styles.numberInput}
                    />
                    <Input
                      label="Повторувања"
                      value={reps}
                      onChangeText={setReps}
                      placeholder="пр. 8-10"
                      containerStyle={styles.numberInput}
                    />
                    <Input
                      label="Одмор (сек.)"
                      value={restSeconds}
                      onChangeText={setRestSeconds}
                      keyboardType="numeric"
                      containerStyle={styles.numberInput}
                    />
                  </View>
                  <Text style={styles.repsHint}>Повторувања: пр. 8-10 или AMRAP</Text>
                </>
              )}

              {exerciseFormError && <ErrorMessage message={exerciseFormError} />}

              <Button
                title="Зачувај"
                onPress={handleSaveWorkoutExercise}
                variant="primary"
                fullWidth
                loading={savingExercise}
                disabled={!editingWorkoutExercise && !selectedExercise}
              />
              <Button
                title="Откажи"
                onPress={closeExerciseModal}
                variant="outline"
                fullWidth
                style={styles.cancelButton}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  exerciseInfo: {
    flex: 1,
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
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  modalContent: {
    backgroundColor: c.surfaceOpaque,
    borderTopLeftRadius: BORDER_RADIUS.xxl,
    borderTopRightRadius: BORDER_RADIUS.xxl,
    padding: SPACING.lg,
    maxHeight: '85%',
  },
  modalTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginBottom: SPACING.md,
  },
  pickerList: {
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
    marginBottom: SPACING.md,
    maxHeight: 260,
    overflow: 'hidden',
    paddingHorizontal: SPACING.md,
  },
  pickerRow: {
    paddingVertical: SPACING.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  pickerRowText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  selectedExerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  selectedExerciseName: {
    flex: 1,
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.md,
    color: c.primary,
    marginBottom: SPACING.xs,
  },
  changeExerciseText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.textSecondary,
  },
  numberRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  numberInput: {
    flex: 1,
  },
  repsHint: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: -SPACING.sm,
    marginBottom: SPACING.md,
  },
  cancelButton: {
    marginTop: SPACING.sm,
  },
});

export default ProgramDetailScreen;
