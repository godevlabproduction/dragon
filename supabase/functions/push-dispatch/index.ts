/**
 * push-dispatch. sends Expo push notifications for app events.
 *
 * Called by database triggers (via pg_net) with a shared secret. NOT by
 * clients. Payload: { user_id, title, body, data? }. Looks up the user's
 * Expo push tokens and delivers via the Expo Push API. Invalid tokens
 * (DeviceNotRegistered) are pruned.
 */

const SECRET = Deno.env.get('PUSH_WEBHOOK_SECRET');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  if (!SECRET || req.headers.get('x-push-secret') !== SECRET) {
    return new Response('forbidden', { status: 403 });
  }

  try {
    const { user_id, title, body, data } = await req.json();
    if (!user_id || !title) return new Response('bad payload', { status: 400 });

    const tokRes = await fetch(
      `${SUPABASE_URL}/rest/v1/push_tokens?user_id=eq.${user_id}&select=expo_push_token`,
      { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } },
    );
    const tokens: { expo_push_token: string }[] = await tokRes.json();
    if (!Array.isArray(tokens) || !tokens.length) {
      return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
    }

    const messages = tokens.map((t) => ({
      to: t.expo_push_token,
      sound: 'default',
      title,
      body: body ?? '',
      data: data ?? {},
      channelId: 'default',
    }));

    const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(messages),
    });
    const result = await pushRes.json();

    // Prune dead tokens so we stop pushing to uninstalled devices.
    const tickets = Array.isArray(result?.data) ? result.data : [];
    for (let i = 0; i < tickets.length; i++) {
      if (tickets[i]?.details?.error === 'DeviceNotRegistered') {
        await fetch(
          `${SUPABASE_URL}/rest/v1/push_tokens?expo_push_token=eq.${encodeURIComponent(tokens[i].expo_push_token)}`,
          { method: 'DELETE', headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } },
        );
      }
    }

    return new Response(JSON.stringify({ sent: messages.length }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  } catch (e) {
    return new Response(String(e), { status: 500 });
  }
});
