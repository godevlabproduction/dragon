/**
 * RevenueCat Service
 *
 * Handles in-app subscription management
 * - Check subscription status
 * - Purchase subscriptions
 * - Restore purchases
 * - Sync with Supabase
 */

import Purchases, {
  PurchasesOfferings,
  PurchasesPackage,
} from 'react-native-purchases';
import { supabase, getCurrentUserId } from './supabase';

export interface SubscriptionStatus {
  isPremium: boolean;
  status: 'active' | 'canceled' | 'expired' | 'trial';
  expiresAt: string | null;
}

/**
 * Get current subscription status from RevenueCat
 */
export const getSubscriptionStatus = async (): Promise<SubscriptionStatus> => {
  try {
    const customerInfo = await Purchases.getCustomerInfo();
    const isPremium = customerInfo.entitlements.active['premium'] !== undefined;

    let status: 'active' | 'canceled' | 'expired' | 'trial' = 'expired';
    let expiresAt: string | null = null;

    if (isPremium) {
      const entitlement = customerInfo.entitlements.active['premium'];
      status = 'active';
      expiresAt = entitlement.expirationDate || null;
    }

    console.log('📊 Subscription status:', { isPremium, status });

    // Sync to Supabase
    await syncSubscriptionToSupabase(isPremium, status, expiresAt);

    return {
      isPremium,
      status,
      expiresAt,
    };
  } catch (error) {
    console.error('❌ Error getting subscription status:', error);
    return {
      isPremium: false,
      status: 'expired',
      expiresAt: null,
    };
  }
};

/**
 * Get available subscription offerings
 */
export const getOfferings = async (): Promise<PurchasesOfferings | null> => {
  try {
    const offerings = await Purchases.getOfferings();
    console.log('💰 Available offerings:', offerings.current?.availablePackages.length);
    return offerings;
  } catch (error) {
    console.error('❌ Error getting offerings:', error);
    return null;
  }
};

/**
 * Purchase a subscription package
 */
export const purchasePackage = async (
  pkg: PurchasesPackage
): Promise<{ success: boolean; isPremium: boolean; error?: string }> => {
  try {
    console.log('💳 Purchasing package:', pkg.identifier);

    const { customerInfo } = await Purchases.purchasePackage(pkg);
    const isPremium = customerInfo.entitlements.active['premium'] !== undefined;

    if (isPremium) {
      const expiresAt = customerInfo.entitlements.active['premium'].expirationDate;

      // Sync to Supabase
      await syncSubscriptionToSupabase(true, 'active', expiresAt);

      console.log('✅ Purchase successful, premium unlocked');
      return { success: true, isPremium: true };
    } else {
      console.warn('⚠️ Purchase completed but premium not unlocked');
      return { success: false, isPremium: false, error: 'Premium not unlocked' };
    }
  } catch (error: any) {
    console.error('❌ Purchase error:', error);

    // Check if user canceled
    if (error.userCancelled) {
      return { success: false, isPremium: false, error: 'User canceled' };
    }

    return {
      success: false,
      isPremium: false,
      error: error.message || 'Purchase failed',
    };
  }
};

/**
 * Restore previous purchases
 */
export const restorePurchases = async (): Promise<{
  success: boolean;
  isPremium: boolean;
  error?: string;
}> => {
  try {
    console.log('🔄 Restoring purchases...');

    const customerInfo = await Purchases.restorePurchases();
    const isPremium = customerInfo.entitlements.active['premium'] !== undefined;

    if (isPremium) {
      const expiresAt = customerInfo.entitlements.active['premium'].expirationDate;

      // Sync to Supabase
      await syncSubscriptionToSupabase(true, 'active', expiresAt);

      console.log('✅ Purchases restored, premium unlocked');
      return { success: true, isPremium: true };
    } else {
      console.log('ℹ️ No active purchases to restore');
      return { success: true, isPremium: false };
    }
  } catch (error: any) {
    console.error('❌ Restore error:', error);
    return {
      success: false,
      isPremium: false,
      error: error.message || 'Restore failed',
    };
  }
};

/**
 * Sync subscription status to Supabase
 */
const syncSubscriptionToSupabase = async (
  isPremium: boolean,
  status: 'active' | 'canceled' | 'expired' | 'trial',
  expiresAt: string | null
): Promise<void> => {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      console.warn('⚠️ Cannot sync subscription: user not logged in');
      return;
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        subscription_tier: isPremium ? 'premium' : 'free',
        subscription_status: status,
        subscription_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) {
      throw error;
    }

    console.log('✅ Subscription synced to Supabase');
  } catch (error) {
    console.error('❌ Error syncing subscription to Supabase:', error);
  }
};

/**
 * Check if user has premium access
 * Quick check without full refresh
 */
export const isPremiumUser = async (): Promise<boolean> => {
  try {
    const customerInfo = await Purchases.getCustomerInfo();
    return customerInfo.entitlements.active['premium'] !== undefined;
  } catch (error) {
    console.error('❌ Error checking premium status:', error);
    return false;
  }
};
