/**
 * Supabase Client Configuration
 *
 * Shared Supabase client for all database operations
 * Handles auth, realtime subscriptions, storage
 */

import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import 'react-native-url-polyfill/auto';
import { secureSessionStorage } from './secureSessionStorage';

// Environment variables - hardcoded for Expo
export const SUPABASE_URL = 'https://orvynqqtcanhefrimium.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ydnlucXF0Y2FuaGVmcmltaXVtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MTA2MTMsImV4cCI6MjA5OTA4NjYxM30._th40c3n3YIXd9vi4U0fiwzBdDDb6UcO-hKjdD9jT-g';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('❌ Missing Supabase configuration');
  throw new Error('Supabase URL and Anon Key are required');
}

// Debug: log every Supabase request (method, endpoint, status, duration).
// __DEV__ only · stripped from production builds automatically.
const loggingFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : (input as Request).url;
  const method = init?.method || 'GET';
  // Trim to the interesting part: /rest/v1/table?filters or /auth/v1/...
  const path = url.replace(SUPABASE_URL, '').split('&')[0];
  const started = Date.now();
  try {
    const res = await fetch(input as any, init);
    const ms = Date.now() - started;
    const icon = res.ok ? '🟢' : '🔴';
    console.log(`${icon} ${method} ${path} → ${res.status} (${ms}ms)`);
    if (!res.ok) {
      // Log error body without consuming the original response
      const clone = res.clone();
      clone.text().then(body => console.log(`   ↳ ${body.slice(0, 200)}`)).catch(() => {});
    }
    return res;
  } catch (err: any) {
    console.log(`💥 ${method} ${path} → NETWORK FAIL (${Date.now() - started}ms): ${err.message}`);
    throw err;
  }
};

// Create Supabase client
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    // M2: session (refresh + access token) is encrypted at rest — see
    // secureSessionStorage.ts for why plain AsyncStorage wasn't safe here.
    storage: secureSessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  ...(__DEV__ ? { global: { fetch: loggingFetch } } : {}),
});

// Keep the access token refreshing across background/foreground on native.
// Supabase's auto-refresh runs on a JS timer that iOS suspends in the
// background; without this, the token can lapse and the app fails auth calls
// (and previously logged users out) on resume. Refresh only while active.
//
// startAutoRefresh() alone only resumes the periodic "check and refresh if
// close to expiry" timer — it doesn't force an immediate check. After the
// app sits backgrounded long enough for the token to actually lapse, a
// screen's own fetch (e.g. a tab's useFocusEffect) can fire the moment the
// app becomes active, before that timer's next tick — supabase-js then
// treats the expired session as no session for that one request rather than
// sending a stale token, so it goes out anon-only. RLS-gated writes/reads
// then fail with a plain policy violation (not a 401), which is exactly
// what a real trainer account intermittently hit on iOS: fine right after
// signing in, broken again after the app had been backgrounded a while.
// getSession() forces that check immediately on resume instead of waiting.
AppState.addEventListener('change', state => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
    supabase.auth.getSession();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});

// Helper function to check if user is authenticated
export const isAuthenticated = async (): Promise<boolean> => {
  const { data: { session } } = await supabase.auth.getSession();
  return session !== null;
};

// Helper function to get current user ID
export const getCurrentUserId = async (): Promise<string | null> => {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.id || null;
};

// Helper function to sign out
export const signOut = async (): Promise<void> => {
  await supabase.auth.signOut();
};

console.log('✅ Supabase client initialized');
