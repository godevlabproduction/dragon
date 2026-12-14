/**
 * Workout Session Survival
 *
 * Persists the in-progress workout session to AsyncStorage so an app kill or
 * crash mid-workout never loses logged sets. The execution screen saves
 * (debounced) on every meaningful change, restores a matching session on
 * mount, and clears on finish or confirmed abandon. Sessions older than 12h
 * are treated as expired and dropped on read.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const SESSION_KEY = '@active_workout_session';
const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export interface SavedSetLog {
  set: number;
  weight_kg: number;
  reps: number;
  /** True only once the client explicitly confirmed this set. */
  done: boolean;
  /** The client changed the pre-filled values of this set themselves. */
  touched?: boolean;
}

export interface SavedWorkoutSession {
  /** Owner of the session · absent on sessions saved by older versions. */
  userId?: string;
  /** Id the finished workout is saved under, kept so a retry never duplicates it. */
  logId?: string;
  /** null for adhoc ("Слободен тренинг") sessions. */
  workoutId: string | null;
  workoutName: string;
  adhoc: boolean;
  /** ISO timestamp of when the workout was started. */
  startedAt: string;
  /** Epoch ms of the last save · drives the 12h expiry. */
  savedAt: number;
  /**
   * Snapshot of workout_exercises rows (each carrying its joined `exercise`
   * row and, for adhoc, the chosen sets count) · enough to rebuild the
   * session without a refetch.
   */
  exercises: any[];
  /** Per-exercise completed-set progress, keyed by exercise id. */
  exerciseLogs: { [exerciseId: string]: SavedSetLog[] };
  /** On-screen pointer · which exercise/set was in front when last saved. */
  currentWeIndex: number;
  currentSetIndex: number;
}

/** Best-effort write · session survival must never crash the workout. */
export const saveSession = async (session: SavedWorkoutSession): Promise<void> => {
  try {
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch (error) {
    // Non-fatal: the live in-memory session is still intact.
  }
};

/**
 * Returns the saved session, or null when none exists, it is older than 12h
 * (expired sessions are removed), it belongs to another account, or the stored
 * value is unreadable.
 */
export const loadSession = async (userId?: string): Promise<SavedWorkoutSession | null> => {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session: SavedWorkoutSession = JSON.parse(raw);
    if (
      !session ||
      typeof session.savedAt !== 'number' ||
      Date.now() - session.savedAt > SESSION_MAX_AGE_MS
    ) {
      await AsyncStorage.removeItem(SESSION_KEY);
      return null;
    }
    if (session.userId && session.userId !== userId) return null;
    return session;
  } catch (error) {
    return null;
  }
};

export const clearSession = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(SESSION_KEY);
  } catch (error) {
    // Non-fatal.
  }
};
