/**
 * Subscription Context
 *
 * Every account is unconditionally full-access in this build (no in-app
 * purchases ship in this release). isPremium is always true; the methods
 * below are kept only because some screens still call them defensively.
 */

import React, { createContext, useMemo, useContext, ReactNode } from 'react';

// Local placeholder types (no react-native-purchases dependency in this build)
type Offerings = null;
type Package = unknown;

interface SubscriptionContextType {
  // State
  isPremium: boolean;
  status: 'active' | 'canceled' | 'expired' | 'trial';
  expiresAt: string | null;
  loading: boolean;
  offerings: Offerings;

  // Methods (no-ops, kept for API compatibility)
  checkStatus: () => Promise<void>;
  purchaseSubscription: (pkg: Package) => Promise<{ success: boolean; error?: string }>;
  restorePurchases: () => Promise<{ success: boolean; error?: string }>;
  loadOfferings: () => Promise<void>;
}

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

export const SubscriptionProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const checkStatus = async (): Promise<void> => {};

  const loadOfferings = async (): Promise<void> => {};

  const purchaseSubscription = async (
    _pkg: Package
  ): Promise<{ success: boolean; error?: string }> => ({
    success: false,
    error: 'Не се достапни купувања во оваа верзија.',
  });

  const restorePurchases = async (): Promise<{ success: boolean; error?: string }> => ({
    success: false,
    error: 'Не се достапни купувања во оваа верзија.',
  });

  const value: SubscriptionContextType = useMemo(
    () => ({
      isPremium: true,
      status: 'active',
      expiresAt: null,
      loading: false,
      offerings: null,
      checkStatus,
      purchaseSubscription,
      restorePurchases,
      loadOfferings,
    }),
    []
  );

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
