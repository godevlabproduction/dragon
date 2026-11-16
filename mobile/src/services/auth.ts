/**
 * Authentication Service
 *
 * Handles email/password authentication flow
 * 1. User signs up with email + password + username
 * 2. User signs in with email + password
 * 3. Creates profile on first login
 */

import { supabase } from './supabase';
import { toUserMessage } from '../utils/errors';

export interface AuthError {
  message: string;
  code?: string;
}

// Fixed-code accounts: these emails sign in with a fixed 6-digit code
// instead of a real emailed OTP — the App Store / Play Store reviewer (no
// inbox), and the coach's own account (9 Sep 2026: so he isn't stuck waiting
// for an email each time). Same UI (email → 6-digit field). The codes are
// NOT stored here — only the identifying emails, which aren't secrets — the
// `review-login` edge function holds them as the FIXED_LOGIN_ACCOUNTS
// project secret and checks server-side, so nothing guessable ships in the
// app bundle, and a code can be rotated any time without a new build.
// NOTE: an email listed here can ONLY sign in with its fixed code on mobile
// (no real OTP is ever requested for it).
const FIXED_CODE_EMAILS = new Set(['godevlabagency@gmail.com', 'coachdragonn@gmail.com']);
const isReviewEmail = (email: string) => FIXED_CODE_EMAILS.has(email.trim().toLowerCase());

const verifyReviewLogin = async (
  email: string,
  token: string
): Promise<{ success: boolean; userId?: string; error?: AuthError }> => {
  try {
    const { data, error } = await supabase.functions.invoke('review-login', {
      body: { email: email.trim().toLowerCase(), token: token.trim() },
    });
    if (error || !data?.access_token || !data?.refresh_token) {
      return { success: false, error: { message: 'Verification failed' } };
    }
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    });
    if (sessionError) {
      return { success: false, error: { message: toUserMessage(sessionError, 'Verification failed') } };
    }
    return { success: true, userId: data.user_id };
  } catch (error: any) {
    return { success: false, error: { message: toUserMessage(error, 'Verification failed') } };
  }
};

/**
 * Send a 6-digit OTP code to the user's email (passwordless auth).
 * - Sign-up flow: allowCreate=true + username/fullName stored in user metadata
 *   so the profile can be created after verification.
 * - Login flow: allowCreate=false · unknown emails get a friendly error
 *   instead of silently creating an account without a username.
 */
export const sendOtp = async (
  email: string,
  opts: { allowCreate: boolean; username?: string; fullName?: string }
): Promise<{ success: boolean; error?: AuthError }> => {
  if (isReviewEmail(email)) {
    // No real code to send · the review account verifies server-side.
    return { success: true };
  }
  try {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: opts.allowCreate,
        data: opts.username
          ? { username: opts.username, full_name: opts.fullName }
          : undefined,
      },
    });

    if (error) {
      const message = /not allowed|signups/i.test(error.message)
        ? 'Не постои сметка со овој email. Регистрирајте се прво.'
        : toUserMessage(error, 'Неуспешно испраќање на код.');
      return { success: false, error: { message, code: error.name } };
    }

    console.log('📧 OTP sent'); // M1: not logging the address
    return { success: true };
  } catch (error: any) {
    console.error('❌ Error sending OTP:', error);
    return { success: false, error: { message: toUserMessage(error, 'Неуспешно испраќање на код.') } };
  }
};

/**
 * Verify the emailed 6-digit code. On success a session exists, so the
 * profile insert passes RLS; username comes from the OTP metadata (sign-up)
 * or falls back to the email prefix.
 */
export const verifyOtp = async (
  email: string,
  token: string
): Promise<{ success: boolean; userId?: string; error?: AuthError }> => {
  if (isReviewEmail(email)) {
    return verifyReviewLogin(email, token);
  }
  try {
    const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });

    if (error || !data.user) {
      return {
        success: false,
        error: { message: toUserMessage(error, 'Неточен или истечен код.'), code: error?.name },
      };
    }

    const meta = data.user.user_metadata || {};
    const username = meta.username || email.split('@')[0];
    const profileResult = await ensureProfile(data.user.id, email, username, meta.full_name);

    if (!profileResult.success) {
      return { success: false, error: profileResult.error };
    }

    console.log('✅ OTP verified, user signed in:', data.user.id);
    return { success: true, userId: data.user.id };
  } catch (error: any) {
    console.error('❌ Error verifying OTP:', error);
    return { success: false, error: { message: toUserMessage(error, 'Verification failed') } };
  }
};

/**
 * Sign in with email and password
 */
