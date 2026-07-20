/**
 * Offline Context
 *
 * Manages network status and offline sync
 * - Online/offline detection
 * - Queue pending actions
 * - Auto-sync when back online
 * - Cache management
 */

import React, { createContext, useState, useEffect, useContext, ReactNode } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import * as offlineService from '../services/offline';
import { PendingActionType } from '../services/offline';

interface OfflineContextType {
  // State
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;

  // Methods
  queueAction: (type: PendingActionType, payload: any) => Promise<void>;
  syncNow: () => Promise<{ synced: number; failed: number }>;
  clearCache: () => Promise<void>;
}

const OfflineContext = createContext<OfflineContextType | undefined>(undefined);

export const OfflineProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    // Setup network listener
    const unsubscribe = offlineService.setupNetworkListener(async () => {
      console.log('🌐 Back online, auto-syncing...');
      await syncNow();
    });

    // Initial network check
    checkNetworkStatus();

    // Setup app state listener to sync on foreground
    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      unsubscribe();
      subscription.remove();
    };
  }, []);

  // Check initial network status
  const checkNetworkStatus = async () => {
    const online = await offlineService.isOnline();
    setIsOnline(online);
    console.log('🌐 Network status:', online ? 'Online' : 'Offline');
  };

  // Handle app state changes
  const handleAppStateChange = async (nextAppState: AppStateStatus) => {
    if (nextAppState === 'active') {
      console.log('📱 App became active');

      // Check network status
      await checkNetworkStatus();

      // Sync if online
      const online = await offlineService.isOnline();
      if (online) {
        await syncNow();
      }
    }
  };

  // Queue an action for offline sync
  const queueAction = async (type: PendingActionType, payload: any): Promise<void> => {
    try {
      await offlineService.queueOfflineAction(type, payload);
      setPendingCount(prev => prev + 1);
      console.log(`📥 Action queued: ${type}, total pending: ${pendingCount + 1}`);

      // Try to sync immediately if online
      const online = await offlineService.isOnline();
      if (online && !isSyncing) {
        await syncNow();
      }
    } catch (error) {
      console.error('❌ Error queuing action:', error);
    }
  };

  // Sync pending actions now
  const syncNow = async (): Promise<{ synced: number; failed: number }> => {
    if (isSyncing) {
      console.log('⏳ Already syncing, skipping...');
      return { synced: 0, failed: 0 };
    }

    try {
      setIsSyncing(true);
      console.log('🔄 Starting sync...');

      const result = await offlineService.syncOfflineQueue();

      setPendingCount(result.failed);
      console.log(`✅ Sync complete: ${result.synced} synced, ${result.failed} failed`);

      return result;
    } catch (error) {
      console.error('❌ Sync error:', error);
      return { synced: 0, failed: pendingCount };
    } finally {
      setIsSyncing(false);
    }
  };

  // Clear all cached data
  const clearCache = async (): Promise<void> => {
    try {
      await offlineService.clearCache();
      console.log('🗑️ Cache cleared');
    } catch (error) {
      console.error('❌ Error clearing cache:', error);
    }
  };

  const value: OfflineContextType = {
    isOnline,
    isSyncing,
    pendingCount,
    queueAction,
    syncNow,
    clearCache,
  };

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
};

// Hook to use offline context
export const useOfflineContext = (): OfflineContextType => {
  const context = useContext(OfflineContext);
  if (context === undefined) {
    throw new Error('useOfflineContext must be used within OfflineProvider');
  }
  return context;
};
