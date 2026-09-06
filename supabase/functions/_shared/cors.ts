/**
 * cors.ts · shared CORS origin allowlist for Dragon's edge functions.
 *
 * L10 (21 Aug 2026): all 5 public edge functions used a bare
 * `Access-Control-Allow-Origin: *`. Auth here is bearer-token, not
 * cookie-based, so this was never a classic CSRF vector — but it did mean
 * any website could invoke these functions using a bearer token obtained
 * through some other compromise (e.g. XSS elsewhere). Restricting to the
 * known web/dev origins closes that without affecting the mobile app
 * (native fetch doesn't send an Origin header, so CORS doesn't apply to
 * it at all — this only ever governs browser-originated requests).
 *
 * https://draganjovanov.com and https://www.draganjovanov.com both serve
 * the coach dashboard (apex 308-redirects to www; both are allowed since
 * a request can carry either as Origin depending on where it was
 * initiated from). localhost:3000 is the Vite dev server (web/vite.config.ts).
 */

const ALLOWED_ORIGINS = new Set([
  'https://draganjovanov.com',
  'https://www.draganjovanov.com',
  'http://localhost:3000',
]);

/** Returns CORS headers for this request — echoes Origin back only if it's
 * allowlisted, otherwise omits Access-Control-Allow-Origin entirely (the
 * browser then blocks the response from being read, which is the correct
 * "not allowed" behavior; the request itself isn't blocked server-side,
 * matching every other function's existing behavior of not gating on
 * Origin — this is a browser-enforced boundary, not an auth boundary). */
export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  };
  if (ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
  }
  return headers;
}
