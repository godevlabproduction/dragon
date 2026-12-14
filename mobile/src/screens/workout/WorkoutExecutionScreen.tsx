/**
 * WorkoutExecutionScreen
 *
 * Log sets, reps, and weights during workout · one set at a time with a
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
  ActivityIndicator,
  Modal,
  Platform,
} from 'react-native';
import { KeyboardAvoidingView } from '../../components/ui/KeyboardAvoidingView';
import { Image } from 'expo-image';
import * as Crypto from 'expo-crypto';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import {
  X,
  Zap,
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
import { getMainTrainerId } from '../../services/trainer';
import { queueOfflineAction, writeWorkoutLog, isOnline } from '../../services/offline';
import {
  saveSession,
  loadSession,
  clearSession,
  SavedWorkoutSession,
} from '../../services/workoutSession';
import { useAuthContext } from '../../contexts/AuthContext';
import { LoadingSpinner, CircularProgress, Button, IconButton, ConfirmSheet, useToast } from '../../components/common';
import { FONTS, SPACING, WORKOUT_REST_DEFAULT, WORKOUT_TIMER_INTERVAL, BORDER_RADIUS } from '../../utils/constants';
import { hapticSelect, hapticSuccess } from '../../utils/haptics';
import { useTheme } from '../../theme/ThemeContext';
import type { AppColors } from '../../theme/palettes';
import { GymPhoto, GYM_PHOTOS } from '../../components/ui/GymPhoto';
import { AmbientBackground, GlassSheet } from '../../components/ui/Glass';
import { usePrs } from '../../hooks/useExerciseHistory';
import { PrRecord } from '../../types/database';
import { ShareCard } from '../../types/cards';
import { formatKgMK } from '../../utils/formatters';

type RouteParams = {
  WorkoutExecution: {
    workoutId?: string;
    workoutName?: string;
    adhoc?: boolean;
  };
};

type WorkoutExecutionRouteProp = RouteProp<RouteParams, 'WorkoutExecution'>;

interface SetLog {
  set: number;
  weight_kg: number;
  reps: number;
  /**
   * True only once the client has explicitly confirmed this set (pressed
   * "Следна серија" past it). weight_kg/reps alone can't signal completion
   * because they're pre-filled from the trainer's prescription as a
   * starting suggestion — without this flag, a prescribed-but-never-touched
   * set (or a whole skipped exercise) would look identical to a genuinely
   * completed one.
   */
  done: boolean;
  /** The client changed the pre-filled reps or weight of this set themselves. */
  touched?: boolean;
}

/** A set worth keeping: confirmed, or entered by the client but not confirmed yet. */
const isLoggedSet = (s: SetLog) => s.reps > 0 && (s.done || !!s.touched);

/** Write one value into a set · only a real change counts as the client's own entry. */
const withSetValue = (s: SetLog, field: 'weight_kg' | 'reps', value: number): SetLog =>
  s[field] === value ? s : { ...s, [field]: value, touched: true };

interface SummaryPr {
  exercise_name: string;
  weight_kg: number;
  reps: number;
  prev_weight_kg: number | null;
}

interface WorkoutSummary {
  durationMin: number;
  exercisesCount: number;
  setsCount: number;
  prs: SummaryPr[];
}

/** Set-count bounds for adhoc exercises: 1–50 (stepper walks 1-by-1, typing allows more). */
const clampSets = (n: number) => Math.min(50, Math.max(1, n));

/** First number in a per-set reps target ("8-10" → 8, "10" → 10, "AMRAP" → null). */
const leadingNumber = (text: string | null | undefined): number | null => {
  if (!text) return null;
  const match = text.match(/\d+/);
  return match ? Number(match[0]) : null;
};

/**
 * Compares what was actually logged against the trainer's per-set
 * prescription (set_details) and builds a coach_report ShareCard, one entry
 * per exercise that had a prescription. Returns null when the workout
 * carries no prescriptions at all (nothing to compare, so nothing to send).
 */
const buildWorkoutReport = (
  workout: any,
  exerciseLogs: { [exerciseId: string]: SetLog[] },
  durationMin: number
): any | null => {
  if (!workout?.workout_exercises) return null;
  const exercises: any[] = [];

  for (const we of workout.workout_exercises) {
    const setDetails: any[] = we.set_details || [];
    if (!setDetails.length) continue;
    const logs = exerciseLogs[we.exercise?.id] || [];
    const loggedSets = logs.filter((s) => s.done);
    if (!loggedSets.length) continue;

    let weightDeltaSum = 0;
    let weightDeltaCount = 0;
    let repsDeltaSum = 0;
    let repsDeltaCount = 0;
    logs.forEach((s, i) => {
      if (!s.done) return;
      const target = setDetails[i];
      if (!target) return;
      if (target.weight_kg != null && s.weight_kg > 0) {
        weightDeltaSum += s.weight_kg - target.weight_kg;
        weightDeltaCount += 1;
      }
      const targetReps = leadingNumber(target.reps);
      if (targetReps != null && s.reps > 0) {
        repsDeltaSum += s.reps - targetReps;
        repsDeltaCount += 1;
      }
    });

    exercises.push({
      name: we.exercise?.name_mk || 'Вежба',
      sets_logged: loggedSets.length,
      sets_total: we.sets,
      weight_delta_kg: weightDeltaCount > 0 ? Math.round((weightDeltaSum / weightDeltaCount) * 10) / 10 : null,
      reps_delta: repsDeltaCount > 0 ? Math.round((repsDeltaSum / repsDeltaCount) * 10) / 10 : null,
    });
  }

  if (!exercises.length) return null;
  return {
    type: 'coach_report',
    v: 1,
    workout_name: workout.name,
    date: new Date().toISOString(),
    duration_min: durationMin,
    exercises,
  };
};

/** Best-effort: find (or create) the client's conversation with the trainer
 * and drop the completion report in as a rich, tappable card (same
 * ShareCard mechanism as workout/PR shares) rather than a text wall. Never
 * throws · a messaging hiccup must not block the workout summary showing. */
