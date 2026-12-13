/**
 * review-login. Fixed-code sign-in for the mobile app's passwordless OTP
 * flow, for a small allowlist of accounts that can't (or shouldn't have
 * to) wait for a real emailed code:
 *   - the App Store / Play Store reviewer account (no inbox), and
 *   - the coach's own account (requested 9 Sep 2026 so he isn't blocked
 *     waiting for an email each time; acknowledged as a trade-off — see
 *     the note at the bottom).
 *
 * The client only knows WHICH emails take this path (not sensitive) and
 * the shape of the 6-digit field it already has. The actual codes, and the
 * check against them, live ONLY here as project secrets — never shipped in
 * the app bundle, and rotatable without a new build.
 *
 * Secrets:
 *   FIXED_LOGIN_ACCOUNTS — JSON object {"email":"code", ...}. Preferred.
 *   REVIEW_EMAIL, REVIEW_CODE — legacy single pair, still honoured as a
 *     fallback / in addition, so nothing breaks if the JSON isn't set.
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY (auto).
 *
 * On match, mints a real session for the MATCHED account via the admin
 * generateLink + verifyOtp(magiclink) pattern (no password grant, nothing
 * guessable beyond the 6-digit code itself, which this endpoint
 * rate-limits by IP and globally well below Supabase's own auth limits).
 *
 * Trade-off note: any allowlisted account is exactly as safe as its fixed
 * code. For the coach that means whoever learns the code can sign in with
 * full trainer access to every client's data. The rate limit makes
 * guessing impractical; it does nothing against the code leaking. Rotate
 * it (secrets set + no rebuild needed) if it ever does.
 */

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

const json = (body: unknown, status = 200, cors: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

// L4 (21 Aug 2026): rate-limit state now lives in
// public.review_login_attempts (migrations/019_review_login_rate_limit.sql)
// instead of per-instance memory, so a cold start (which Deno edge
// functions hit often) can no longer hand an attacker a fresh budget.
// Two buckets: per-IP (MAX_ATTEMPTS) and a 'global' row
// (MAX_GLOBAL_ATTEMPTS) so rotating source IPs can't route around the
// per-IP cap. Every attempt is counted BEFORE the code is compared (the RPC
// increments atomically and returns the new count), so a burst of parallel
// requests can't all slip through ahead of the counter. Successful logins
// therefore use one attempt too. Emails outside the allowlist can never
// succeed, so they only count against their IP, not the shared budget.
const MAX_ATTEMPTS = 8;
const MAX_GLOBAL_ATTEMPTS = 30;
const WINDOW_SECONDS = 10 * 60;

/** Counts one attempt and says whether it is within the limit. Fails closed. */
async function takeAttempt(
  admin: ReturnType<typeof createClient>,
  bucketKey: string,
  maxAttempts: number
): Promise<boolean> {
  const { data, error } = await admin.rpc('review_login_record_failure', {
    p_bucket_key: bucketKey,
    p_window_seconds: WINDOW_SECONDS,
  });
  if (error || typeof data !== 'number') {
    console.error('review-login: attempt counter failed', error);
    return false;
  }
  return data <= maxAttempts;
}

/** email (lowercased) -> fixed code, merged from the JSON secret and the legacy pair. */
function loadAccounts(): Map<string, string> {
  const accounts = new Map<string, string>();
  const raw = Deno.env.get('FIXED_LOGIN_ACCOUNTS');
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const [email, code] of Object.entries(parsed)) {
        if (typeof code === 'string' && code.trim()) accounts.set(email.trim().toLowerCase(), code.trim());
      }
    } catch (err) {
      console.error('review-login: FIXED_LOGIN_ACCOUNTS is not valid JSON', err);
    }
  }
  const legacyEmail = Deno.env.get('REVIEW_EMAIL');
  const legacyCode = Deno.env.get('REVIEW_CODE');
  if (legacyEmail && legacyCode && !accounts.has(legacyEmail.trim().toLowerCase())) {
    accounts.set(legacyEmail.trim().toLowerCase(), legacyCode.trim());
  }
  return accounts;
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
  if (!(await takeAttempt(admin, ip, MAX_ATTEMPTS))) return respond({ error: 'too many attempts' }, 429);

  const { email, token } = await req.json().catch(() => ({ email: null, token: null }));

  const accounts = loadAccounts();
  if (accounts.size === 0) return respond({ error: 'not configured' }, 500);

  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const expectedCode = accounts.get(normalizedEmail);
  if (!expectedCode) return respond({ error: 'invalid credentials' }, 401);
  if (!(await takeAttempt(admin, 'global', MAX_GLOBAL_ATTEMPTS))) {
    return respond({ error: 'too many attempts' }, 429);
  }
  if (typeof token !== 'string' || token.trim() !== expectedCode) {
    return respond({ error: 'invalid credentials' }, 401);
  }

  // Mint the session for the account that actually matched — not a fixed
  // one — so each allowlisted email signs in as itself.
  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: normalizedEmail,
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
