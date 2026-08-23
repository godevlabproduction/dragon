/**
 * delete-own-account. Permanently deletes the CALLING user's own account
 * (App Store 5.1.1(v) / Google Play account-deletion requirement).
 *
 * A plain SQL `delete from auth.users` (an earlier approach, see
 * migrations/025) hits '42501 permission denied' — that table isn't
 * writable directly even from a SECURITY DEFINER function in this project.
 * The same turned out to be true for `delete from storage.objects`
 * (cleanup_own_storage_objects(), also migrations/025) — some base grant
 * the function owner needs on that table isn't there either. Both are
 * replaced here with the actual supported API surface: the Storage API
 * and the Auth Admin API, both callable with the service_role key, which
 * bypasses table-level grants and RLS entirely rather than depending on
 * them being configured a particular way.
 *
 * Caller identity comes from verifying their own bearer token against
 * /auth/v1/user (same pattern as r2-sign-upload) — never a client-supplied
 * id, so this can only ever delete the caller's own account.
 *
 * Storage cleanup is best-effort: every bucket's objects live under a
 * <user_id>/... prefix (see 019/020 in the storage stream), so listing then
 * removing each user's own folder covers all of them. A cleanup failure is
 * logged but never blocks the actual account deletion below — orphaned
 * files are a lesser problem than an account that Apple's reviewer can
 * demonstrably see does NOT get deleted.
 */

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

const BUCKETS = ['chat-media', 'feed-images', 'meal-images', 'avatars', 'progress-photos'];

const json = (body: unknown, status = 200, cors: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  const cors = corsHeaders(req);
  const respond = (body: unknown, status = 200) => json(body, status, cors);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return respond({ error: 'method not allowed' }, 405);

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
  const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const authHeader = req.headers.get('Authorization') ?? '';
  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: authHeader, apikey: SUPABASE_ANON_KEY },
  });
  const user = userRes.ok ? await userRes.json() : null;
  if (!user?.id) return respond({ error: 'unauthorized' }, 401);

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  for (const bucket of BUCKETS) {
    const { data: files, error: listError } = await admin.storage.from(bucket).list(user.id);
    if (listError) {
      console.error(`delete-own-account: list ${bucket} failed`, listError);
      continue;
    }
    if (files && files.length > 0) {
      const paths = files.map((f) => `${user.id}/${f.name}`);
      const { error: removeError } = await admin.storage.from(bucket).remove(paths);
      if (removeError) console.error(`delete-own-account: remove ${bucket} failed`, removeError);
    }
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    console.error('delete-own-account: deleteUser failed', deleteError);
    // TEMP diagnostic (23 Aug 2026): surfacing the real message/code so it's
    // visible on-device without needing to pull function logs separately.
    return respond({ error: `deleteUser: ${deleteError.message ?? deleteError.code ?? 'unknown'}` }, 500);
  }

  return respond({ success: true });
});
