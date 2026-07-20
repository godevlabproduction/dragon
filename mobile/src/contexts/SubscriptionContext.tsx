/**
 * Subscription Context
 *
 * Manages subscription/premium status
 * - Check premium access
 * - Purchase subscriptions
 * - Restore purchases
 * - Sync with RevenueCat & Supabase
 */

import React, { createContext, useState, useEffect, useContext, ReactNode } from 'react';
import { useAuthContext } from './AuthContext';
import { PurchasesOfferings, PurchasesPackage } from 'react-native-purchases';
import { supabase } from '../services/supabase';

interface SubscriptionContextType {
  // State
  isPremium: boolean;
  status: 'active' | 'canceled' | 'expired' | 'trial';
  expiresAt: string | null;
  loading: boolean;
  offerings: PurchasesOfferings | null;

  // Methods
  checkStatus: () => Promise<void>;
  purchaseSubscription: (pkg: PurchasesPackage) => Promise<{ success: boolean; error?: string }>;
  restorePurchases: () => Promise<{ success: boolean; error?: string }>;
  loadOfferings: () => Promise<void>;
}

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

export const SubscriptionProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, profile, isGuest, refreshProfile } = useAuthContext();
  const [isPremium, setIsPremium] = useState(false);
  const [status, setStatus] = useState<'active' | 'canceled' | 'expired' | 'trial'>('expired');
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [offerings, setOfferings] = useState<PurchasesOfferings | null>(null);

  // Check subscription status when user changes
  useEffect(() => {
    if (isGuest) {
      // Guest profile is local-only — no Supabase/RevenueCat lookups
      setIsPremium(profile?.subscription_tier === 'premium');
      setStatus(profile?.subscription_status || 'active');
      setExpiresAt(null);
      setLoading(false);
    } else if (user) {
      checkStatus();
      loadOfferings();
    } else {
      setIsPremium(false);
      setStatus('expired');
      setExpiresAt(null);
      setLoading(false);
    }
  }, [user, isGuest]);

  // Check subscription status from Supabase profile (bypassing RevenueCat for dev)
  const checkStatus = async (): Promise<void> => {
    try {
      setLoading(true);

      // FOR DEVELOPMENT: Read directly from Supabase instead of RevenueCat
      await refreshProfile();

      // Get profile from auth context
      const { data, error } = await supabase
        .from('profiles')
        .select('subscription_tier, subscription_status, subscription_expires_at')
        .eq('id', user?.id)
        .single();

      if (error) {
        throw error;
      }

      const isPremiumStatus = data?.subscription_tier === 'premium';
      const subscriptionStatus = data?.subscription_status || 'expired';
      const expiresAtDate = data?.subscription_expires_at || null;

      setIsPremium(isPremiumStatus);
      setStatus(subscriptionStatus);
      setExpiresAt(expiresAtDate);

      console.log('📊 Subscription checked from Supabase:', {
        isPremium: isPremiumStatus,
        status: subscriptionStatus,
        tier: data?.subscription_tier,
      });

    } catch (error) {
      console.error('❌ Error checking subscription:', error);
      setIsPremium(false);
      setStatus('expired');
    } finally {
      setLoading(false);
    }
  };

  // Load available subscription offerings
  const loadOfferings = async (): Promise<void> => {
    try {
      // Commented out for Expo Go - RevenueCat requires dev build
      // const loadedOfferings = await revenueCatService.getOfferings();
      // setOfferings(loadedOfferings);
      setOfferings(null); // Mock for Expo Go
      console.log('💰 Offerings skipped (Expo Go)');
    } catch (error) {
      console.error('❌ Error loading offerings:', error);
      setOfferings(null);
    }
  };

  // Purchase a subscription package
  const purchaseSubscription = async (
    _pkg: PurchasesPackage
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      setLoading(true);
      console.log('💳 Purchase not available in Expo Go');

      // Commented out for Expo Go - RevenueCat requires dev build
      // const result = await revenueCatService.purchasePackage(pkg);
      // ... rest of purchase logic

      return { success: false, error: 'Purchases require a development build' };
    } catch (error: any) {
      console.error('❌ Purchase error:', error);
      return { success: false, error: error.message || 'Purchase failed' };
    } finally {
      setLoading(false);
    }
  };

  // Restore previous purchases
  const restorePurchases = async (): Promise<{ success: boolean; error?: string }> => {
    try {
      setLoading(true);
      console.log('🔄 Restore not available in Expo Go');

      // Commented out for Expo Go - RevenueCat requires dev build
      // const result = await revenueCatService.restorePurchases();
      // ... rest of restore logic

      return { success: false, error: 'Restore requires a development build' };
    } catch (error: any) {
      console.error('❌ Restore error:', error);
      return { success: false, error: error.message || 'Restore failed' };
    } finally {
      setLoading(false);
    }
  };

  const value: SubscriptionContextType = {
    isPremium,
    status,
    expiresAt,
    loading,
    offerings,
    checkStatus,
    purchaseSubscription,
    restorePurchases,
    loadOfferings,
  };

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
};

// Hook to use subscription context
export const useSubscriptionContext = (): SubscriptionContextType => {
  const context = useContext(SubscriptionContext);
  if (context === undefined) {
    throw new Error('useSubscriptionContext must be used within SubscriptionProvider');
  }
  return context;
};