export const signInWithPassword = async (
  email: string,
  password: string
): Promise<{ success: boolean; userId?: string; error?: AuthError }> => {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return {
        success: false,
        error: {
          message: toUserMessage(error, 'Failed to sign in'),
          code: error.name,
        },
      };
    }

    if (!data.user) {
      return {
        success: false,
        error: {
          message: 'Sign in failed',
        },
      };
    }

    console.log('✅ User signed in:', data.user.id);
    return {
      success: true,
      userId: data.user.id,
    };
  } catch (error: any) {
    console.error('❌ Error signing in:', error);
    return {
      success: false,
      error: {
        message: toUserMessage(error, 'Failed to sign in'),
      },
    };
  }
};

/**
 * Sign up with email, password, and username
 */
export const signUp = async (
  email: string,
  password: string,
  username: string,
  fullName?: string
): Promise<{ success: boolean; userId?: string; error?: AuthError }> => {
  try {
    // Create auth user
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
          full_name: fullName,
        },
      },
    });

    if (error) {
      return {
        success: false,
        error: {
          message: toUserMessage(error, 'Failed to sign up'),
          code: error.name,
        },
      };
    }

    if (!data.user) {
      return {
        success: false,
        error: {
          message: 'Sign up failed',
        },
      };
    }

    // Create profile
    const profileResult = await ensureProfile(
      data.user.id,
      email,
      username,
      fullName
    );

    if (!profileResult.success) {
      return {
        success: false,
        error: profileResult.error,
      };
    }

    console.log('✅ User signed up:', data.user.id);
    return {
      success: true,
      userId: data.user.id,
    };
  } catch (error: any) {
    console.error('❌ Error signing up:', error);
    return {
      success: false,
      error: {
        message: toUserMessage(error, 'Failed to sign up'),
      },
    };
  }
};

/**
 * Create or update user profile after first login
 */
export const ensureProfile = async (
  userId: string,
  email: string,
  username: string,
  fullName?: string
): Promise<{ success: boolean; error?: AuthError }> => {
  try {
    // Check if profile exists
    const { data: existingProfile, error: fetchError } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', userId)
      .single();

    if (fetchError && fetchError.code !== 'PGRST116') {
      // PGRST116 = not found (expected for new users)
      throw fetchError;
    }

    if (existingProfile) {
      console.log('✅ Profile already exists for user:', userId);
      return { success: true };
    }

    // Create new profile
    const { error: insertError } = await supabase.from('profiles').insert({
      id: userId,
      email,
      username,
      full_name: fullName,
      subscription_tier: 'premium',
      subscription_status: 'active',
      is_trainer: false,
    });

    if (insertError) {
      // 23505 = unique violation. On a fresh sign-up the auth listener's
      // self-heal and this call race to insert the SAME id; whichever loses
      // hits a duplicate. The row exists either way, so that is success, not
      // an error · otherwise verifyOtp would pop a false "Грешка" alert while
      // the user is actually already signed in.
      if ((insertError as any).code === '23505') {
        console.log('✅ Profile already created (concurrent insert) for user:', userId);
        return { success: true };
      }
      throw insertError;
    }

    console.log('✅ Profile created for user:', userId);
    return { success: true };
  } catch (error: any) {
    console.error('❌ Error ensuring profile:', error);
    return {
      success: false,
      error: {
        message: toUserMessage(error, 'Failed to create profile'),
      },
    };
  }
};

/**
 * Get current user profile
 */
export const getCurrentProfile = async (): Promise<{
  data: any | null;
  error?: AuthError;
}> => {
  try {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      return { data: null };
    }

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .single();

    if (error) {
      throw error;
    }

    return { data: profile };
  } catch (error: any) {
    console.error('❌ Error fetching profile:', error);
    return {
      data: null,
      error: {
        message: toUserMessage(error, 'Failed to fetch profile'),
      },
    };
  }
};

/**
 * Sign out current user
 */
export const signOut = async (): Promise<{ success: boolean; error?: AuthError }> => {
  try {
    const { error } = await supabase.auth.signOut();

    if (error) {
      throw error;
    }

    // M2: offline-cached health/chat data (weekly plan, exercises,
    // progress, messages) shouldn't linger on device after sign-out. The
    // sync queue (not-yet-uploaded actions) is deliberately left alone —
    // clearing it here would silently lose real unsynced data.
    const { clearCache } = await import('./offline');
    await clearCache();

    console.log('✅ User signed out');
    return { success: true };
  } catch (error: any) {
    console.error('❌ Error signing out:', error);
    return {
      success: false,
      error: {
        message: toUserMessage(error, 'Failed to sign out'),
      },
    };
  }
};
