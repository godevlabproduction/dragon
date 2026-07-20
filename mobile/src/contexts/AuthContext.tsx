/**
 * Auth Context
 *
 * Provides global authentication state and methods
 * - Current user session
 * - Profile data
 * - Sign in/out methods
 * - Loading states
 */

import React, { createContext, useState, useEffect, useContext, ReactNode } from 'react';
import { supabase } from '../services/supabase';
import * as authService from '../services/auth';
import { Session, User } from '@supabase/supabase-js';

interface Profile {
  id: string;
  email: string;
  username: string;
  full_name: string | null;
  subscription_tier: 'free' | 'premium';
  subscription_status: 'active' | 'canceled' | 'expired' | 'trial';
  subscription_expires_at: string | null;
  is_trainer: boolean;
  avatar_url: string | null;
  daily_calorie_goal?: number | null;
  daily_protein_goal?: number | null;
  daily_carbs_goal?: number | null;
  daily_fat_goal?: number | null;
  home_layout?: { key: string; visible: boolean }[] | null;
  height_cm?: number | null;
  fitness_goal?: string | null;
  experience_level?: string | null;
  share_progress?: boolean;
  created_at: string;
}

interface AuthContextType {
  // State
  user: User | null;
  profile: Profile | null;
  session: Session | null;
  loading: boolean;
  isGuest: boolean;

  // Methods
  signIn: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signUp: (email: string, password: string, username: string, fullName?: string) => Promise<{ success: boolean; error?: string }>;
  sendOtp: (email: string, opts: { allowCreate: boolean; username?: string; fullName?: string }) => Promise<{ success: boolean; error?: string }>;
  verifyOTP: (email: string, token: string) => Promise<{ success: boolean; error?: string }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  enterGuestMode: () => void;
}

// Guest mode: local-only session for exploring the app without an account.
// Supabase queries run as anon — RLS returns empty data, writes fail gracefully.
const GUEST_USER_ID = '00000000-0000-0000-0000-0000000000a1';

