/**
 * delete-own-account. Permanently deletes the CALLING user's own account
 * (App Store 5.1.1(v) / Google Play account-deletion requirement).
 *
 * A plain SQL `delete from auth.users` (the previous approach, see
 * migrations/025) hits '42501 permission denied' — that table isn't
 * writable directly even from a SECURITY DEFINER function in this project.
 * The supported path is the Auth Admin API, which only the service_role
 * key can call, so this has to be a server-side function rather than a
 * client-callable RPC.
 *
 * Caller identity comes from verifying their own bearer token against
 * /auth/v1/user (same pattern as r2-sign-upload) — never a client-supplied
 * id, so this can only ever delete the caller's own account.
 *
 * Order matters: storage cleanup first (still needs the user's own JWT so
 * cleanup_own_storage_objects()'s auth.uid() resolves), THEN
 * admin.deleteUser(), which cascades auth.users -> profiles -> everything
 * else (workout_logs, messages, posts, ...) via existing FK CASCADEs.
 * If deleteUser() ran first, the storage cleanup RPC would have no valid
 * session left to authenticate with.
 */

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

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

  // Forward the caller's own token so auth.uid() inside the function
  // resolves to them, not the service role.
  const asCaller = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { error: cleanupError } = await asCaller.rpc('cleanup_own_storage_objects');
  if (cleanupError) {
    console.error('delete-own-account: storage cleanup failed', cleanupError);
    return respond({ error: 'server error' }, 500);
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    console.error('delete-own-account: deleteUser failed', deleteError);
    return respond({ error: 'server error' }, 500);
  }

  return respond({ success: true });
});
