/**
 * r2-sign-upload. returns a presigned PUT URL for uploading an exercise video
 * (or thumbnail) directly to the Cloudflare R2 `dragon` bucket, plus the public
 * URL to store on the exercise row.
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

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
  });

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(-60) || 'file';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    // Only the trainer may mint upload URLs for the public exercise bucket.
    const auth = req.headers.get('Authorization') ?? '';
    const userRes = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
      headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY')! },
    });
    const user = userRes.ok ? await userRes.json() : null;
    if (!user?.id) return json({ error: 'unauthorized' }, 401);
    const profRes = await fetch(
      `${Deno.env.get('SUPABASE_URL')}/rest/v1/profiles?id=eq.${user.id}&select=is_trainer`,
      { headers: { apikey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` } },
    );
    const prof = (await profRes.json())?.[0];
    if (!prof?.is_trainer) return json({ error: 'forbidden' }, 403);

    const accountId = Deno.env.get('R2_ACCOUNT_ID');
    const bucket = Deno.env.get('R2_BUCKET');
    const publicBase = Deno.env.get('R2_PUBLIC_URL');
    const accessKeyId = Deno.env.get('R2_ACCESS_KEY_ID');
    const secretAccessKey = Deno.env.get('R2_SECRET_ACCESS_KEY');
    if (!accountId || !bucket || !publicBase || !accessKeyId || !secretAccessKey) {
      return json({ error: 'R2 secrets not configured.' }, 500);
    }

    const { filename, kind } = await req.json().catch(() => ({}));
    const folder = kind === 'thumbnail' ? 'thumbnails' : 'videos';
    const key = `exercises/${folder}/${crypto.randomUUID()}-${slug(String(filename ?? 'file'))}`;

    const client = new AwsClient({ accessKeyId, secretAccessKey, region: 'auto', service: 's3' });
    const endpoint = `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${key}`;
    // Sign the URL only (query auth); the client sends its own Content-Type on PUT.
    const signed = await client.sign(endpoint, {
      method: 'PUT',
      aws: { signQuery: true },
    });

    const base = publicBase.replace(/\/+$/, '');
    return json({ uploadUrl: signed.url, publicUrl: `${base}/${key}`, key });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
