/**
 * r2-sign-upload. returns a presigned PUT URL for uploading an exercise video,
 * thumbnail, or the coach story hero photo directly to the Cloudflare R2
 * `dragon` bucket, plus the public URL to store on the relevant row.
 *
 * The browser (coach dashboard) POSTs { filename, contentType, kind } with its
 * Supabase auth token; Supabase verifies the JWT before this runs. We sign an
 * S3 PUT with the R2 credentials (kept as function secrets) and hand back a
 * short-lived upload URL. the file never passes through this function.
 *
 * Secrets required (set via `supabase secrets set` / MCP):
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL
 */

import { AwsClient } from 'npm:aws4fetch@1.0.20';
import { corsHeaders } from '../_shared/cors.ts';

const json = (body: unknown, status = 200, cors: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'content-type': 'application/json' },
  });

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(-60) || 'file';

// M7 (21 Aug 2026): the presigned PUT didn't pin Content-Type in the
// signature, so the browser could set it freely — anyone who passed the
// trainer check could upload arbitrary bytes as text/html to the public R2
// bucket (a stored-XSS/phishing page on our own domain). Now the type is
// part of the signed request (the client MUST send exactly this
// Content-Type on the PUT or the signature won't match), allowlisted to
// video/image, and capped by content-length-range.
const ALLOWED_TYPES = /^(video|image)\//;
const MAX_BYTES = 500 * 1024 * 1024; // 500MB — generous for exercise demo video

Deno.serve(async (req) => {
  const cors = corsHeaders(req);
  const respond = (body: unknown, status = 200) => json(body, status, cors);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return respond({ error: 'Method not allowed' }, 405);

  try {
    // Only the trainer may mint upload URLs for the public exercise bucket.
    const auth = req.headers.get('Authorization') ?? '';
    const userRes = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
      headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY')! },
    });
    const user = userRes.ok ? await userRes.json() : null;
    if (!user?.id) return respond({ error: 'unauthorized' }, 401);
    const profRes = await fetch(
      `${Deno.env.get('SUPABASE_URL')}/rest/v1/profiles?id=eq.${user.id}&select=is_trainer`,
      { headers: { apikey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` } },
    );
    const prof = (await profRes.json())?.[0];
    if (!prof?.is_trainer) return respond({ error: 'forbidden' }, 403);

    const accountId = Deno.env.get('R2_ACCOUNT_ID');
    const bucket = Deno.env.get('R2_BUCKET');
    const publicBase = Deno.env.get('R2_PUBLIC_URL');
    const accessKeyId = Deno.env.get('R2_ACCESS_KEY_ID');
    const secretAccessKey = Deno.env.get('R2_SECRET_ACCESS_KEY');
    if (!accountId || !bucket || !publicBase || !accessKeyId || !secretAccessKey) {
      return respond({ error: 'R2 secrets not configured.' }, 500);
    }

    const { filename, kind, contentType, size } = await req.json().catch(() => ({}));

    if (typeof contentType !== 'string' || !ALLOWED_TYPES.test(contentType)) {
      return respond({ error: 'contentType must be video/* or image/*' }, 400);
    }
    if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) {
      return respond({ error: 'size (bytes) is required' }, 400);
    }
    if (size > MAX_BYTES) {
      return respond({ error: `file exceeds ${MAX_BYTES} byte limit` }, 400);
    }

    // Coach story hero photo lives under its own top-level prefix, not
    // exercises/ — everything else (video/thumbnail) is unchanged.
    const key =
      kind === 'coach-photo'
        ? `coach/${crypto.randomUUID()}-${slug(String(filename ?? 'file'))}`
        : `exercises/${kind === 'thumbnail' ? 'thumbnails' : 'videos'}/${crypto.randomUUID()}-${slug(String(filename ?? 'file'))}`;

    const client = new AwsClient({ accessKeyId, secretAccessKey, region: 'auto', service: 's3' });
    const endpoint = `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${key}`;
    // Content-Type and Content-Length are part of the signature (signed
    // headers), so the actual PUT must send exactly this type and size —
    // the browser can no longer set an arbitrary Content-Type or exceed
    // the declared size once the URL is signed.
    const signed = await client.sign(endpoint, {
      method: 'PUT',
      headers: { 'content-type': contentType, 'content-length': String(size) },
      aws: { signQuery: true },
    });

    const base = publicBase.replace(/\/+$/, '');
    return respond({ uploadUrl: signed.url, publicUrl: `${base}/${key}`, key, requiredHeaders: { 'content-type': contentType, 'content-length': String(size) } });
  } catch (e) {
    return respond({ error: String(e) }, 500);
  }
});
