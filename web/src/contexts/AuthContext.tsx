/**
 * AuthContext · passwordless OTP auth for the coach dashboard.
 *
 * Flow:
 *   requestOtp(email)          -> Supabase emails a 6-digit code
 *   verifyOtp(email, token)    -> exchanges the code for a session
 * After a session exists we load the matching `profiles` row. The trainer
 * gate itself lives in TrainerGuard; here we only surface session + profile.
 *
 * We intentionally do NOT sign the user out on transient profile-load
 * errors (network, RLS hiccup) · only when the row is genuinely absent,
 * which means the account has no profile and cannot be a coach.
 */

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import type { Profile } from '../types/database';

interface OtpResult {
  success: boolean;
  error?: string;
}

interface AuthContextType {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  requestOtp: (email: string) => Promise<OtpResult>;
  verifyOtp: (email: string, token: string) => Promise<OtpResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  // Guards against reacting to our own signOut / duplicate events.
  const currentUserId = useRef<string | null>(null);

  useEffect(() => {
    let active = true;

    const loadProfile = async (userId: string) => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle();

        if (!active) return;

        if (error) {
          // Transient (network / RLS) · keep the session, don't sign out.
          console.error('Профилот не се вчита (привремена грешка):', error.message);
          setProfile(null);
          return;
        }

        if (!data) {
          // Genuinely no profile row -> this account cannot be a coach.
          console.warn('Нема профил за корисникот, се одјавувам.');
          await supabase.auth.signOut();
          setProfile(null);
          return;
        }

        setProfile(data as Profile);
      } finally {
        if (active) setLoading(false);
      }
    };

    const syncSession = (next: Session | null) => {
      setSession(next);
      const nextUserId = next?.user?.id ?? null;
      currentUserId.current = nextUserId;

      if (nextUserId) {
        setLoading(true);
        void loadProfile(nextUserId);
      } else {
        setProfile(null);
        setLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      if (active) syncSession(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!active) return;
      // Only re-load the profile when the user actually changed.
      const nextUserId = next?.user?.id ?? null;
      if (nextUserId === currentUserId.current && nextUserId !== null) {
        setSession(next);
        return;
      }
      syncSession(next);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const requestOtp = async (email: string): Promise<OtpResult> => {
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false },
    });
    if (error) return { success: false, error: error.message };
    return { success: true };
  };

  const verifyOtp = async (email: string, token: string): Promise<OtpResult> => {
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: token.trim(),
      type: 'email',
    });
    if (error) return { success: false, error: error.message };
    return { success: true };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    currentUserId.current = null;
  };

  return (
    <AuthContext.Provider value={{ session, profile, loading, requestOtp, verifyOtp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};