const notifyCoachOfCompletion = async (userId: string, reportCard: any) => {
  try {
    let conv: { id: string; trainer_id: string } | null = null;
    const { data: existing } = await supabase
      .from('conversations')
      .select('id, trainer_id')
      .eq('user_id', userId)
      .maybeSingle();
    conv = existing as { id: string; trainer_id: string } | null;

    if (!conv) {
      const trainerId = await getMainTrainerId();
      if (!trainerId) return;
      const { data: created } = await supabase
        .from('conversations')
        .insert({ user_id: userId, trainer_id: trainerId })
        .select('id, trainer_id')
        .single();
      conv = created as { id: string; trainer_id: string } | null;
    }
    if (!conv) return;

    await supabase.from('messages').insert({
      conversation_id: conv.id,
      sender_id: userId,
      recipient_id: conv.trainer_id,
      content: '',
      card: reportCard,
    });
  } catch (err) {
    console.error('❌ Error notifying coach of workout completion:', err);
  }
};

const formatRestTime = (totalSeconds: number): string => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

/**
 * RestCountdown (P37) · owns the per-second interval and its own countdown
 * state so the ticking no longer re-renders the whole execution screen.
 * The parent only starts it (mount) and reacts to onDone / skip.
 */
interface RestCountdownProps {
  total: number;
  onDone: () => void;
  styles: ReturnType<typeof makeStyles>;
  colors: AppColors;
}

const RestCountdown: React.FC<RestCountdownProps> = React.memo(
  ({ total, onDone, styles, colors }) => {
    const [seconds, setSeconds] = useState(total);
    const [paused, setPaused] = useState(false);
    // Counts against a fixed end time, not by ticks: timers stop while the
    // phone is locked, and the rest must not stretch because of that.
    const endsAtRef = useRef(Date.now() + total * 1000);

    useEffect(() => {
      if (paused) return;
      const id = setInterval(() => {
        setSeconds(Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000)));
      }, WORKOUT_TIMER_INTERVAL / 2);
      return () => clearInterval(id);
    }, [paused]);

    const shift = (delta: number) => {
      const next = Math.max(0, seconds + delta);
      endsAtRef.current = Date.now() + next * 1000;
      setSeconds(next);
    };

    const togglePause = () => {
      if (paused) endsAtRef.current = Date.now() + seconds * 1000;
      setPaused(!paused);
    };

    useEffect(() => {
      if (seconds === 0) onDone();
    }, [seconds, onDone]);

    return (
      <View style={styles.restCard}>
        <Text style={styles.restLabel}>ВРЕМЕ ЗА ОДМОР</Text>
        <CircularProgress
          value={seconds}
          maxValue={Math.max(total, 1)}
          size={160}
          strokeWidth={6}
          colors={[colors.primary]}
          style={styles.restRing}
        >
          <Text style={styles.restTimerText}>{formatRestTime(seconds)}</Text>
        </CircularProgress>

        <View style={styles.restControls}>
          <TouchableOpacity
            style={styles.restRoundButton}
            onPress={() => shift(-10)}
            activeOpacity={0.7}
          >
            <Text style={styles.restRoundText}>-10с</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.restPauseButton}
            onPress={togglePause}
            activeOpacity={0.7}
          >
            {paused ? (
              <Play size={18} color={colors.text} />
            ) : (
              <Pause size={18} color={colors.text} />
            )}
            <Text style={styles.restPauseText}>
              {paused ? 'ПРОДОЛЖИ' : 'ПАУЗА'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.restRoundButton}
            onPress={() => shift(10)}
            activeOpacity={0.7}
          >
            <Text style={styles.restRoundText}>+10с</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }
);

