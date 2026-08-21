/**
 * review-login. App Store / Play Store reviewer sign-in for the mobile app's
 * passwordless OTP flow (reviewers have no inbox to receive a real code).
 *
 * The client only knows the reviewer's EMAIL (not sensitive) and the shape
 * of the 6-digit field it already has. The actual code, and the check
 * against it, live ONLY here as project secrets (REVIEW_EMAIL, REVIEW_CODE)
 * — never shipped in the app bundle, and rotatable without a new build.
 *
 * On match, mints a real session for the pre-existing seeded reviewer
 * profile via the admin generateLink + verifyOtp(magiclink) pattern (no
 * password grant, nothing guessable beyond the 6-digit code itself, which
 * this endpoint rate-limits by IP well below Supabase's own auth limits).
 *
 * Secrets required (set via `supabase secrets set` / MCP):
 *   REVIEW_EMAIL, REVIEW_CODE, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 *   SUPABASE_ANON_KEY (the last three are auto-provided by Supabase).
 */

import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });

// Crude in-memory throttle · a fresh instance per cold start is fine, this
// only needs to blunt a naive brute force against the 6-digit code, not
// survive restarts.
const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60 * 1000;

// Global cap (not per-IP) on total failed attempts in the window, so
// rotating source IPs can't route around the per-IP bucket below.
let globalCount = 0;
let globalResetAt = 0;
const MAX_GLOBAL_ATTEMPTS = 30;

function rateLimited(ip: string): boolean {
  const now = Date.now();
  if (now > globalResetAt) {
    globalResetAt = now + WINDOW_MS;
    globalCount = 0;
  }
  globalCount += 1;
  if (globalCount > MAX_GLOBAL_ATTEMPTS) return true;

  const entry = attempts.get(ip);
  if (!entry || now > entry.resetAt) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_ATTEMPTS;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  // The LEFTMOST entry of x-forwarded-for is whatever the client itself
  // sent and is fully spoofable (a caller can just set the header). The
  // RIGHTMOST entry is the one appended by our own immediate edge
  // gateway hop, which the client cannot forge.
  const forwardedFor = req.headers.get('x-forwarded-for');
  const ip = forwardedFor?.split(',').pop()?.trim() || 'unknown';
  if (rateLimited(ip)) return json({ error: 'too many attempts' }, 429);

  const { email, token } = await req.json().catch(() => ({ email: null, token: null }));

  const REVIEW_EMAIL = Deno.env.get('REVIEW_EMAIL');
  const REVIEW_CODE = Deno.env.get('REVIEW_CODE');
  if (!REVIEW_EMAIL || !REVIEW_CODE) return json({ error: 'not configured' }, 500);

  if (
    typeof email !== 'string' ||
    typeof token !== 'string' ||
    email.trim().toLowerCase() !== REVIEW_EMAIL.toLowerCase() ||
    token.trim() !== REVIEW_CODE
  ) {
    return json({ error: 'invalid credentials' }, 401);
  }

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: REVIEW_EMAIL,
  });
  if (linkError || !linkData?.properties?.hashed_token) {
    console.error('review-login: generateLink failed', linkError);
    return json({ error: 'server error' }, 500);
  }

  // Redeem the admin-minted link server-side to get a real session — the
  // anon client is required here, verifyOtp on the admin client won't return
  // a session.
  const anon = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY')!);
  const { data: sessionData, error: verifyError } = await anon.auth.verifyOtp({
    token_hash: linkData.properties.hashed_token,
    type: 'magiclink',
  });
  if (verifyError || !sessionData.session) {
    console.error('review-login: verifyOtp failed', verifyError);
    return json({ error: 'server error' }, 500);
  }

  return json({
    access_token: sessionData.session.access_token,
    refresh_token: sessionData.session.refresh_token,
    user_id: sessionData.user?.id,
  });
});
