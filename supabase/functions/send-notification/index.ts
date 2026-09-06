/**
 * Send Push Notification — DEPRECATED, kept only as a stub.
 *
 * H7 (21 Aug 2026): this function had zero auth of any kind — a bare
 * POST {userId, title, body, data} to its public URL would blast an
 * arbitrary, attacker-chosen push notification (including a phishing deep
 * link) to any user, appearing to come from the real app. Confirmed no
 * caller anywhere in mobile/src, web/src, or supabase/functions references
 * "send-notification" — push-dispatch/index.ts does the identical job
 * correctly, gated behind an x-push-secret header, and is the only thing
 * actually called from the database triggers. This function is intended
 * to be deleted outright (see the migration notes / deployment step that
 * removes it); this stub is a fallback in case the deployed copy outlives
 * the deletion step, so the endpoint stays inert rather than reintroducing
 * the hole if it's ever redeployed by accident.
 */

import { corsHeaders } from '../_shared/cors.ts';

Deno.serve((req) => {
  const cors = corsHeaders(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  return new Response(
    JSON.stringify({ error: 'This function has been retired. Use push-dispatch instead.' }),
    { status: 410, headers: { ...cors, 'content-type': 'application/json' } },
  );
});