const WorkoutExecutionScreen: React.FC = () => {
  const route = useRoute<WorkoutExecutionRouteProp>();
  const navigation = useNavigation();
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const styles = React.useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const { workoutId, adhoc } = route.params;

  const [workout, setWorkout] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const addAdhocExercise = (exercise: any, sets: number) => {
    hapticSelect();
    setWorkout((prev: any) => {
      const already = (prev?.workout_exercises ?? []).some((we: any) => we.exercise.id === exercise.id);
      if (already) return prev;
      const we = {
        id: `adhoc-${exercise.id}`,
        exercise_id: exercise.id,
        sets,
        reps: '10',
        rest_seconds: 90,
        order_index: (prev?.workout_exercises?.length ?? 0) + 1,
        exercise,
      };
      return { ...prev, workout_exercises: [...(prev?.workout_exercises ?? []), we] };
    });
    setExerciseLogs(prev => ({
      ...prev,
      [exercise.id]: prev[exercise.id] ?? Array.from({ length: sets }, (_, i) => ({ set: i + 1, weight_kg: 0, reps: 0, done: false })),
    }));
  };

  const openPicker = () => {
    (navigation as any).navigate('AdhocExercisePicker', {
      addedExerciseIds: (workout?.workout_exercises ?? []).map((we: any) => we.exercise.id),
      initialSets: 3,
      onPick: addAdhocExercise,
    });
  };
  const [exerciseLogs, setExerciseLogs] = useState<{
    [exerciseId: string]: SetLog[];
  }>({});
  const [saving, setSaving] = useState(false);
  // One id per session, reused by every save attempt (see writeWorkoutLog).
  const logIdRef = useRef<string>(Crypto.randomUUID());
  // Settable so a restored session keeps its original start time (duration
  // math and the saved started_at both read from here).
  const [startTime, setStartTime] = useState(new Date().toISOString());
  // Hint text per exercise id, e.g. "Минатиот пат: 80кг × 8" · purely
  // presentational, does not affect what gets saved.
  const [lastSessionHints, setLastSessionHints] = useState<{
    [exerciseId: string]: string;
  }>({});

  // --- Post-workout summary + PR detection (presentation only · none of
  // this affects the workout_logs / workout_log_exercises writes above).
  const { prs, loading: prsLoading, failed: prsFailed } = usePrs();
  // Baseline PRs as they stood *before* this workout's save · captured once
  // from the first successful `prs` load and never touched again, so a
  // refetch triggered after saveWorkoutLog can't make every top set look
  // like a "new" PR. `baselineLoaded` flips true on that first load even if
  // `prs` is empty (empty-after-load legitimately means "no prior PRs");
  // until then PR detection is skipped entirely so a finish that beats the
  // fetch can't falsely report every weighted set as a record.
  const prsByExercise = useRef<Map<string, PrRecord>>(new Map());
  const baselineLoaded = useRef(false);
  const [summary, setSummary] = useState<WorkoutSummary | null>(null);

  useEffect(() => {
    if (!prsLoading && !prsFailed && !baselineLoaded.current) {
      prsByExercise.current = new Map(prs.map((p) => [p.exercise_id, p]));
      baselineLoaded.current = true;
    }
  }, [prsLoading, prsFailed, prs]);

  // --- Visual/navigation-only state: which set is currently on screen and
  // the rest timer that runs between sets. None of this affects what gets
  // written to workout_logs · that still comes entirely from exerciseLogs.
  const [currentWeIndex, setCurrentWeIndex] = useState(0);
  const [currentSetIndex, setCurrentSetIndex] = useState(0);
  const [restActive, setRestActive] = useState(false);
  const [restTotal, setRestTotal] = useState(0);
  // Bumped on every rest start so RestCountdown remounts with a fresh count
  // even when two consecutive sets share the same rest duration.
  const [restNonce, setRestNonce] = useState(0);
  // Inline typed entry for the big reps/weight values (fix #2)
  const [editingField, setEditingField] = useState<'reps' | 'weight_kg' | null>(null);
  const [editingValue, setEditingValue] = useState('');
  // Re-entrancy guard for pointer moves (fix #3): blocks rapid double-taps
  // from advancing twice; released once the pointer state actually changes.
  const advancingRef = useRef(false);

  useEffect(() => {
    advancingRef.current = false;
  }, [currentWeIndex, currentSetIndex]);

  // --- Exit guard (fix: back must not silently discard a session). Any set
  // with logged data · or an adhoc session that already has exercises -
  // requires an explicit "Отфрли" before the screen may be removed. Covers
  // the header ✕, Android hardware back, and gesture pops alike via the
  // navigation 'beforeRemove' listener.
  const [exitConfirm, setExitConfirm] = useState(false);
  // The unconfirmed set with suggested values the client is asked about on finish.
  const [suggestedSet, setSuggestedSet] = useState<{ reps: number; weight_kg: number } | null>(null);
  const hasLoggedData = React.useMemo(
    () => Object.values(exerciseLogs).some((sets) => sets.some(isLoggedSet)),
    [exerciseLogs]
  );
  const sessionDirty =
    hasLoggedData || (!!adhoc && (workout?.workout_exercises?.length ?? 0) > 0);
  const sessionDirtyRef = useRef(sessionDirty);
  useEffect(() => {
    sessionDirtyRef.current = sessionDirty;
  }, [sessionDirty]);
  const allowLeaveRef = useRef(false);
  const pendingLeaveActionRef = useRef<any>(null);
  // Flips true once the session ends (saved or abandoned) · blocks any
  // still-pending debounced autosave from resurrecting a cleared session.
  const sessionClosedRef = useRef(false);

  useEffect(() => {
    const unsubscribe = (navigation as any).addListener('beforeRemove', (e: any) => {
      if (allowLeaveRef.current || !sessionDirtyRef.current) return;
      e.preventDefault();
      pendingLeaveActionRef.current = e.data.action;
      setExitConfirm(true);
    });
    return unsubscribe;
  }, [navigation]);

  const confirmExit = () => {
    setExitConfirm(false);
    allowLeaveRef.current = true;
    // Confirmed abandon · the persisted session must not offer a resume.
    sessionClosedRef.current = true;
    clearSession();
    const action = pendingLeaveActionRef.current;
    pendingLeaveActionRef.current = null;
    if (action) {
      (navigation as any).dispatch(action);
    } else {
      navigation.goBack();
    }
  };

  // --- Adhoc session editing: pending confirmations for destructive edits
  // (removing an exercise / trimming sets that already carry logged data).
  const [removeConfirm, setRemoveConfirm] = useState<{
    weId: string;
    exerciseId: string;
    name: string;
  } | null>(null);
  const [trimConfirm, setTrimConfirm] = useState<{
    weId: string;
    exerciseId: string;
    newCount: number;
  } | null>(null);

  // Applies a new set count to one exercise: workout_exercises.sets drives
  // the "Сет X од Y" math, exerciseLogs drives what gets saved · both must
  // grow/shrink together, and the on-screen set index must stay in range.
  const applySetCount = (weId: string, exerciseId: string, newCount: number) => {
    setWorkout((prev: any) => ({
      ...prev,
      workout_exercises: (prev?.workout_exercises ?? []).map((we: any) =>
        we.id === weId ? { ...we, sets: newCount } : we
      ),
    }));
    setExerciseLogs((prev) => {
      const cur = prev[exerciseId] ?? [];
      const next =
        cur.length >= newCount
          ? cur.slice(0, newCount)
          : [
              ...cur,
              ...Array.from({ length: newCount - cur.length }, (_, i) => ({
                set: cur.length + i + 1,
                weight_kg: 0,
                reps: 0,
                done: false,
              })),
            ];
      return { ...prev, [exerciseId]: next };
    });
    setCurrentSetIndex((i) => Math.min(i, newCount - 1));
  };

  // Rebuilds the full session (exercises, logged sets, pointer, start time)
  // from the persisted snapshot · no refetch needed, so resume works offline.
  const restoreFromSession = (saved: SavedWorkoutSession) => {
    setWorkout({
      id: saved.workoutId,
      name: saved.workoutName,
      workout_exercises: saved.exercises ?? [],
    });
    // Defensive: a session saved before the `done` flag existed won't have
    // it in storage · treat any such set as not-yet-confirmed rather than
    // letting `undefined` silently pass truthiness checks as "done".
    const restoredLogs: { [exerciseId: string]: SetLog[] } = {};
    for (const [exerciseId, sets] of Object.entries(saved.exerciseLogs ?? {})) {
      restoredLogs[exerciseId] = sets.map((s) => ({ ...s, done: !!s.done }));
    }
    setExerciseLogs(restoredLogs);
    setStartTime(saved.startedAt);
    if (saved.logId) logIdRef.current = saved.logId;
    setCurrentWeIndex(saved.currentWeIndex ?? 0);
    setCurrentSetIndex(saved.currentSetIndex ?? 0);
    setLoading(false);
    toast.info('Тренингот е продолжен каде што застана');
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Session survival: a saved unfinished session (<12h) that matches this
      // route (same workoutId, or both adhoc) restores silently. A saved
      // session for a DIFFERENT workout stays untouched on disk.
      const saved = await loadSession(user?.id);
      if (cancelled) return;
      const matches =
        !!saved && (adhoc ? saved.adhoc : !saved.adhoc && saved.workoutId === workoutId);
      if (matches && saved) {
        restoreFromSession(saved);
        return;
      }
      if (adhoc) {
        // Free workout: start from an empty session; exercises get added live.
        setWorkout({ id: null, name: 'Слободен тренинг', workout_exercises: [] });
        setExerciseLogs({});
        setLoading(false);
        return;
      }
      fetchWorkout();
    })();
    return () => {
      cancelled = true;
    };
  }, [workoutId]);

  // Debounced session autosave (~500ms) · fires on set completion/edits,
  // exercise add/remove, sets-count changes, and pointer moves. Gated on
  // sessionDirty so a pristine open never overwrites another saved session.
  useEffect(() => {
    if (loading || sessionClosedRef.current || !sessionDirty || !workout) return;
    const id = setTimeout(() => {
      if (sessionClosedRef.current) return;
      saveSession({
        userId: user?.id,
        logId: logIdRef.current,
        workoutId: adhoc ? null : workoutId ?? null,
        workoutName: workout.name ?? 'Тренинг',
        adhoc: !!adhoc,
        startedAt: startTime,
        savedAt: Date.now(),
        exercises: workout.workout_exercises ?? [],
        exerciseLogs,
        currentWeIndex,
        currentSetIndex,
      });
    }, 500);
    return () => clearTimeout(id);
  }, [
    loading,
    sessionDirty,
    workout,
    exerciseLogs,
    currentWeIndex,
    currentSetIndex,
    startTime,
    adhoc,
    workoutId,
  ]);

  // The countdown itself (interval + seconds state) lives inside the
  // memoized RestCountdown child; the parent only mounts/unmounts it.
  const handleRestDone = React.useCallback(() => {
    setRestActive(false);
  }, []);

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

      // Initialize exercise logs · pre-fill weight/reps from the trainer's
      // per-set prescription (set_details) when given, as a starting
      // suggestion. Overwritten below by the client's own last-session
      // numbers where those exist, since real progress outranks the plan.
      const initialLogs: { [key: string]: SetLog[] } = {};
      // exercise_id -> per-set trainer prescription, so the last-session
      // merge below can tell "the coach specifically set this" apart from
      // "nothing was prescribed" and never silently overwrite the former.
      const prescribedByExercise: { [exerciseId: string]: any[] } = {};
      data.workout_exercises.forEach((we: any) => {
        prescribedByExercise[we.exercise.id] = we.set_details || [];
        initialLogs[we.exercise.id] = Array.from(
          { length: we.sets },
          (_, i) => ({
            set: i + 1,
            weight_kg: we.set_details?.[i]?.weight_kg ?? 0,
            reps: leadingNumber(we.set_details?.[i]?.reps) ?? 0,
            done: false,
          })
        );
      });
      setExerciseLogs(initialLogs);

      // Pre-fill from the user's most recent completed session of this same
      // workout. Best-effort only · any failure here silently falls back to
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
                const prescribed = prescribedByExercise[le.exercise_id] || [];
                if (prevSets && lastSets.length > 0) {
                  updated[le.exercise_id] = prevSets.map((s, i) => {
                    const match =
                      lastSets.find((ls: any) => ls.set === s.set) ||
                      lastSets[i];
                    if (!match) return s;
                    // The trainer's own prescription for THIS set wins over
                    // whatever the client happened to log last time · it's
                    // a deliberate current instruction, not a stale guess.
                    const setPrescription = prescribed[i];
                    const hasPrescribedWeight = setPrescription?.weight_kg != null;
                    const hasPrescribedReps = !!setPrescription?.reps;
                    return {
                      ...s,
                      weight_kg:
                        !hasPrescribedWeight && typeof match.weight_kg === 'number'
                          ? match.weight_kg
                          : s.weight_kg,
                      reps:
                        !hasPrescribedReps && typeof match.reps === 'number' ? match.reps : s.reps,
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
        // Silent fallback · keep the zeroed-out initialLogs already set.
      }
    } catch (error) {
      toast.error('Неуспешно вчитување на тренингот. Обидете се повторно.');
      allowLeaveRef.current = true;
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

      updated[exerciseId] = updated[exerciseId].map((s, i) =>
        i === setIndex ? withSetValue(s, field, parseFloat(value) || 0) : s
      );
      return updated;
    });
  };

  /** Confirm a set as done · besides this, only finishing the workout flips the flag. */
  const markSetDone = (exerciseId: string, setIndex: number) => {
    setExerciseLogs((prev) => {
      const sets = prev[exerciseId];
      if (!sets || !sets[setIndex] || sets[setIndex].done) return prev;
      const updated = { ...prev };
      updated[exerciseId] = sets.map((s, i) => (i === setIndex ? { ...s, done: true } : s));
      return updated;
    });
  };

  /**
   * `currentSet` is the answer for a set on screen that still holds only the
   * suggested values · without an answer the client is asked first.
   */
  const handleComplete = (currentSet?: 'keep' | 'skip') => {
    // A value still being typed counts too · the input may not have blurred.
    const typed = typedValue();
    let enteredLogs = exerciseLogs;
    if (typed && currentWe) {
      commitEditing();
      const exerciseId = currentWe.exercise.id;
      enteredLogs = {
        ...exerciseLogs,
        [exerciseId]: (exerciseLogs[exerciseId] ?? []).map((s, i) =>
          i === currentSetIndex ? withSetValue(s, typed.field, typed.value) : s
        ),
      };
    }

    const onScreen = currentWe ? enteredLogs[currentWe.exercise.id]?.[currentSetIndex] : undefined;
    if (onScreen && onScreen.reps > 0 && !isLoggedSet(onScreen)) {
      if (!currentSet) {
        setSuggestedSet({ reps: onScreen.reps, weight_kg: onScreen.weight_kg });
        return;
      }
      if (currentSet === 'keep') {
        enteredLogs = {
          ...enteredLogs,
          [currentWe.exercise.id]: enteredLogs[currentWe.exercise.id].map((s, i) =>
            i === currentSetIndex ? { ...s, done: true } : s
          ),
        };
      }
    }

    // Finishing straight after entering a set, without "Следна серија", must
    // not drop it · sets that only hold pre-filled values stay out.
    const finalLogs: { [exerciseId: string]: SetLog[] } = {};
    for (const [exerciseId, sets] of Object.entries(enteredLogs)) {
      finalLogs[exerciseId] = sets.map(({ touched, ...s }) => ({
        ...s,
        done: isLoggedSet({ ...s, touched }),
      }));
    }

    // An empty workout must not be saveable · require at least one logged set.
    if (!Object.values(finalLogs).some((sets) => sets.some((s) => s.done))) {
      toast.error('Забележете барем една серија пред да завршите.');
      return;
    }

    saveWorkoutLog(finalLogs);
  };

  // Lookup against this screen's already-loaded exercise list · no extra
  // fetch needed since `workout.workout_exercises` carries the joined
  // `exercise` row for every exercise in this workout.
  const exerciseNameById = (exerciseId: string): string => {
    const we = (workout?.workout_exercises ?? []).find(
      (w: any) => w.exercise?.id === exerciseId
    );
    return we?.exercise?.name_mk ?? 'Вежба';
  };

  const saveWorkoutLog = async (finalLogs: { [exerciseId: string]: SetLog[] }) => {
    setSaving(true);

    try {
      const logPayload = {
        id: logIdRef.current,
        user_id: user?.id,
        workout_id: adhoc ? null : workoutId,
        started_at: startTime,
        completed_at: new Date().toISOString(),
        exercises: Object.entries(finalLogs)
          .map(([exerciseId, sets]) => ({
            exercise_id: exerciseId,
            sets_completed: sets.filter((set) => set.done),
          }))
          .filter((e) => e.sets_completed.length > 0),
      };

      let queuedOffline = false;
      try {
        await writeWorkoutLog(logPayload);
      } catch (saveError) {
        // No network → queue the whole workout, sets included, and proceed to
        // the summary as a success. A genuine server error while online is NOT
        // queued · it surfaces so the user can retry, with the session intact.
        if (await isOnline()) {
          toast.error('Неуспешно зачувување на тренингот. Обидете се повторно.');
          return;
        }
        await queueOfflineAction('workout_log', logPayload);
        queuedOffline = true;
        toast.info('Нема интернет · тренингот ќе се зачува автоматски');
      }

      // Build the post-workout summary · duration, totals, and any new PRs
      // against the baseline captured on mount. Purely presentational: the
      // rows above already wrote everything that needs to be saved.
      const durationMin = Math.max(
        1,
        Math.round((Date.now() - new Date(startTime).getTime()) / 60000)
      );
      const allSets = Object.values(finalLogs).flat();
      const setsCount = allSets.filter((s) => s.done).length;
      const exercisesCount = Object.values(finalLogs).filter((sets) =>
        sets.some((s) => s.done)
      ).length;

      // If the PR baseline never loaded (finish beat the fetch on a slow
      // network), skip PR detection entirely rather than falsely reporting
      // every weighted set as a new record against an empty baseline.
      const newPrs: SummaryPr[] = !baselineLoaded.current
        ? []
        : Object.entries(finalLogs).flatMap(([exerciseId, sets]) => {
            const top = sets
              .filter((s) => s.done && s.weight_kg > 0)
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

      // Saved (or queued) · the persisted crash-recovery session is done.
      sessionClosedRef.current = true;
      await clearSession();

      // Coach-prescribed workouts only (never adhoc) · fire-and-forget, a
      // messaging hiccup must never block the summary screen from showing.
      if (!queuedOffline && !adhoc && user?.id && workout) {
        const report = buildWorkoutReport(workout, finalLogs, durationMin);
        if (report) notifyCoachOfCompletion(user.id, report);
      }

      hapticSuccess();
      setSummary({ durationMin, exercisesCount, setsCount, prs: newPrs });
    } catch (error) {
      toast.error('Неуспешно зачувување на тренингот. Обидете се повторно.');
    } finally {
      setSaving(false);
    }
  };

  const handleSummaryDone = () => {
    // The session is saved · the exit guard must not intercept this reset.
    allowLeaveRef.current = true;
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
      sets_completed: summary.setsCount,
      prs: summary.prs.map((p) => ({
        exercise_name: p.exercise_name,
        weight_kg: p.weight_kg,
        reps: p.reps,
      })),
    };
  };

  const handleClose = () => {
    // Just pop · the 'beforeRemove' guard above shows the ConfirmSheet when
    // the session has anything worth keeping, so ✕ and hardware back behave
    // identically.
    navigation.goBack();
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

  // Completion is a *past-the-end* pointer state (currentWeIndex beyond the
  // last exercise), entered only by pressing "Следна серија" on the final
  // set. The old `isLastSetOfExercise && isLastExercise` form went true
  // while the final set was still on screen, so "Сет N од N" was never
  // shown or loggable. As a bonus, an exercise added after completion
  // (adhoc) lands exactly at the past-the-end index and takes over cleanly.
  const isLastSetOfExercise = !!currentWe && currentSetIndex >= currentWe.sets - 1;
  const isWorkoutComplete = !currentWe;

  const adjustReps = (delta: number) => {
    if (!currentWe) return;
    hapticSelect();
    const next = Math.max(0, (currentLog?.reps || 0) + delta);
    updateSet(currentWe.exercise.id, currentSetIndex, 'reps', next.toString());
  };

  const adjustWeight = (delta: number) => {
    if (!currentWe) return;
    hapticSelect();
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

  const typedValue = (): { field: 'reps' | 'weight_kg'; value: number } | null => {
    if (!editingField) return null;
    const parsed = parseFloat(editingValue.replace(',', '.'));
    if (isNaN(parsed) || !isFinite(parsed) || parsed < 0) return null;
    return { field: editingField, value: editingField === 'reps' ? Math.round(parsed) : parsed };
  };

  const commitEditing = () => {
    const typed = typedValue();
    if (currentWe && typed) {
      updateSet(currentWe.exercise.id, currentSetIndex, typed.field, typed.value.toString());
    }
    setEditingField(null);
    setEditingValue('');
  };

  const isFirstSet = currentWeIndex === 0 && currentSetIndex === 0;

  const handlePrevSet = () => {
    if (isFirstSet || advancingRef.current) return;
    advancingRef.current = true;
    commitEditing();

    if (currentSetIndex > 0) {
      setCurrentSetIndex((i) => i - 1);
    } else {
      const prevWe = sortedExercises[currentWeIndex - 1];
      setCurrentWeIndex((i) => i - 1);
      setCurrentSetIndex(Math.max(0, (prevWe?.sets || 1) - 1));
    }

    // Going back is a correction, not a completed set · stop any rest timer.
    setRestActive(false);
  };

  /**
   * Where to go after the last set of an exercise: forward to the next one with
   * sets left, then around to anything skipped earlier. Null only when every
   * set is done, so the "all exercises finished" screen never shows early.
   */
  const findNextOpenExercise = (): { weIndex: number; setIndex: number } | null => {
    const count = sortedExercises.length;
    for (let step = 1; step <= count; step += 1) {
      const weIndex = (currentWeIndex + step) % count;
      const we = sortedExercises[weIndex];
      const isCurrentExercise = we.exercise.id === currentWe.exercise.id;
      const sets = (exerciseLogs[we.exercise.id] ?? []).slice(0, we.sets);
      const setIndex = sets.findIndex(
        (s, i) => !s.done && !(isCurrentExercise && i === currentSetIndex)
      );
      if (setIndex !== -1) return { weIndex, setIndex };
      // The same exercise listed twice shares one set of logs · still show its
      // second turn instead of treating it as already finished.
      const isRepeat = sortedExercises
        .slice(0, weIndex)
        .some((other) => other.exercise.id === we.exercise.id);
      if (step === 1 && weIndex > currentWeIndex && isRepeat) return { weIndex, setIndex: 0 };
    }
    return null;
  };

  const handleNextSet = () => {
    if (!currentWe || advancingRef.current) return;
    const typed = typedValue();
    const reps = typed?.field === 'reps' ? typed.value : currentLog?.reps ?? 0;
    if (reps <= 0) {
      toast.error('Внесете повторувања за оваа серија.');
      return;
    }
    advancingRef.current = true;
    commitEditing();
    markSetDone(currentWe.exercise.id, currentSetIndex);

    const next = isLastSetOfExercise ? findNextOpenExercise() : null;
    const finishingWorkout = isLastSetOfExercise && !next;

    if (isLastSetOfExercise) {
      setCurrentWeIndex(next ? next.weIndex : sortedExercises.length);
      setCurrentSetIndex(next ? next.setIndex : 0);
    } else {
      setCurrentSetIndex((i) => i + 1);
    }

    // Rest runs between sets only · never into the completion screen.
    if (finishingWorkout) {
      setRestActive(false);
      return;
    }

    // Per-set rest (set_details) overrides the exercise's flat rest_seconds
    // when the trainer prescribed a specific rest for the set just done.
    const perSetRest = currentWe.set_details?.[currentSetIndex]?.rest_seconds;
    setRestTotal(perSetRest ?? currentWe.rest_seconds ?? WORKOUT_REST_DEFAULT);
    setRestNonce((n) => n + 1);
    setRestActive(true);
  };

  /**
   * Jump straight to another exercise in the workout · e.g. the next
   * machine is free but this one isn't, so the client wants to come back
   * to it later instead of being stuck waiting. Resumes at the first
   * not-yet-logged set for that exercise rather than always restarting at
   * set 1, so returning to a partially-done exercise picks up where it
   * was left off.
   */
  const handleJumpToExercise = (index: number) => {
    if (index === currentWeIndex || advancingRef.current) return;
    commitEditing();
    setRestActive(false);

    const target = sortedExercises[index];
    const logs = target ? exerciseLogs[target.exercise.id] ?? [] : [];
    const firstOpenSet = logs.findIndex((s) => !s.done);
    const resumeSetIndex = firstOpenSet === -1 ? 0 : firstOpenSet;

    setCurrentWeIndex(index);
    setCurrentSetIndex(target ? Math.min(resumeSetIndex, Math.max(target.sets - 1, 0)) : 0);
  };

  // --- Adhoc-only mid-session edits on the current exercise.
  const requestSetCount = (newCount: number) => {
    if (!currentWe) return;
    const clamped = clampSets(newCount);
    if (clamped === currentWe.sets) return;
    hapticSelect();
    const logs = exerciseLogs[currentWe.exercise.id] ?? [];
    const trimmedHasData =
      clamped < currentWe.sets &&
      logs.slice(clamped).some(isLoggedSet);
    if (trimmedHasData) {
      setTrimConfirm({
        weId: currentWe.id,
        exerciseId: currentWe.exercise.id,
        newCount: clamped,
      });
      return;
    }
    applySetCount(currentWe.id, currentWe.exercise.id, clamped);
  };

  const performRemoveExercise = (weId: string, exerciseId: string) => {
    const removedIndex = sortedExercises.findIndex((we) => we.id === weId);
    if (removedIndex === -1) return;
    const newLength = sortedExercises.length - 1;
    setWorkout((prev: any) => ({
      ...prev,
      workout_exercises: (prev?.workout_exercises ?? []).filter(
        (we: any) => we.id !== weId
      ),
    }));
    setExerciseLogs((prev) => {
      const { [exerciseId]: _removed, ...rest } = prev;
      return rest;
    });
    if (newLength === 0) {
      // Back to the empty-adhoc state, ready for a fresh first exercise.
      setCurrentWeIndex(0);
      setCurrentSetIndex(0);
      return;
    }
    const next = Math.min(
      removedIndex < currentWeIndex ? currentWeIndex - 1 : currentWeIndex,
      newLength - 1
    );
    setCurrentWeIndex(next);
    setCurrentSetIndex(0);
  };

  const requestRemoveExercise = () => {
    if (!currentWe) return;
    hapticSelect();
    const logs = exerciseLogs[currentWe.exercise.id] ?? [];
    if (logs.some(isLoggedSet)) {
      setRemoveConfirm({
        weId: currentWe.id,
        exerciseId: currentWe.exercise.id,
        name: currentWe.exercise.name_mk,
      });
      return;
    }
    performRemoveExercise(currentWe.id, currentWe.exercise.id);
  };

  const muscleGroups: string[] = currentWe?.exercise?.muscle_groups ?? [];

  return (
    <View style={styles.root}>
      <AmbientBackground />
      <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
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
          {sortedExercises.length > 0
            ? `${Math.min(currentWeIndex + 1, sortedExercises.length)}/${sortedExercises.length}`
            : ''}
        </Text>
      </View>

      {/* Always-visible exercise strip · tap any exercise to jump straight
          to it (e.g. a machine is occupied, do another one and come back).
          Kept outside the scroll area so it's never hidden. */}
      {sortedExercises.length > 1 && !isWorkoutComplete && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.exerciseStripContent}
          style={styles.exerciseStrip}
        >
          {sortedExercises.map((we, index) => {
            const logs = exerciseLogs[we.exercise.id] ?? [];
            const doneSets = logs.filter((s) => s.done).length;
            const isDone = doneSets >= we.sets;
            const isCurrent = index === currentWeIndex;
            return (
              <TouchableOpacity
                key={we.id}
                style={[styles.stripChip, isCurrent && styles.stripChipActive]}
                onPress={() => handleJumpToExercise(index)}
                activeOpacity={0.7}
              >
                {isDone ? (
                  <CheckCircle size={14} color={isCurrent ? colors.onPrimary : colors.primary} />
                ) : (
                  <Text style={[styles.stripChipIndex, isCurrent && styles.stripChipIndexActive]}>
                    {index + 1}
                  </Text>
                )}
                <Text
                  style={[styles.stripChipText, isCurrent && styles.stripChipTextActive]}
                  numberOfLines={1}
                >
                  {we.exercise.name_mk}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {adhoc && sortedExercises.length === 0 ? (
          <View style={styles.doneCard}>
            <Dumbbell size={40} color={colors.primary} />
            <Text style={styles.doneText}>
              Слободен тренинг · додади ја првата вежба и почни.
            </Text>
            <Button
              title="Додади вежба"
              onPress={openPicker}
              variant="primary"
              fullWidth
            />
          </View>
        ) : isWorkoutComplete ? (
          <View style={styles.doneCard}>
            <CheckCircle size={40} color={colors.primary} />
            <Text style={styles.doneText}>
              Ги завршивте сите вежби. Притиснете „Заврши тренинг“ за да го
              зачувате тренингот.
            </Text>
            {adhoc && (
              <Button
                title="Додади уште вежба"
                onPress={openPicker}
                variant="outline"
                fullWidth
              />
            )}
          </View>
        ) : (
          <>
            {/* Exercise preview · tap to open the exercise's technique video */}
            <TouchableOpacity
              style={styles.previewCard}
              activeOpacity={0.85}
              onPress={() =>
                (navigation as any).navigate('ExerciseDetail', { exerciseId: currentWe.exercise.id })
              }
              accessibilityRole="button"
              accessibilityLabel={`Отвори видео за ${currentWe.exercise.name_mk}`}
            >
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
              {adhoc && (
                <IconButton
                  label="Отстрани вежба"
                  onPress={requestRemoveExercise}
                  size={32}
                  style={styles.removeExerciseButton}
                >
                  <X size={16} color={colors.text} />
                </IconButton>
              )}
            </TouchableOpacity>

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
                {(() => {
                  const target = currentWe.set_details?.[currentSetIndex];
                  if (!target || (target.weight_kg == null && !target.reps && target.rest_seconds == null)) {
                    return null;
                  }
                  const parts = [
                    target.weight_kg != null ? `${target.weight_kg}кг` : null,
                    target.reps ? `${target.reps} повт.` : null,
                    target.rest_seconds != null ? `${target.rest_seconds}сек одмор` : null,
                  ].filter(Boolean);
                  return <Text style={styles.lastSessionHint}>Цел од тренерот: {parts.join(' · ')}</Text>;
                })()}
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
                {adhoc && (
                  <View style={styles.setCountRow}>
                    <IconButton
                      label="Намали серии"
                      onPress={() => requestSetCount(currentWe.sets - 1)}
                      disabled={currentWe.sets <= 1}
                      size={28}
                      style={styles.setCountButton}
                    >
                      <Minus size={14} color={colors.text} />
                    </IconButton>
                    <Text style={styles.setCountValue}>{currentWe.sets}</Text>
                    <IconButton
                      label="Зголеми серии"
                      onPress={() => requestSetCount(currentWe.sets + 1)}
                      disabled={currentWe.sets >= 50}
                      size={28}
                      style={styles.setCountButton}
                    >
                      <Plus size={14} color={colors.text} />
                    </IconButton>
                  </View>
                )}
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

            {/* Rest timer · only shown while a rest period is actually
                running; idle state shows a compact hint instead. */}
            {restActive ? (
              <RestCountdown
                key={restNonce}
                total={restTotal}
                onDone={handleRestDone}
                styles={styles}
                colors={colors}
              />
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
          onPress={() => handleComplete()}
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
            <GymPhoto source={GYM_PHOTOS.machines} height={130} />
            <Text style={styles.summaryTitle}>Тренингот е зачуван</Text>
            <View style={styles.xpChip}>
              <Zap size={14} color={colors.primaryBright} />
              <Text style={styles.xpChipText}>+50 XP</Text>
            </View>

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
                <Text style={styles.summaryStatValue}>{summary?.setsCount ?? 0}</Text>
                <Text style={styles.summaryStatLabel}>СЕТОВИ</Text>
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
                onPress={() => {
                  const card = buildShareCard();
                  if (card) (navigation as any).navigate('ShareCard', { card });
                }}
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

      {/* Exit guard · back/✕ with unsaved session data. */}
      <ConfirmSheet
        visible={exitConfirm}
        title="Прекини тренинг?"
        message="Тренингот нема да се зачува."
        confirmLabel="Отфрли"
        cancelLabel="Продолжи"
        danger
        onConfirm={confirmExit}
        onCancel={() => {
          pendingLeaveActionRef.current = null;
          setExitConfirm(false);
        }}
      />

      {/* Finishing on a set that was never confirmed or changed. */}
      <ConfirmSheet
        visible={!!suggestedSet}
        title="Да се зачува и оваа серија?"
        message={
          suggestedSet
            ? suggestedSet.weight_kg > 0
              ? `${formatKgMK(suggestedSet.weight_kg)} × ${suggestedSet.reps} повторувања`
              : `${suggestedSet.reps} повторувања`
            : undefined
        }
        confirmLabel="Зачувај ја"
        cancelLabel="Не ја направив"
        danger={false}
        onConfirm={() => {
          setSuggestedSet(null);
          handleComplete('keep');
        }}
        onCancel={() => {
          setSuggestedSet(null);
          handleComplete('skip');
        }}
        onDismiss={() => setSuggestedSet(null)}
      />

      {/* Removing an adhoc exercise that already has logged sets. */}
      <ConfirmSheet
        visible={!!removeConfirm}
        title="Отстрани вежба?"
        message={
          removeConfirm
            ? `„${removeConfirm.name}“ има внесени серии · податоците ќе се изгубат.`
            : undefined
        }
        confirmLabel="Отстрани"
        danger
        onConfirm={() => {
          if (removeConfirm) {
            performRemoveExercise(removeConfirm.weId, removeConfirm.exerciseId);
          }
          setRemoveConfirm(null);
        }}
        onCancel={() => setRemoveConfirm(null)}
      />

      {/* Trimming trailing sets that already carry logged data. */}
      <ConfirmSheet
        visible={!!trimConfirm}
        title="Отстрани серии?"
        message="Последните серии имаат внесени податоци · тие ќе се избришат."
        confirmLabel="Отстрани"
        danger
        onConfirm={() => {
          if (trimConfirm) {
            applySetCount(trimConfirm.weId, trimConfirm.exerciseId, trimConfirm.newCount);
          }
          setTrimConfirm(null);
        }}
        onCancel={() => setTrimConfirm(null)}
      />
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

const makeStyles = (c: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.background,
  },
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    height: 64,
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
    borderColor: c.surfaceHigh,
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
  removeExerciseButton: {
    position: 'absolute',
    top: SPACING.sm,
    right: SPACING.sm,
    borderRadius: 9999,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderWidth: 1,
    borderColor: c.surfaceHigh,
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
  setCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.sm,
  },
  setCountButton: {
    borderRadius: 9999,
    backgroundColor: c.surfaceHigh,
    borderWidth: 1,
    borderColor: c.border,
  },
  setCountValue: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.text,
    minWidth: 24,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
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
    fontSize: FONTS.sizes.hero,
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
    borderColor: c.border,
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
    borderColor: c.border,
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
  exerciseStrip: {
    flexGrow: 0,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  exerciseStripContent: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: 8,
  },
  stripChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    width: 140,
  },
  stripChipActive: {
    backgroundColor: c.primary,
    borderColor: c.primary,
  },
  stripChipIndex: {
    flexShrink: 0,
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.xs,
    color: c.textMuted,
  },
  stripChipIndexActive: {
    color: c.onPrimary,
  },
  stripChipText: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONTS.bodyMedium,
    fontSize: FONTS.sizes.xs,
    color: c.text,
  },
  stripChipTextActive: {
    color: c.onPrimary,
  },
  xpChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 5,
    borderRadius: BORDER_RADIUS.full,
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintBorder,
    marginBottom: SPACING.sm,
  },
  xpChipText: {
    fontFamily: FONTS.bodyBold,
    fontSize: FONTS.sizes.sm,
    color: c.primaryBright,
    fontVariant: ['tabular-nums'],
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
    fontSize: FONTS.sizes.xs,
    color: c.textSecondary,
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
    backgroundColor: c.primaryTint,
    borderWidth: 1,
    borderColor: c.primaryTintStrong,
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
