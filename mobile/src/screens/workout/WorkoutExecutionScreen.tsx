/**
 * WorkoutExecutionScreen
 *
 * Log sets, reps, and weights during workout — one set at a time with a
 * rest timer between sets. All data-persistence logic (fetchWorkout,
 * exerciseLogs state, updateSet, handleComplete, saveWorkoutLog, and the
 * `workout_logs` / `workout_log_exercises` supabase writes) is unchanged
 * from the previous version; only the presentation/navigation-through-sets
 * layer is new.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import {
  X,
  Play,
  Pause,
  Plus,
  Minus,
  SkipForward,
  CheckCircle,
  ChevronLeft,
  Dumbbell,
  Trophy,
} from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { useAuthContext } from '../../contexts/AuthContext';
import { LoadingSpinner, CircularProgress } from '../../components/common';
import { FONTS, SPACING, WORKOUT_REST_DEFAULT, WORKOUT_TIMER_INTERVAL } from '../../utils/constants';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { AmbientBackground, GlassSheet } from '../../components/ui/Glass';
import { usePrs } from '../../hooks/useExerciseHistory';
import { PrRecord } from '../../types/database';
import { ShareCard } from '../../types/cards';
import { ShareSheet } from '../../components/social/ShareSheet';

type RouteParams = {
  WorkoutExecution: {
    workoutId: string;
  };
};

type WorkoutExecutionRouteProp = RouteProp<RouteParams, 'WorkoutExecution'>;

interface SetLog {
  set: number;
  weight_kg: number;
  reps: number;
}

interface SummaryPr {
  exercise_name: string;
  weight_kg: number;
  reps: number;
  prev_weight_kg: number | null;
}

interface WorkoutSummary {
  durationMin: number;
  exercisesCount: number;
  totalKg: number;
  prs: SummaryPr[];
}

const formatRestTime = (totalSeconds: number): string => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const WorkoutExecutionScreen: React.FC = () => {
  const route = useRoute<WorkoutExecutionRouteProp>();
  const navigation = useNavigation();
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const { workoutId } = route.params;

  const [workout, setWorkout] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exerciseLogs, setExerciseLogs] = useState<{
    [exerciseId: string]: SetLog[];
  }>({});
  const [saving, setSaving] = useState(false);
  const [startTime] = useState(new Date().toISOString());
  // Hint text per exercise id, e.g. "Минатиот пат: 80кг × 8" — purely
  // presentational, does not affect what gets saved.
  const [lastSessionHints, setLastSessionHints] = useState<{
    [exerciseId: string]: string;
  }>({});

  // --- Post-workout summary + PR detection (presentation only — none of
  // this affects the workout_logs / workout_log_exercises writes above).
  const { prs, loading: prsLoading } = usePrs();
  // Baseline PRs as they stood *before* this workout's save — captured once
  // from the first successful `prs` load and never touched again, so a
  // refetch triggered after saveWorkoutLog can't make every top set look
  // like a "new" PR. `baselineLoaded` flips true on that first load even if
  // `prs` is empty (empty-after-load legitimately means "no prior PRs");
  // until then PR detection is skipped entirely so a finish that beats the
  // fetch can't falsely report every weighted set as a record.
  const prsByExercise = useRef<Map<string, PrRecord>>(new Map());
  const baselineLoaded = useRef(false);
  const [summary, setSummary] = useState<WorkoutSummary | null>(null);
  const [shareSheetVisible, setShareSheetVisible] = useState(false);

  useEffect(() => {
    if (!prsLoading && !baselineLoaded.current) {
      prsByExercise.current = new Map(prs.map((p) => [p.exercise_id, p]));
      baselineLoaded.current = true;
    }
  }, [prsLoading, prs]);

  // --- Visual/navigation-only state: which set is currently on screen and
  // the rest timer that runs between sets. None of this affects what gets
  // written to workout_logs — that still comes entirely from exerciseLogs.
  const [currentWeIndex, setCurrentWeIndex] = useState(0);
  const [currentSetIndex, setCurrentSetIndex] = useState(0);
  const [restActive, setRestActive] = useState(false);
  const [restPaused, setRestPaused] = useState(false);
  const [restSeconds, setRestSeconds] = useState(0);
  const [restTotal, setRestTotal] = useState(0);
  // Inline typed entry for the big reps/weight values (fix #2)
  const [editingField, setEditingField] = useState<'reps' | 'weight_kg' | null>(null);
  const [editingValue, setEditingValue] = useState('');
  // Re-entrancy guard for pointer moves (fix #3): blocks rapid double-taps
  // from advancing twice; released once the pointer state actually changes.
  const advancingRef = useRef(false);

  useEffect(() => {
    advancingRef.current = false;
  }, [currentWeIndex, currentSetIndex]);

  useEffect(() => {
    fetchWorkout();
  }, [workoutId]);

  // Rest timer countdown
  useEffect(() => {
    if (!restActive || restPaused) return;
    const id = setInterval(() => {
      setRestSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, WORKOUT_TIMER_INTERVAL);
    return () => clearInterval(id);
  }, [restActive, restPaused]);

  useEffect(() => {
    if (restActive && restSeconds === 0) {
      setRestActive(false);
    }
  }, [restSeconds, restActive]);

  const fetchWorkout = async () => {
    try {
      const { data, error } = await supabase
        .from('workouts')
        .select(
          `
          *,
          workout_exercises (
            *,
            exercise:exercises (*)
          )
        `
        )
        .eq('id', workoutId)
        .single();

      if (error) throw error;

      setWorkout(data);

      // Initialize exercise logs
      const initialLogs: { [key: string]: SetLog[] } = {};
      data.workout_exercises.forEach((we: any) => {
        initialLogs[we.exercise.id] = Array.from(
          { length: we.sets },
          (_, i) => ({
            set: i + 1,
            weight_kg: 0,
            reps: 0,
          })
        );
      });
      setExerciseLogs(initialLogs);

      // Pre-fill from the user's most recent completed session of this same
      // workout. Best-effort only — any failure here silently falls back to
      // the zeroed-out initialLogs above and never affects what gets saved.
      try {
        const { data: lastLog } = await supabase
          .from('workout_logs')
          .select('id')
          .eq('user_id', user?.id)
          .eq('workout_id', workoutId)
          .not('completed_at', 'is', null)
          .order('started_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (lastLog) {
          const { data: lastExercises } = await supabase
            .from('workout_log_exercises')
            .select('exercise_id, sets_completed')
            .eq('workout_log_id', lastLog.id);

          if (lastExercises && lastExercises.length > 0) {
            setExerciseLogs((prev) => {
              const updated = { ...prev };
              lastExercises.forEach((le: any) => {
                const prevSets = updated[le.exercise_id];
                const lastSets: SetLog[] = le.sets_completed || [];
                if (prevSets && lastSets.length > 0) {
                  updated[le.exercise_id] = prevSets.map((s, i) => {
                    const match =
                      lastSets.find((ls: any) => ls.set === s.set) ||
                      lastSets[i];
                    if (!match) return s;
                    return {
                      ...s,
                      weight_kg:
                        typeof match.weight_kg === 'number'
                          ? match.weight_kg
                          : s.weight_kg,
                      reps:
                        typeof match.reps === 'number' ? match.reps : s.reps,
                    };
                  });
                }
              });
              return updated;
            });

            const hints: { [exerciseId: string]: string } = {};
            lastExercises.forEach((le: any) => {
              const lastSets: SetLog[] = le.sets_completed || [];
              if (lastSets.length > 0) {
                const last = lastSets[lastSets.length - 1];
                hints[le.exercise_id] = `Минатиот пат: ${last.weight_kg}кг × ${last.reps}`;
              }
            });
            setLastSessionHints(hints);
          }
        }
      } catch (prefillError) {
        // Silent fallback — keep the zeroed-out initialLogs already set.
      }
    } catch (error) {
      Alert.alert('Грешка', 'Неуспешно вчитување на тренингот.');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const updateSet = (
    exerciseId: string,
    setIndex: number,
    field: 'weight_kg' | 'reps',
    value: string
  ) => {
    setExerciseLogs((prev) => {
      const updated = { ...prev };
      if (!updated[exerciseId]) return prev;

      updated[exerciseId][setIndex] = {
        ...updated[exerciseId][setIndex],
        [field]: parseFloat(value) || 0,
      };
      return updated;
    });
  };

  const handleComplete = async () => {
    // Check if at least some sets are logged
    const hasAnyLogs = Object.values(exerciseLogs).some((sets) =>
      sets.some((set) => set.weight_kg > 0 || set.reps > 0)
    );

    if (!hasAnyLogs) {
      Alert.alert(
        'Предупредување',
        'Немате забележано сетови. Дали сте сигурни дека сакате да завршите?',
        [
          { text: 'Откажи', style: 'cancel' },
          { text: 'Заврши', onPress: saveWorkoutLog },
        ]
      );
      return;
    }

    saveWorkoutLog();
  };

  // Lookup against this screen's already-loaded exercise list — no extra
  // fetch needed since `workout.workout_exercises` carries the joined
  // `exercise` row for every exercise in this workout.
  const exerciseNameById = (exerciseId: string): string => {
    const we = (workout?.workout_exercises ?? []).find(
      (w: any) => w.exercise?.id === exerciseId
    );
    return we?.exercise?.name_mk ?? 'Вежба';
  };

  const saveWorkoutLog = async () => {
    setSaving(true);

    try {
      // Create workout log
      const { data: workoutLog, error: logError } = await supabase
        .from('workout_logs')
        .insert({
          user_id: user?.id,
          workout_id: workoutId,
          started_at: startTime,
          completed_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (logError) throw logError;

      // Create exercise logs
      for (const [exerciseId, sets] of Object.entries(exerciseLogs)) {
        const completedSets = sets.filter(
          (set) => set.weight_kg > 0 || set.reps > 0
        );

        if (completedSets.length > 0) {
          await supabase.from('workout_log_exercises').insert({
            workout_log_id: workoutLog.id,
            exercise_id: exerciseId,
            sets_completed: completedSets,
          });
        }
      }

      // Build the post-workout summary — duration, totals, and any new PRs
      // against the baseline captured on mount. Purely presentational: the
      // rows above already wrote everything that needs to be saved.
      const durationMin = Math.max(
        1,
        Math.round((Date.now() - new Date(startTime).getTime()) / 60000)
      );
      const allSets = Object.values(exerciseLogs).flat();
      const totalKg =
        Math.round(allSets.reduce((s, x) => s + x.weight_kg * x.reps, 0) * 10) / 10;
      const exercisesCount = Object.values(exerciseLogs).filter((sets) =>
        sets.some((s) => s.weight_kg > 0 || s.reps > 0)
      ).length;

      // If the PR baseline never loaded (finish beat the fetch on a slow
      // network), skip PR detection entirely rather than falsely reporting
      // every weighted set as a new record against an empty baseline.
      const newPrs: SummaryPr[] = !baselineLoaded.current
        ? []
        : Object.entries(exerciseLogs).flatMap(([exerciseId, sets]) => {
            const top = sets
              .filter((s) => s.weight_kg > 0)
              .sort((a, b) => b.weight_kg - a.weight_kg || b.reps - a.reps)[0];
            if (!top) return [];
            const prev = prsByExercise.current.get(exerciseId);
            if (!prev || top.weight_kg > prev.best_weight_kg) {
              return [
                {
                  exercise_name: exerciseNameById(exerciseId),
                  weight_kg: top.weight_kg,
                  reps: top.reps,
                  prev_weight_kg: prev?.best_weight_kg ?? null,
                },
              ];
            }
            return [];
          });

      setSummary({ durationMin, exercisesCount, totalKg, prs: newPrs });
    } catch (error) {
      Alert.alert('Грешка', 'Неуспешно зачувување на тренингот.');
    } finally {
      setSaving(false);
    }
  };

  // "Готово" is the only path that navigates away — sharing (below) keeps
  // the summary modal mounted underneath the ShareSheet.
  const handleSummaryDone = () => {
    setSummary(null);
    navigation.reset({
      index: 0,
      routes: [{ name: 'Main' as never }],
    });
  };

  const buildShareCard = (): ShareCard | null => {
    if (!summary || !workout) return null;
    return {
      type: 'workout_summary',
      v: 1,
      workout_name: workout.name,
      date: new Date().toISOString(),
      duration_min: summary.durationMin,
      exercises: summary.exercisesCount,
      total_kg: summary.totalKg,
      prs: summary.prs.map((p) => ({
        exercise_name: p.exercise_name,
        weight_kg: p.weight_kg,
        reps: p.reps,
      })),
    };
  };

  const handleClose = () => {
    const hasAnyLogs = Object.values(exerciseLogs).some((sets) =>
      sets.some((set) => set.weight_kg > 0 || set.reps > 0)
    );

    if (!hasAnyLogs) {
      navigation.goBack();
      return;
    }

    Alert.alert(
      'Прекини тренинг?',
      'Внесените серии нема да се зачуваат.',
      [
        { text: 'Откажи', style: 'cancel' },
        {
          text: 'Прекини',
          style: 'destructive',
          onPress: () => navigation.goBack(),
        },
      ]
    );
  };

  if (loading) {
    return <LoadingSpinner fullScreen text="Вчитување тренинг..." />;
  }

  if (!workout) {
    return null;
  }

  const sortedExercises: any[] = (workout.workout_exercises ?? [])
    .slice()
    .sort((a: any, b: any) => a.order_index - b.order_index);

  const currentWe = sortedExercises[currentWeIndex];
  const currentLog = currentWe
    ? exerciseLogs[currentWe.exercise.id]?.[currentSetIndex]
    : undefined;

  const isLastSetOfExercise = !!currentWe && currentSetIndex >= currentWe.sets - 1;
  const isLastExercise = currentWeIndex >= sortedExercises.length - 1;
  const isWorkoutComplete = !currentWe || (isLastSetOfExercise && isLastExercise);

  const adjustReps = (delta: number) => {
    if (!currentWe) return;
    const next = Math.max(0, (currentLog?.reps || 0) + delta);
    updateSet(currentWe.exercise.id, currentSetIndex, 'reps', next.toString());
  };

  const adjustWeight = (delta: number) => {
    if (!currentWe) return;
    const next = Math.max(0, (currentLog?.weight_kg || 0) + delta);
    updateSet(currentWe.exercise.id, currentSetIndex, 'weight_kg', next.toString());
  };

  // Typed numeric entry (fix #2): validates on commit and writes through the
  // same updateSet path the steppers use.
  const startEditing = (field: 'reps' | 'weight_kg') => {
    if (!currentWe) return;
    const value = field === 'reps' ? currentLog?.reps || 0 : currentLog?.weight_kg || 0;
    setEditingField(field);
    setEditingValue(value > 0 ? value.toString() : '');
  };

  const commitEditing = () => {
    if (!currentWe || !editingField) {
      setEditingField(null);
      return;
    }
    const parsed = parseFloat(editingValue.replace(',', '.'));
    if (!isNaN(parsed) && isFinite(parsed) && parsed >= 0) {
      const value = editingField === 'reps' ? Math.round(parsed) : parsed;
      updateSet(currentWe.exercise.id, currentSetIndex, editingField, value.toString());
    }
    setEditingField(null);
    setEditingValue('');
  };

  const isFirstSet = currentWeIndex === 0 && currentSetIndex === 0;

  const handlePrevSet = () => {
    if (isFirstSet || advancingRef.current) return;
    advancingRef.current = true;
    setEditingField(null);

    if (currentSetIndex > 0) {
      setCurrentSetIndex((i) => i - 1);
    } else {
      const prevWe = sortedExercises[currentWeIndex - 1];
      setCurrentWeIndex((i) => i - 1);
      setCurrentSetIndex(Math.max(0, (prevWe?.sets || 1) - 1));
    }

    // Going back is a correction, not a completed set — stop any rest timer.
    setRestActive(false);
    setRestPaused(false);
    setRestSeconds(0);
  };

  const handleNextSet = () => {
    if (!currentWe || isWorkoutComplete || advancingRef.current) return;
    advancingRef.current = true;
    setEditingField(null);

    const restDuration = currentWe.rest_seconds || WORKOUT_REST_DEFAULT;

    if (isLastSetOfExercise) {
      setCurrentWeIndex((i) => i + 1);
      setCurrentSetIndex(0);
    } else {
      setCurrentSetIndex((i) => i + 1);
    }

    setRestTotal(restDuration);
    setRestSeconds(restDuration);
    setRestActive(true);
    setRestPaused(false);
  };

  const adjustRest = (delta: number) => {
    setRestSeconds((s) => Math.max(0, s + delta));
  };

  const toggleRestPause = () => {
    setRestPaused((p) => !p);
  };

  const muscleGroups: string[] = currentWe?.exercise?.muscle_groups ?? [];

  return (
    <SafeAreaView style={styles.container}>
      <AmbientBackground />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleClose}
          style={styles.closeButton}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Затвори"
        >
          <X size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {workout.name}
        </Text>
        <Text style={styles.headerProgress}>
          {Math.min(currentWeIndex + 1, sortedExercises.length)}/{sortedExercises.length}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {isWorkoutComplete ? (
          <View style={styles.doneCard}>
            <CheckCircle size={40} color={colors.primary} />
            <Text style={styles.doneText}>
              Ги завршивте сите вежби. Притиснете „Заврши тренинг“ за да го
              зачувате тренингот.
            </Text>
          </View>
        ) : (
          <>
            {/* Exercise preview */}
            <View style={styles.previewCard}>
              {currentWe.exercise.thumbnail_url ? (
                <Image
                  source={{ uri: currentWe.exercise.thumbnail_url }}
                  style={styles.previewImage}
                />
              ) : (
                <View style={[styles.previewImage, styles.previewPlaceholder]}>
                  <Dumbbell size={40} color={colors.textMuted} />
                </View>
              )}
              <View pointerEvents="none" style={styles.playOverlay}>
                <View style={styles.playButton}>
                  <Play size={28} color={colors.onPrimary} fill={colors.onPrimary} />
                </View>
              </View>
              <View style={styles.techniqueBadge}>
                <Text style={styles.techniqueText}>ТЕХНИКА</Text>
              </View>
            </View>

            {/* Exercise info + segmented progress */}
            <View style={styles.infoRow}>
              <View style={styles.infoTextCol}>
                <Text style={styles.exerciseName} numberOfLines={2}>
                  {currentWe.exercise.name_mk}
                </Text>
                {muscleGroups.length > 0 && (
                  <Text style={styles.exerciseMeta}>
                    {muscleGroups.join(' / ').toUpperCase()}
                  </Text>
                )}
                {lastSessionHints[currentWe.exercise.id] && (
                  <Text style={styles.lastSessionHint}>
                    {lastSessionHints[currentWe.exercise.id]}
                  </Text>
                )}
              </View>
              <View style={styles.seriesCol}>
                <Text style={styles.seriesLabel}>
                  Сет {currentSetIndex + 1} од {currentWe.sets}
                </Text>
                <View style={styles.segmentedBar}>
                  {Array.from({ length: currentWe.sets }).map((_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.segment,
                        i < currentSetIndex && styles.segmentDone,
                        i === currentSetIndex && styles.segmentCurrent,
                      ]}
                    />
                  ))}
                </View>
              </View>
            </View>

            {/* Reps / Weight steppers */}
            <View style={styles.metricsRow}>
              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>ПОВТОРУВАЊА</Text>
                <View style={styles.stepperRow}>
                  <TouchableOpacity
                    style={styles.stepperButton}
                    onPress={() => adjustReps(-1)}
                    activeOpacity={0.7}
                  >
                    <Minus size={20} color={colors.text} />
                  </TouchableOpacity>
                  {editingField === 'reps' ? (
                    <TextInput
                      style={[styles.metricValue, styles.metricInput]}
                      value={editingValue}
                      onChangeText={setEditingValue}
                      keyboardType="number-pad"
                      autoFocus
                      selectTextOnFocus
                      onBlur={commitEditing}
                      onSubmitEditing={commitEditing}
                      returnKeyType="done"
                    />
                  ) : (
                    <TouchableOpacity onPress={() => startEditing('reps')} activeOpacity={0.7}>
                      <Text style={styles.metricValue}>{currentLog?.reps || 0}</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.stepperButton}
                    onPress={() => adjustReps(1)}
                    activeOpacity={0.7}
                  >
                    <Plus size={20} color={colors.text} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>ТЕЖИНА (КГ)</Text>
                <View style={styles.stepperRow}>
                  <TouchableOpacity
                    style={styles.stepperButton}
                    onPress={() => adjustWeight(-2.5)}
                    activeOpacity={0.7}
                  >
                    <Minus size={20} color={colors.text} />
                  </TouchableOpacity>
                  {editingField === 'weight_kg' ? (
                    <TextInput
                      style={[styles.metricValue, styles.metricInput]}
                      value={editingValue}
                      onChangeText={setEditingValue}
                      keyboardType="decimal-pad"
                      autoFocus
                      selectTextOnFocus
                      onBlur={commitEditing}
                      onSubmitEditing={commitEditing}
                      returnKeyType="done"
                    />
                  ) : (
                    <TouchableOpacity onPress={() => startEditing('weight_kg')} activeOpacity={0.7}>
                      <Text style={styles.metricValue}>{currentLog?.weight_kg || 0}</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.stepperButton}
                    onPress={() => adjustWeight(2.5)}
                    activeOpacity={0.7}
                  >
                    <Plus size={20} color={colors.text} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Rest timer — only shown while a rest period is actually
                running; idle state shows a compact hint instead. */}
            {restActive ? (
              <View style={styles.restCard}>
                <Text style={styles.restLabel}>ВРЕМЕ ЗА ОДМОР</Text>
                <CircularProgress
                  value={restSeconds}
                  maxValue={Math.max(restTotal, 1)}
                  size={160}
                  strokeWidth={6}
                  colors={[colors.primary]}
                  style={styles.restRing}
                >
                  <Text style={styles.restTimerText}>{formatRestTime(restSeconds)}</Text>
                </CircularProgress>

                <View style={styles.restControls}>
                  <TouchableOpacity
                    style={styles.restRoundButton}
                    onPress={() => adjustRest(-10)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.restRoundText}>-10с</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.restPauseButton}
                    onPress={toggleRestPause}
                    activeOpacity={0.7}
                  >
                    {restPaused ? (
                      <Play size={18} color={colors.text} />
                    ) : (
                      <Pause size={18} color={colors.text} />
                    )}
                    <Text style={styles.restPauseText}>
                      {restPaused ? 'ПРОДОЛЖИ' : 'ПАУЗА'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.restRoundButton}
                    onPress={() => adjustRest(10)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.restRoundText}>+10с</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={styles.restHintRow}>
                <Text style={styles.restHintText}>
                  Одмор: {(currentWe.rest_seconds || WORKOUT_REST_DEFAULT)}с по серијата
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Bottom Action Bar */}
      <View style={styles.actionBar}>
        <View style={styles.nextRow}>
          <TouchableOpacity
            style={[styles.prevButton, isFirstSet && styles.nextButtonDisabled]}
            onPress={handlePrevSet}
            disabled={isFirstSet}
            activeOpacity={0.7}
          >
            <ChevronLeft size={24} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.nextButton, isWorkoutComplete && styles.nextButtonDisabled]}
            onPress={handleNextSet}
            disabled={isWorkoutComplete}
            activeOpacity={0.85}
          >
            <SkipForward size={20} color={colors.onPrimary} fill={colors.onPrimary} />
            <Text style={styles.nextButtonText}>Следна серија</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.finishButton}
          onPress={handleComplete}
          disabled={saving}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <>
              <CheckCircle size={20} color={colors.text} />
              <Text style={styles.finishButtonText}>Заврши тренинг</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <Modal
        visible={!!summary}
        animationType="slide"
        transparent
        onRequestClose={handleSummaryDone}
      >
        <View style={styles.summaryOverlay}>
          <GlassSheet style={styles.summarySheet}>
            <Text style={styles.summaryTitle}>Тренингот е зачуван</Text>

            <View style={styles.summaryStatsRow}>
              <View style={styles.summaryStat}>
                <Text style={styles.summaryStatValue}>{summary?.durationMin ?? 0}</Text>
                <Text style={styles.summaryStatLabel}>ВРЕМЕТРАЕЊЕ</Text>
              </View>
              <View style={styles.summaryStat}>
                <Text style={styles.summaryStatValue}>{summary?.exercisesCount ?? 0}</Text>
                <Text style={styles.summaryStatLabel}>ВЕЖБИ</Text>
              </View>
              <View style={styles.summaryStat}>
                <Text style={styles.summaryStatValue}>{summary?.totalKg ?? 0}</Text>
                <Text style={styles.summaryStatLabel}>ВКУПНО КГ</Text>
              </View>
            </View>

            {summary && summary.prs.length > 0 && (
              <View style={styles.summaryPrList}>
                {summary.prs.map((pr, i) => (
                  <View key={`${pr.exercise_name}-${i}`} style={styles.summaryPrRow}>
                    <Trophy size={16} color={colors.primary} />
                    <Text style={styles.summaryPrText}>
                      Нов рекорд: {pr.exercise_name} {pr.weight_kg} кг × {pr.reps}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.summaryButtonsRow}>
              <TouchableOpacity
                style={styles.summaryShareButton}
                onPress={() => setShareSheetVisible(true)}
                activeOpacity={0.85}
              >
                <Text style={styles.summaryShareButtonText}>Сподели</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.summaryDoneButton}
                onPress={handleSummaryDone}
                activeOpacity={0.85}
              >
                <Text style={styles.summaryDoneButtonText}>Готово</Text>
              </TouchableOpacity>
            </View>
          </GlassSheet>
        </View>
      </Modal>

      <ShareSheet
        visible={shareSheetVisible}
        card={buildShareCard()}
        onClose={() => setShareSheetVisible(false)}
      />
    </SafeAreaView>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    height: 64,
    backgroundColor: c.background,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  closeButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -SPACING.sm,
  },
  headerTitle: {
    flex: 1,
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.lg,
    color: c.text,
    marginHorizontal: SPACING.sm,
  },
  headerProgress: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  content: {
    padding: SPACING.md,
    paddingBottom: SPACING.xl,
    gap: SPACING.md,
  },
  doneCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 24,
    padding: SPACING.xl,
    marginTop: SPACING.lg,
  },
  doneText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.md,
    color: c.textSecondary,
    textAlign: 'center',
  },
  previewCard: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.surfaceHighest,
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    width: 64,
    height: 64,
    borderRadius: 9999,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  techniqueBadge: {
    position: 'absolute',
    bottom: SPACING.sm,
    left: SPACING.sm,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 9999,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
  },
  techniqueText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    color: c.primaryLight,
    letterSpacing: 1,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  infoTextCol: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  exerciseName: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xxl,
    color: c.text,
    marginBottom: 4,
  },
  exerciseMeta: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    letterSpacing: 1,
  },
  lastSessionHint: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    marginTop: 4,
  },
  seriesCol: {
    alignItems: 'flex-end',
  },
  seriesLabel: {
    fontFamily: FONTS.headingMedium,
    fontSize: FONTS.sizes.md,
    color: c.primary,
    marginBottom: SPACING.xs,
  },
  segmentedBar: {
    flexDirection: 'row',
    gap: 4,
    width: 96,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: c.surfaceHigh,
  },
  segmentDone: {
    backgroundColor: c.primary,
  },
  segmentCurrent: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: c.primary,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  metricCard: {
    flex: 1,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  metricLabel: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    letterSpacing: 1,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  stepperButton: {
    width: 48,
    height: 48,
    borderRadius: 9999,
    backgroundColor: c.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.xxxl,
    color: c.primary,
    minWidth: 56,
    textAlign: 'center',
  },
  metricInput: {
    paddingVertical: 0,
    paddingHorizontal: SPACING.xs,
    borderBottomWidth: 1,
    borderBottomColor: c.primary,
  },
  restCard: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 24,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    gap: SPACING.md,
  },
  restLabel: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
    letterSpacing: 1,
  },
  restRing: {
    marginVertical: SPACING.xs,
  },
  restTimerText: {
    fontFamily: FONTS.headingBold,
    fontSize: 40,
    color: c.text,
  },
  restControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  restRoundButton: {
    width: 48,
    height: 48,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: c.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restRoundText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
    color: c.text,
  },
  restPauseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    height: 48,
    paddingHorizontal: SPACING.lg,
    borderRadius: 9999,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.textMuted,
  },
  restPauseText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  restHintRow: {
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  restHintText: {
    fontFamily: FONTS.body,
    fontSize: FONTS.sizes.sm,
    color: c.textMuted,
  },
  actionBar: {
    padding: SPACING.md,
    gap: SPACING.sm,
    backgroundColor: c.background,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  prevButton: {
    width: 56,
    height: 56,
    borderRadius: 9999,
    backgroundColor: c.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    height: 56,
    borderRadius: 12,
    backgroundColor: c.primary,
  },
  nextButtonDisabled: {
    opacity: 0.5,
  },
  nextButtonText: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.md,
    color: c.onPrimary,
  },
  finishButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    height: 56,
    borderRadius: 12,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: c.text,
  },
  finishButtonText: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  summaryOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  summarySheet: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xl,
    gap: SPACING.md,
  },
  summaryTitle: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.xl,
    color: c.text,
    textAlign: 'center',
  },
  summaryStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  summaryStat: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    paddingVertical: SPACING.sm,
    gap: 4,
  },
  summaryStatValue: {
    fontFamily: FONTS.headingBold,
    fontSize: FONTS.sizes.xl,
    color: c.primary,
  },
  summaryStatLabel: {
    fontFamily: FONTS.bodyBold,
    fontSize: 10,
    color: c.textMuted,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  summaryPrList: {
    gap: SPACING.xs,
  },
  summaryPrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: 'rgba(56,189,248,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.25)',
    borderRadius: 12,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.sm,
  },
  summaryPrText: {
    flex: 1,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.sm,
    color: c.text,
  },
  summaryButtonsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  summaryShareButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.text,
  },
  summaryShareButtonText: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.md,
    color: c.text,
  },
  summaryDoneButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: 12,
    backgroundColor: c.primary,
  },
  summaryDoneButtonText: {
    fontFamily: FONTS.heading,
    fontSize: FONTS.sizes.md,
    color: c.onPrimary,
  },
});

export default WorkoutExecutionScreen;
