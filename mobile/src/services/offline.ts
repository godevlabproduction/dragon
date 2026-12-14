/**
 * Offline Sync Service
 *
 * Queues actions when offline and syncs when back online
 * Uses AsyncStorage for persistence
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { supabase, getCurrentUserId } from './supabase';

const QUEUE_KEY = '@sync_queue';
const CACHE_KEYS = {
  WEEKLY_PLAN: '@weekly_plan',
  EXERCISES: '@exercises',
  PROGRESS: '@progress',
  MESSAGES: '@messages',
};

/** Last loaded profile per account · see AuthContext. */
const PROFILE_CACHE_PREFIX = '@profile_';
export const profileCacheKey = (userId: string) => `${PROFILE_CACHE_PREFIX}${userId}`;

export type PendingActionType = 'workout_log' | 'weight_entry' | 'message' | 'meal_log';

export interface PendingAction {
  id: string;
  type: PendingActionType;
  payload: any;
  timestamp: number;
}

/**
 * Generate unique ID for actions
 */
const generateId = (): string => {
  return `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
};

// Every read-modify-write of the stored queue goes through this chain, so an
// action queued while a sync is running can never be overwritten by it.
let queueLock: Promise<unknown> = Promise.resolve();
const withQueueLock = <T>(task: () => Promise<T>): Promise<T> => {
  const run = queueLock.then(task, task);
  queueLock = run.catch(() => {});
  return run;
};

export interface WorkoutLogPayload {
  id: string;
  user_id: string | undefined;
  workout_id: string | null | undefined;
  started_at: string;
  completed_at: string;
  /** Logged sets per exercise · stored in workout_log_exercises. */
  exercises: { exercise_id: string; sets_completed: any[] }[];
}

/**
 * Writes a finished workout together with its sets. Safe to repeat with the
 * same payload: the log id is generated on the device, so a retry after a lost
 * response or a half-finished save completes the same log instead of
 * creating a second one.
 */
export const writeWorkoutLog = async (
  payload: Partial<WorkoutLogPayload>
): Promise<void> => {
  // Actions queued by older app versions carry neither `id` nor `exercises`.
  const { exercises, ...log } = payload;

  let { error } = await supabase.from('workout_logs').insert(log);
  if (error?.code === '23503' && log.workout_id) {
    // The workout was deleted meanwhile · keep what the client did anyway.
    ({ error } = await supabase.from('workout_logs').insert({ ...log, workout_id: null }));
  }
  const alreadySaved = Boolean(log.id) && error?.code === '23505';
  if (error && !alreadySaved) throw error;

  if (!log.id || !exercises?.length) return;

  if (alreadySaved) {
    const { error: clearError } = await supabase
      .from('workout_log_exercises')
      .delete()
      .eq('workout_log_id', log.id);
    if (clearError) throw clearError;
  }

  const rows = exercises.map((e) => ({ workout_log_id: log.id, ...e }));
  const { error: exercisesError } = await supabase.from('workout_log_exercises').insert(rows);
  if (!exercisesError) return;
  if (exercisesError.code !== '23503') throw exercisesError;

  // An exercise was deleted meanwhile, which rejects the whole batch · save the
  // others one by one and leave out only the deleted one.
  for (const row of rows) {
    const { error: rowError } = await supabase.from('workout_log_exercises').insert([row]);
    if (rowError && rowError.code !== '23503') throw rowError;
  }
};

/**
 * Queue an action for later sync. Throws when the action could not be stored,
 * so callers never report a save that did not happen.
 */
export const queueOfflineAction = async (
  type: PendingActionType,
  payload: any
): Promise<void> => {
  await withQueueLock(async () => {
    const queue = await getQueue();
    const action: PendingAction = {
      id: generateId(),
      type,
      payload,
      timestamp: Date.now(),
    };

    queue.push(action);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));

    console.log(`📥 Queued offline action: ${type}`, action.id);
  });
};

/**
 * Get pending sync queue
 */
const getQueue = async (): Promise<PendingAction[]> => {
  try {
    const data = await AsyncStorage.getItem(QUEUE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('❌ Error reading queue:', error);
    return [];
  }
};

/**
 * Sync all pending actions
 */
/** Actions of one type still waiting to be sent for the given user. */
export const getPendingActions = async (
  type: PendingActionType,
  userId: string
): Promise<PendingAction[]> =>
  (await getQueue()).filter((a) => a.type === type && a.payload?.user_id === userId);

let activeSync: Promise<{ synced: number; failed: number }> | null = null;

export const syncOfflineQueue = (): Promise<{ synced: number; failed: number }> => {
  if (!activeSync) {
    activeSync = runSync().finally(() => {
      activeSync = null;
    });
  }
  return activeSync;
};

const runSync = async (): Promise<{ synced: number; failed: number }> => {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return { synced: 0, failed: 0 };

    // Actions of another account on this phone stay queued until that
    // account signs in again.
    const queue = (await getQueue()).filter(
      (action) => !action.payload?.user_id || action.payload.user_id === userId
    );

    if (queue.length === 0) {
      console.log('✅ Sync queue is empty');
      return { synced: 0, failed: 0 };
    }

    console.log(`🔄 Syncing ${queue.length} offline actions...`);

    let failedCount = 0;
    let syncedCount = 0;

    for (const action of queue) {
      const success = await syncAction(action);

      if (success) {
        syncedCount++;
        // Removed one by one, so closing the app mid-sync can't resend it.
        await withQueueLock(async () => {
          const current = await getQueue();
          await AsyncStorage.setItem(
            QUEUE_KEY,
            JSON.stringify(current.filter((a) => a.id !== action.id))
          );
        });
      } else {
        failedCount++;
      }
    }

    console.log(`✅ Synced: ${syncedCount}, Failed: ${failedCount}`);

    return { synced: syncedCount, failed: failedCount };
  } catch (error) {
    console.error('❌ Error syncing queue:', error);
    return { synced: 0, failed: 0 };
  }
};

/**
 * Sync a single action
 */
const syncAction = async (action: PendingAction): Promise<boolean> => {
  try {
    console.log(`🔄 Syncing action: ${action.type}`, action.id);

    switch (action.type) {
      case 'workout_log': {
        await writeWorkoutLog(action.payload);
        break;
      }

      case 'weight_entry': {
        const { error } = await supabase
          .from('progress_entries')
          .insert(action.payload);

        if (error) throw error;
        break;
      }

      case 'message': {
        const { error } = await supabase
          .from('messages')
          .insert(action.payload);

        if (error) throw error;
        break;
      }

      case 'meal_log': {
        // Same table/payload shape as useNutrition's diary insert
        // (nutrition_entries: user_id, eaten_at, name, calories, macros).
        const { error } = await supabase
          .from('nutrition_entries')
          .insert(action.payload);

        // Same entry already stored by an attempt whose response got lost.
        if (error && !(action.payload?.id && error.code === '23505')) throw error;
        break;
      }

      default:
        console.warn('⚠️ Unknown action type:', action.type);
        return false;
    }

    console.log(`✅ Action synced: ${action.type}`, action.id);
    return true;
  } catch (error) {
    console.error(`❌ Error syncing action ${action.type}:`, error);
    return false;
  }
};

/**
 * Setup network listener to auto-sync when online
 */
export const setupNetworkListener = (onSync?: () => void): (() => void) => {
  // NetInfo emits on many reachability/type changes, not just connect edges.
  // Only trigger on a real disconnected→connected transition, debounced, and
  // let the CALLER own the sync (previously this synced here AND in the
  // callback · a double sync per event).
  let wasConnected: boolean | null = null;
  let debounce: ReturnType<typeof setTimeout> | null = null;

  const unsubscribe = NetInfo.addEventListener(state => {
    const connected = Boolean(state.isConnected);
    const cameOnline = connected && wasConnected === false;
    if (!connected && wasConnected !== false) console.log('📴 Network disconnected');
    wasConnected = connected;
    if (!cameOnline) return;

    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => {
      console.log('🌐 Network reconnected, syncing…');
      if (onSync) onSync();
    }, 1500);
  });

  return () => {
    if (debounce) clearTimeout(debounce);
    unsubscribe();
  };
};

/**
 * Cache data for offline access
 */
export const cacheData = async (key: string, data: any): Promise<void> => {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(data));
    console.log(`💾 Cached data: ${key}`);
  } catch (error) {
    console.error('❌ Error caching data:', error);
  }
};

/**
 * Get cached data
 */
export const getCachedData = async (key: string): Promise<any | null> => {
  try {
    const data = await AsyncStorage.getItem(key);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error('❌ Error reading cached data:', error);
    return null;
  }
};

/**
 * Clear all cached data
 */
export const clearCache = async (): Promise<void> => {
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove([
      ...Object.values(CACHE_KEYS),
      ...keys.filter((key) => key.startsWith(PROFILE_CACHE_PREFIX)),
    ]);
    console.log('🗑️ Cache cleared');
  } catch (error) {
    console.error('❌ Error clearing cache:', error);
  }
};

/**
 * Check if online
 */
export const isOnline = async (): Promise<boolean> => {
  const state = await NetInfo.fetch();
  return state.isConnected === true;
};

// Export cache keys for use in components
export { CACHE_KEYS };
