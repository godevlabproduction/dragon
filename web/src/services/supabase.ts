/**
 * Supabase client — Dragon coach web dashboard.
 *
 * Reads the live project credentials from Vite env (`.env`):
 *   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY  ->  project orvynqqtcanhefrimium
 * Sessions persist in localStorage and auto-refresh, so a coach stays
 * signed in across reloads.
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Недостасуваат Supabase env променливи. Провери го .env (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: window.localStorage,
  },
});
