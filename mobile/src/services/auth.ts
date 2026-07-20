/**
 * Authentication Service
 *
 * Handles email/password authentication flow
 * 1. User signs up with email + password + username
 * 2. User signs in with email + password
 * 3. Creates profile on first login
 */

import { supabase } from './supabase';

export interface AuthError {
  message: string;
  code?: string;
}

/**
 * Send a 6-digit OTP code to the user's email (passwordless auth).
 * - Sign-up flow: allowCreate=true + username/fullName stored in user metadata
 *   so the profile can be created after verification.
 * - Login flow: allowCreate=false — unknown emails get a friendly error
 *   instead of silently creating an account without a username.
 */
export const sendOtp = async (
  email: string,
  opts: { allowCreate: boolean; username?: string; fullName?: string }
): Promise<{ success: boolean; error?: AuthError }> => {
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
        : error.message;
      return { success: false, error: { message, code: error.name } };
    }

    console.log('📧 OTP sent to:', email);
    return { success: true };
  } catch (error: any) {
    console.error('❌ Error sending OTP:', error);
    return { success: false, error: { message: error.message || 'Failed to send code' } };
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
  try {
    const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });

    if (error || !data.user) {
      return {
        success: false,
        error: { message: error?.message || 'Verification failed', code: error?.name },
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
    return { success: false, error: { message: error.message || 'Verification failed' } };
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
          message: error.message,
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
        message: error.message || 'Failed to sign in',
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
          message: error.message,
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
        message: error.message || 'Failed to sign up',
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
      subscription_tier: 'free',
      subscription_status: 'trial',
      is_trainer: false,
    });

    if (insertError) {
      throw insertError;
    }

    console.log('✅ Profile created for user:', userId);
    return { success: true };
  } catch (error: any) {
    console.error('❌ Error ensuring profile:', error);
    return {
      success: false,
      error: {
        message: error.message || 'Failed to create profile',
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
        message: error.message || 'Failed to fetch profile',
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

    console.log('✅ User signed out');
    return { success: true };
  } catch (error: any) {
    console.error('❌ Error signing out:', error);
    return {
      success: false,
      error: {
        message: error.message || 'Failed to sign out',
      },
    };
  }
};
