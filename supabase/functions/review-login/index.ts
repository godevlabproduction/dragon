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
import { corsHeaders } from '../_shared/cors.ts';

const json = (body: unknown, status = 200, cors: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

// L4 (21 Aug 2026): rate-limit state now lives in
// public.review_login_attempts (migrations/019_review_login_rate_limit.sql)
// instead of per-instance memory, so a cold start (which Deno edge
// functions hit often) can no longer hand an attacker a fresh budget.
// Two buckets, same shape as before: per-IP (MAX_ATTEMPTS) and a 'global'
// row (MAX_GLOBAL_ATTEMPTS) so rotating source IPs can't route around the
// per-IP cap. Only FAILED attempts are recorded — see the fix note this
// replaced, still true: the reviewer's own successful logins never
// consume the shared budget.
const MAX_ATTEMPTS = 8;
const MAX_GLOBAL_ATTEMPTS = 30;
const WINDOW_SECONDS = 10 * 60;

async function isLockedOut(admin: ReturnType<typeof createClient>, ip: string): Promise<boolean> {
  const [{ data: ipLocked }, { data: globalLocked }] = await Promise.all([
    admin.rpc('review_login_is_locked_out', { p_bucket_key: ip, p_max_attempts: MAX_ATTEMPTS, p_window_seconds: WINDOW_SECONDS }),
    admin.rpc('review_login_is_locked_out', { p_bucket_key: 'global', p_max_attempts: MAX_GLOBAL_ATTEMPTS, p_window_seconds: WINDOW_SECONDS }),
  ]);
  return Boolean(ipLocked) || Boolean(globalLocked);
}

async function recordFailure(admin: ReturnType<typeof createClient>, ip: string): Promise<void> {
  await Promise.all([
    admin.rpc('review_login_record_failure', { p_bucket_key: ip, p_window_seconds: WINDOW_SECONDS }),
    admin.rpc('review_login_record_failure', { p_bucket_key: 'global', p_window_seconds: WINDOW_SECONDS }),
  ]);
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req);
  const respond = (body: unknown, status = 200) => json(body, status, cors);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return respond({ error: 'method not allowed' }, 405);

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // The LEFTMOST entry of x-forwarded-for is whatever the client itself
  // sent and is fully spoofable (a caller can just set the header). The
  // RIGHTMOST entry is the one appended by our own immediate edge
  // gateway hop, which the client cannot forge.
  const forwardedFor = req.headers.get('x-forwarded-for');
  const ip = forwardedFor?.split(',').pop()?.trim() || 'unknown';
  if (await isLockedOut(admin, ip)) return respond({ error: 'too many attempts' }, 429);

  const { email, token } = await req.json().catch(() => ({ email: null, token: null }));

  const REVIEW_EMAIL = Deno.env.get('REVIEW_EMAIL');
  const REVIEW_CODE = Deno.env.get('REVIEW_CODE');
  if (!REVIEW_EMAIL || !REVIEW_CODE) return respond({ error: 'not configured' }, 500);

  if (
    typeof email !== 'string' ||
    typeof token !== 'string' ||
    email.trim().toLowerCase() !== REVIEW_EMAIL.toLowerCase() ||
    token.trim() !== REVIEW_CODE
  ) {
    await recordFailure(admin, ip);
    return respond({ error: 'invalid credentials' }, 401);
  }

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: REVIEW_EMAIL,
  });
  if (linkError || !linkData?.properties?.hashed_token) {
    console.error('review-login: generateLink failed', linkError);
    return respond({ error: 'server error' }, 500);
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
    return respond({ error: 'server error' }, 500);
  }

  return respond({
    access_token: sessionData.session.access_token,
    refresh_token: sessionData.session.refresh_token,
    user_id: sessionData.user?.id,
  });
});