const GUEST_PROFILE: Profile = {
  id: GUEST_USER_ID,
  email: 'gostin@dragon.app',
  username: 'гостин',
  full_name: 'Гостин',
  subscription_tier: 'premium',
  subscription_status: 'active',
  subscription_expires_at: null,
  is_trainer: false,
  avatar_url: null,
  created_at: '2026-01-01T00:00:00.000Z',
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const isGuestRef = React.useRef(false);

  // Initialize auth state
  useEffect(() => {
    const initAuth = async () => {
      try {
        // Check active session
        const { data: { session }, error } = await supabase.auth.getSession();

        console.log('🔐 Checking session:', session ? 'Found' : 'None', error ? `Error: ${error.message}` : '');

        setSession(session);
        setUser(session?.user || null);

        if (session?.user) {
          await loadProfile(session.user.id);
        } else {
          setLoading(false);
        }
      } catch (error) {
        console.error('❌ Error initializing auth:', error);
        setLoading(false);
      }
    };

    initAuth();

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      console.log('🔐 Auth state changed:', _event);
      // Guest mode has no Supabase session — ignore null-session events so they don't clear it
      if (isGuestRef.current && !session) return;
      // IMPORTANT: never await supabase calls inside this callback — the auth
      // client holds an internal lock while emitting events (esp. TOKEN_REFRESHED
      // on cold start), and a query here deadlocks the whole app on the loading
      // spinner. Defer all work to the next tick.
      setTimeout(() => {
        setSession(session);
        setUser(session?.user || null);

        if (session?.user) {
          loadProfile(session.user.id);
        } else {
          setProfile(null);
          setLoading(false);
        }
      }, 0);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Load user profile from database
  const loadProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (data) {
        setProfile(data);
        console.log('✅ Profile loaded:', data.username);
        return;
      }

      // Only a genuine "no row" (PGRST116) means an orphaned session worth
      // signing out for. Every other failure — a network blip, a 401 while the
      // access token is mid-refresh, an RLS hiccup — is TRANSIENT. loadProfile
      // runs on every auth event, including the hourly TOKEN_REFRESHED and on
      // every app foreground, so signing out on a transient error logged users
      // out roughly once an hour / whenever they reopened the app. Keep the
      // session and let the next auth event retry.
      if (error?.code === 'PGRST116') {
        console.log('⚠️ No profile row for user — orphaned session, signing out.');
        setProfile(null);
        await supabase.auth.signOut();
      } else {
        console.warn('⚠️ Transient profile load error, keeping session:', error?.message);
      }
    } catch (error: any) {
      // Network/exception — transient, never sign out.
      console.warn('⚠️ Exception loading profile (keeping session):', error?.message);
    } finally {
      setLoading(false);
    }
  };

  // Sign in with email and password
  const signIn = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      setLoading(true);

      const result = await authService.signInWithPassword(email, password);

      if (!result.success) {
        return {
          success: false,
          error: result.error?.message || 'Failed to sign in',
        };
      }

      // Profile will be loaded automatically by auth state listener
      return { success: true };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Sign in failed',
      };
    } finally {
      setLoading(false);
    }
  };

  // Sign up with email, password, and username
  const signUp = async (
    email: string,
    password: string,
    username: string,
    fullName?: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      setLoading(true);

      const result = await authService.signUp(email, password, username, fullName);

      if (!result.success) {
        return {
          success: false,
          error: result.error?.message || 'Failed to sign up',
        };
      }

      // Profile will be loaded automatically by auth state listener
      return { success: true };
    } catch (error: any) {
      return {
        success: false,
        error: error.message || 'Sign up failed',
      };
    } finally {
      setLoading(false);
    }
  };

  // Sign out
  const signOut = async (): Promise<void> => {
    try {
      setLoading(true);
      if (!isGuestRef.current) {
        await authService.signOut();
      }
      isGuestRef.current = false;
      setIsGuest(false);
      setUser(null);
      setProfile(null);
      setSession(null);
      console.log('👋 Signed out');
    } catch (error) {
      console.error('❌ Error signing out:', error);
    } finally {
      setLoading(false);
    }
  };

  // Refresh profile (e.g., after subscription change)
  const refreshProfile = async (): Promise<void> => {
    if (isGuestRef.current) return; // guest profile is local-only
    if (user) {
      await loadProfile(user.id);
    }
  };

  // Send a 6-digit login/signup code to the user's email
  const sendOtp = async (
    email: string,
    opts: { allowCreate: boolean; username?: string; fullName?: string }
  ): Promise<{ success: boolean; error?: string }> => {
    const result = await authService.sendOtp(email, opts);
    return result.success
      ? { success: true }
      : { success: false, error: result.error?.message || 'Неуспешно испраќање на код.' };
  };

  // Verify the emailed code; the auth state listener then loads the profile
  const verifyOTP = async (
    email: string,
    token: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      setLoading(true);
      const result = await authService.verifyOtp(email, token);
      return result.success
        ? { success: true }
        : { success: false, error: result.error?.message || 'Погрешен код.' };
    } finally {
      setLoading(false);
    }
  };

  // Enter the app without an account (local-only guest session)
  const enterGuestMode = (): void => {
    isGuestRef.current = true;
    setIsGuest(true);
    setUser({
      id: GUEST_USER_ID,
      aud: 'guest',
      role: 'guest',
      email: GUEST_PROFILE.email,
      created_at: GUEST_PROFILE.created_at,
      app_metadata: {},
      user_metadata: {},
    } as User);
    setProfile(GUEST_PROFILE);
    setSession(null);
    setLoading(false);
    console.log('👤 Entered guest mode');
  };

  const value: AuthContextType = {
    user,
    profile,
    session,
    loading,
    isGuest,
    signIn,
    signUp,
    sendOtp,
    verifyOTP,
    signOut,
    refreshProfile,
    enterGuestMode,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// Hook to use auth context
export const useAuthContext = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuthContext must be used within AuthProvider');
  }
  return context;
};
