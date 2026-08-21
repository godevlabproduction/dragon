/**
 * Offline Sync Service
 *
 * Queues actions when offline and syncs when back online
 * Uses AsyncStorage for persistence
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { supabase } from './supabase';

const QUEUE_KEY = '@sync_queue';
const CACHE_KEYS = {
  WEEKLY_PLAN: '@weekly_plan',
  EXERCISES: '@exercises',
  PROGRESS: '@progress',
  MESSAGES: '@messages',
};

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

/**
 * Queue an action for later sync
 */
export const queueOfflineAction = async (
  type: PendingActionType,
  payload: any
): Promise<void> => {
  try {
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
  } catch (error) {
    console.error('❌ Error queuing offline action:', error);
  }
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
export const syncOfflineQueue = async (): Promise<{
  synced: number;
  failed: number;
}> => {
  try {
    const queue = await getQueue();

    if (queue.length === 0) {
      console.log('✅ Sync queue is empty');
      return { synced: 0, failed: 0 };
    }

    console.log(`🔄 Syncing ${queue.length} offline actions...`);

    const failed: PendingAction[] = [];
    let syncedCount = 0;

    for (const action of queue) {
      const success = await syncAction(action);

      if (success) {
        syncedCount++;
      } else {
        failed.push(action);
      }
    }

    // Update queue with only failed actions
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(failed));

    console.log(`✅ Synced: ${syncedCount}, Failed: ${failed.length}`);

    return { synced: syncedCount, failed: failed.length };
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
        const { error } = await supabase
          .from('workout_logs')
          .insert(action.payload);

        if (error) throw error;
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

        if (error) throw error;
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
    await AsyncStorage.multiRemove(Object.values(CACHE_KEYS));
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
