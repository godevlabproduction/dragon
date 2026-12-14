/**
 * Auth Context
 *
 * Provides global authentication state and methods
 * - Current user session
 * - Profile data
 * - Sign in/out methods
 * - Loading states
 */

import React, { createContext, useState, useEffect, useContext, useMemo, useCallback, ReactNode } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../services/supabase';
import * as authService from '../services/auth';
import { cacheData, getCachedData, profileCacheKey } from '../services/offline';
import { removePushToken } from '../services/notifications';
import { toUserMessage } from '../utils/errors';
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
  gender?: 'male' | 'female' | null;
  /** YYYY-MM-DD */
  birth_date?: string | null;
  share_progress?: boolean;
  weekly_workout_goal?: number | null;
  /** 1 (Mon) .. 7 (Sun) · client-set reminder day, doesn't restrict logging. */
  weekly_weighin_day?: number | null;
  /** When true, the reminder is daily and weekly_weighin_day is ignored. */
  weekly_weighin_daily?: boolean;
  /** Client-set goal weight, used for progress + projected-date display. */
  target_weight_kg?: number | null;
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
// Supabase queries run as anon · RLS returns empty data, writes fail gracefully.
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
  // Account whose profile was last requested · a different one means the app
  // must wait for the new profile before choosing client or trainer screens.
  const profileUserIdRef = React.useRef<string | null>(null);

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
          profileUserIdRef.current = session.user.id;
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
      // Guest mode has no Supabase session · ignore null-session events so they don't clear it
      if (isGuestRef.current && !session) return;
      // IMPORTANT: never await supabase calls inside this callback · the auth
      // client holds an internal lock while emitting events (esp. TOKEN_REFRESHED
      // on cold start), and a query here deadlocks the whole app on the loading
      // spinner. Defer all work to the next tick.
      setTimeout(() => {
        setSession(session);
        setUser(session?.user || null);

        if (session?.user) {
          if (profileUserIdRef.current !== session.user.id) {
            profileUserIdRef.current = session.user.id;
            setLoading(true);
          }
          loadProfile(session.user.id);
        } else {
          profileUserIdRef.current = null;
          setProfile(null);
          setLoading(false);
        }
      }, 0);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Presence heartbeat · stamps profiles.last_seen_at while the app is
  // foregrounded so other users can show "Онлајн" / "Активен пред Xm".
  // A heartbeat column rather than a realtime presence channel · robust
  // across multiple devices/tabs with no join/leave/rejoin bookkeeping.
  useEffect(() => {
    // L1: guest mode sets a local-only `user` with a nonexistent UUID
    // (GUEST_USER_ID) — the heartbeat would otherwise fire every 90s
    // trying to update a profiles row that doesn't exist (RLS rejects the
    // write; no data exposure, just pointless traffic and a wrong mental
    // model for the guest path).
    if (!user || isGuestRef.current) return;
    const stamp = () => {
      supabase.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', user.id).then();
    };
    stamp();
    const interval = setInterval(stamp, 90_000);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') stamp();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [user?.id]);

  // Opened without internet: the last known profile keeps the trainer in the
  // trainer app and the client's own data on screen until the next load.
  const restoreCachedProfile = async (userId: string) => {
    const cached = await getCachedData(profileCacheKey(userId));
    if (cached) setProfile((prev) => prev ?? cached);
  };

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
        void cacheData(profileCacheKey(userId), data);
        console.log('✅ Profile loaded:', data.username);
        return;
      }

      // A genuine "no row" (PGRST116) usually means one of two things:
      //   1. A brand-new sign-up whose profile insert hasn't landed yet · the
      //      session is created a beat before ensureProfile() runs, so this
      //      listener can race ahead of the INSERT and see no row.
      //   2. A truly orphaned session (user deleted, insert permanently failed).
      // Old behaviour signed out on sight, which threw every new registrant
      // back to Welcome. Instead, self-heal: recreate the profile from the
      // session's own metadata, then re-read. Only sign out if that also fails.
      if (error?.code === 'PGRST116') {
        console.log('⚠️ No profile row yet · attempting self-heal from session metadata.');
        const { data: { session } } = await supabase.auth.getSession();
        const u = session?.user;
        if (u) {
          const meta = u.user_metadata || {};
          const uname = meta.username || (u.email ? u.email.split('@')[0] : 'user');
          // Best-effort create (ignores duplicate races · the re-read below is the source of truth).
          await authService.ensureProfile(u.id, u.email || '', uname, meta.full_name);
          let { data: healed } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .maybeSingle();
          // Still nothing? The insert likely hit the UNIQUE(username) constraint
          // (another profile already owns that name). Retry with a unique suffix
          // so a name clash can never strand a real session on Welcome.
          if (!healed) {
            await supabase.from('profiles').insert({
              id: u.id,
              email: u.email || '',
              username: `${uname}_${u.id.slice(0, 6)}`,
              full_name: meta.full_name ?? null,
              subscription_tier: 'premium',
              subscription_status: 'active',
              is_trainer: false,
            });
            ({ data: healed } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', userId)
              .maybeSingle());
          }
          if (healed) {
            setProfile(healed);
            console.log('✅ Profile self-healed:', healed.username);
            return;
          }
        }
        console.log('⚠️ Profile missing and self-heal failed · signing out.');
        setProfile(null);
        await supabase.auth.signOut();
      } else {
        console.warn('⚠️ Transient profile load error, keeping session:', error?.message);
        await restoreCachedProfile(userId);
      }
    } catch (error: any) {
      // Network/exception · transient, never sign out.
      console.warn('⚠️ Exception loading profile (keeping session):', error?.message);
      await restoreCachedProfile(userId);
    } finally {
      setLoading(false);
    }
  };

  // Sign in with email and password
  const signIn = useCallback(async (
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
        error: toUserMessage(error, 'Sign in failed'),
      };
    } finally {
      setLoading(false);
    }
  }, []);

  // Sign up with email, password, and username
  const signUp = useCallback(async (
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
        error: toUserMessage(error, 'Sign up failed'),
      };
    } finally {
      setLoading(false);
    }
  }, []);

  // Sign out
  const signOut = useCallback(async (): Promise<void> => {
    try {
      setLoading(true);
      if (!isGuestRef.current) {
        // Needs the session, so it has to run before the sign-out itself.
        await removePushToken();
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
  }, []);

  // Refresh profile (e.g., after subscription change)
  const refreshProfile = useCallback(async (): Promise<void> => {
    if (isGuestRef.current) return; // guest profile is local-only
    if (user) {
      await loadProfile(user.id);
    }
  }, [user]);

  // Send a 6-digit login/signup code to the user's email
  const sendOtp = useCallback(async (
    email: string,
    opts: { allowCreate: boolean; username?: string; fullName?: string }
  ): Promise<{ success: boolean; error?: string }> => {
    const result = await authService.sendOtp(email, opts);
    return result.success
      ? { success: true }
      : { success: false, error: result.error?.message || 'Неуспешно испраќање на код.' };
  }, []);

  // Verify the emailed code; the auth state listener then loads the profile
  const verifyOTP = useCallback(async (
    email: string,
    token: string
  ): Promise<{ success: boolean; error?: string }> => {
    // No global loading here: it would unmount the code screen and, after a
    // wrong code, drop the user back on the welcome screen.
    const result = await authService.verifyOtp(email, token);
    return result.success
      ? { success: true }
      : { success: false, error: result.error?.message || 'Погрешен код.' };
  }, []);

  // Enter the app without an account (local-only guest session)
  const enterGuestMode = useCallback((): void => {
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
  }, []);

  // Memoized so an unrelated provider render doesn't re-render every consumer (P4).
  const value: AuthContextType = useMemo(
    () => ({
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
    }),
    [user, profile, session, loading, isGuest, signIn, signUp, sendOtp, verifyOTP, signOut, refreshProfile, enterGuestMode]
  );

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
