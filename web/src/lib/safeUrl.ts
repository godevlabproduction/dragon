/**
 * safeUrl.ts · only render remote images/media from hosts we own or trust.
 * avatar_url / image_url are client-writable, so an arbitrary value could be
 * a tracking pixel. Anything off the allowlist renders as "no image".
 */

const ALLOWED_HOSTS = [
  'orvynqqtcanhefrimium.supabase.co',
  'pub-05602aabe94b47bd827dbef7579ec68c.r2.dev',
  'images.unsplash.com',
];

export function safeImageSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('blob:') || url.startsWith('data:image/')) return url;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    return ALLOWED_HOSTS.includes(u.hostname) ? url : null;
  } catch {
    return null;
  }
}
