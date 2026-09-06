/**
 * link-preview. fetches OpenGraph metadata (title/description/image) for a
 * URL shared in chat, so the client can render an Instagram/iMessage-style
 * link card instead of a bare blue link.
 *
 * Runs server-side specifically to dodge browser/RN fetch CORS restrictions
 * on arbitrary third-party sites. Any authenticated user may call this
 * (chat is the only caller); the target URL itself is untrusted, so the
 * fetch is capped in size and time, redirects are followed manually with
 * SSRF re-validation on every hop, and the response is treated as plain
 * text, never executed.
 */

import { corsHeaders } from '../_shared/cors.ts';

const json = (body: unknown, status = 200, cors: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'content-type': 'application/json' },
  });

const MAX_BYTES = 500_000;
const FETCH_TIMEOUT_MS = 6000;
const MAX_REDIRECTS = 5;
const MAX_HEADER_BYTES = 16_384;

// --- SSRF guard ------------------------------------------------------------
// A chat user controls the URL end-to-end (including where its redirects
// point), so before every hop we resolve the hostname ourselves and reject
// anything that lands on loopback / private / link-local / cloud metadata
// address space. Resolving again immediately before the fetch does NOT
// close a DNS-rebinding TOCTOU window on its own: fetch() re-resolves the
// hostname internally, so a DNS server under attacker control can answer
// our validation lookup and fetch()'s own lookup differently. To actually
// close that gap we resolve once, validate, and then connect a raw socket
// directly to that exact IP (SNI/cert verification still uses the original
// hostname) — no further hostname resolution ever happens after the check.

const isPrivateIPv4 = (ip: string): boolean => {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true; // malformed → treat as unsafe
  const [a, b] = parts;
  if (a === 127) return true; // loopback
  if (a === 10) return true; // RFC1918
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 169 && b === 254) return true; // link-local incl. 169.254.169.254 cloud metadata
  if (a === 0) return true; // "this network"
  if (a >= 224) return true; // multicast/reserved
  return false;
};

const isPrivateIPv6 = (ip: string): boolean => {
  const lower = ip.toLowerCase();
  if (lower === '::1') return true; // loopback
  if (lower === '::') return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true; // link-local
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique local (fc00::/7)
  if (lower.startsWith('::ffff:')) return isPrivateIPv4(lower.replace('::ffff:', '')); // IPv4-mapped
  return false;
};

const isPrivateIp = (ip: string): boolean => (ip.includes(':') ? isPrivateIPv6(ip) : isPrivateIPv4(ip));

/** Resolve a hostname and return one safe address to pin the connection to,
 * or null if it's unsafe/unresolvable. Fails CLOSED on any resolution
 * error. If ANY resolved address is private, the whole hostname is
 * rejected rather than picking a "safe-looking" one — a server answering
 * with a mix of public and internal addresses is exactly the rebinding
 * pattern this guards against. An IP-literal host is checked directly. */
const resolveSafeIp = async (hostname: string): Promise<string | null> => {
  if (hostname === 'localhost') return null;
  if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return isPrivateIPv4(hostname) ? null : hostname;
  if (hostname.includes(':')) return isPrivateIPv6(hostname) ? null : hostname; // bracketed IPv6 literal (brackets stripped by URL parsing)

  try {
    let aRecords: string[] = [];
    let aaaaRecords: string[] = [];
    try {
      aRecords = await Deno.resolveDns(hostname, 'A');
    } catch {
      // no A records is fine as long as AAAA resolves
    }
    try {
      aaaaRecords = await Deno.resolveDns(hostname, 'AAAA');
    } catch {
      // no AAAA records is fine as long as A resolved
    }
    const all = [...aRecords, ...aaaaRecords];
    if (!all.length) return null;
    if (all.some((ip) => isPrivateIp(ip))) return null;
    return aRecords[0] ?? aaaaRecords[0];
  } catch (err) {
    console.error('link-preview: DNS resolution failed, rejecting', hostname, err);
    return null;
  }
};

/** Pure validity check (no connection made) · used for validating an
 * og:image URL that's only ever returned to the client, never fetched
 * here, so no pinned connection is needed for it. */
const hostIsSafe = async (hostname: string): Promise<boolean> => (await resolveSafeIp(hostname)) !== null;

const metaTag = (html: string, prop: string): string | null => {
  // Matches either attribute order: property/name first or content first.
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']*)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${prop}["']`, 'i');
  const match = html.match(re1) || html.match(re2);
  return match ? decodeHtmlEntities(match[1]) : null;
};

const decodeHtmlEntities = (s: string): string =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

const titleTag = (html: string): string | null => {
  const match = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  return match ? decodeHtmlEntities(match[1].trim()) : null;
};

// --- Raw, IP-pinned HTTP client ---------------------------------------------
// A minimal HTTP/1.1 client over a socket connected directly to a
// pre-validated IP. Only what link-preview needs: a single GET, status +
// headers, and a body capped at MAX_BYTES (chunked or content-length or
// close-delimited). Deliberately not a general-purpose client.

const indexOfBytes = (haystack: Uint8Array, needle: Uint8Array): number => {
  if (needle.length === 0) return 0;
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
};

const concatChunks = (chunks: Uint8Array[]): Uint8Array => {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
};

class SocketReader {
  private buf = new Uint8Array(0);
  private eof = false;

  constructor(private conn: Deno.Conn) {}

  private async fill(): Promise<boolean> {
    if (this.eof) return false;
    const chunk = new Uint8Array(16_384);
    const n = await this.conn.read(chunk);
    if (n === null) {
      this.eof = true;
      return false;
    }
    const next = new Uint8Array(this.buf.length + n);
    next.set(this.buf);
    next.set(chunk.subarray(0, n), this.buf.length);
    this.buf = next;
    return true;
  }

  async readUntil(marker: string, maxBytes: number): Promise<Uint8Array> {
    const markerBytes = new TextEncoder().encode(marker);
    for (;;) {
      const idx = indexOfBytes(this.buf, markerBytes);
      if (idx !== -1) {
        const result = this.buf.subarray(0, idx);
        this.buf = this.buf.subarray(idx + markerBytes.length);
        return result;
      }
      if (this.buf.length > maxBytes) throw new Error('link-preview: marker not found within limit');
      if (!(await this.fill())) throw new Error('link-preview: connection closed before marker found');
    }
  }

  async readLine(): Promise<string> {
    return new TextDecoder().decode(await this.readUntil('\r\n', 4096));
  }

  /** Read exactly `n` bytes, or fewer if the connection closes first. */
  async readExact(n: number): Promise<Uint8Array> {
    while (this.buf.length < n) {
      if (!(await this.fill())) break;
    }
    const take = Math.min(n, this.buf.length);
    const result = this.buf.subarray(0, take);
    this.buf = this.buf.subarray(take);
    return result;
  }

  /** Read until EOF or `max` bytes total, whichever comes first. */
  async readUpTo(max: number): Promise<Uint8Array> {
    while (this.buf.length < max) {
      if (!(await this.fill())) break;
    }
    return this.buf.subarray(0, Math.min(max, this.buf.length));
  }
}

const buildRawRequest = (path: string, hostHeader: string): Uint8Array => {
  const lines = [
    `GET ${path} HTTP/1.1`,
    `Host: ${hostHeader}`,
    'User-Agent: Mozilla/5.0 (compatible; DragonLinkPreview/1.0)',
    'Accept: text/html,application/xhtml+xml,*/*;q=0.8',
    'Accept-Encoding: identity',
    'Connection: close',
    '\r\n',
  ];
  return new TextEncoder().encode(lines.join('\r\n'));
};

const readChunkedBody = async (reader: SocketReader, maxBytes: number): Promise<Uint8Array> => {
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const sizeLine = (await reader.readLine()).split(';')[0].trim();
    const size = parseInt(sizeLine, 16);
    if (!Number.isFinite(size) || size < 0 || size === 0) break;
    const remaining = maxBytes - total;
    if (remaining <= 0) break;
    const toRead = Math.min(size, remaining);
    const chunk = await reader.readExact(toRead);
    parts.push(new Uint8Array(chunk));
    total += chunk.length;
    if (toRead < size || total >= maxBytes) break; // capped mid-chunk · stop instead of precisely draining the rest
    await reader.readExact(2); // CRLF terminating this chunk's data
  }
  return concatChunks(parts);
};

interface RawResponse {
  status: number;
  headers: Map<string, string>;
  body: Uint8Array;
}

/** One plain-HTTP hop over a raw socket pinned to `ip` · the exact address
 * `resolveSafeIp` validated. No further DNS lookup happens for this
 * hostname, so there is no TOCTOU window between the SSRF check and the
 * connection actually used.
 *
 * HTTPS deliberately does NOT go through this path — see `httpsFetch`
 * below for why pinning isn't done there. */
const pinnedHttpFetch = async (
  ip: string,
  port: number,
  hostname: string,
  path: string,
  signal: AbortSignal
): Promise<RawResponse> => {
  if (signal.aborted) throw new Error('link-preview: aborted');

  const conn = await Deno.connect({ hostname: ip, port });

  let closed = false;
  const safeClose = () => {
    if (closed) return;
    closed = true;
    try {
      conn.close();
    } catch {
      // already closed
    }
  };
  const onAbort = () => safeClose();
  signal.addEventListener('abort', onAbort);

  try {
    await conn.write(buildRawRequest(path, hostname));

    const reader = new SocketReader(conn);
    const headerText = new TextDecoder().decode(await reader.readUntil('\r\n\r\n', MAX_HEADER_BYTES));
    const [statusLine, ...headerLines] = headerText.split('\r\n');
    const statusMatch = statusLine.match(/^HTTP\/1\.[01]\s+(\d{3})/);
    const status = statusMatch ? parseInt(statusMatch[1], 10) : 0;

    const headers = new Map<string, string>();
    for (const line of headerLines) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      headers.set(line.slice(0, idx).trim().toLowerCase(), line.slice(idx + 1).trim());
    }

    const isChunked = headers.get('transfer-encoding')?.toLowerCase().includes('chunked') ?? false;
    const contentLengthHeader = headers.get('content-length');
    const contentLength = contentLengthHeader ? parseInt(contentLengthHeader, 10) : null;

    let body: Uint8Array;
    if (isChunked) {
      body = await readChunkedBody(reader, MAX_BYTES);
    } else if (contentLength != null && Number.isFinite(contentLength)) {
      body = new Uint8Array(await reader.readExact(Math.min(contentLength, MAX_BYTES)));
    } else {
      body = new Uint8Array(await reader.readUpTo(MAX_BYTES));
    }

    return { status, headers, body };
  } finally {
    signal.removeEventListener('abort', onAbort);
    safeClose();
  }
};

/** One HTTPS hop via the native `fetch()`, using the original hostname.
 *
 * Deno's `connectTls` has no `servername`/SNI-override option, and
 * `Deno.createHttpClient` exposes no custom resolver either, so there is no
 * public API to "connect to this pinned IP, but run TLS (SNI + certificate
 * hostname check) against this other hostname" the way Node's `tls.connect
 * ({ host: ip, servername })` allows. The only way to force an IP-pinned
 * HTTPS connection here would be `unsafelyDisableHostnameVerification`,
 * which is a strictly worse trade: it breaks SNI-based virtual hosting for
 * most real sites (they'd see the IP as SNI, not the domain, and serve the
 * wrong vhost or reject outright) AND removes the one barrier that already
 * meaningfully limits a rebinding attack against HTTPS targets — even if
 * fetch()'s internal DNS lookup lands on a rebound private-range address
 * mid-race, the handshake only succeeds against infrastructure holding a
 * CA-trusted certificate for the attacker's own hostname, which internal
 * services (auth containers, metadata endpoints, databases, ...) don't
 * have. So HTTPS keeps validate-then-fetch, with the SSRF check placed as
 * close to the fetch call as possible to keep that window minimal, and
 * relies on Deno's normal TLS validation as a second, independent barrier
 * plain HTTP doesn't get (which is why HTTP is fully IP-pinned instead). */
const httpsFetch = async (parsed: URL, signal: AbortSignal): Promise<RawResponse> => {
  const res = await fetch(parsed.toString(), {
    signal,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DragonLinkPreview/1.0)' },
    redirect: 'manual',
  });
  const headers = new Map<string, string>();
  res.headers.forEach((v, k) => headers.set(k.toLowerCase(), v));

  let body = new Uint8Array(0);
  if (res.body) {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (total < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    await reader.cancel().catch(() => {});
    body = new Uint8Array(concatChunks(chunks).subarray(0, MAX_BYTES));
  }
  return { status: res.status, headers, body };
};

/** Fetch with manual redirect handling · every hop (including the first
 * request) is resolved and SSRF-checked before it's followed; plain HTTP
 * hops are pinned to the validated IP, HTTPS hops go through `httpsFetch`
 * (see its comment for why). */
const safeFetch = async (
  startUrl: string,
  signal: AbortSignal
): Promise<{ finalUrl: string; body: Uint8Array } | null> => {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

    const ip = await resolveSafeIp(parsed.hostname);
    if (!ip) {
      console.error('link-preview: blocked unsafe host', parsed.hostname);
      return null;
    }

    const isHttps = parsed.protocol === 'https:';
    const port = parsed.port ? parseInt(parsed.port, 10) : isHttps ? 443 : 80;
    const path = parsed.pathname + parsed.search || '/';

    const res = isHttps
      ? await httpsFetch(parsed, signal)
      : await pinnedHttpFetch(ip, port, parsed.hostname, path, signal);

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return null;
      current = new URL(location, current).toString();
      continue;
    }
    if (res.status < 200 || res.status >= 300) return null;
    return { finalUrl: current, body: res.body };
  }
  return null; // too many redirects
};

Deno.serve(async (req) => {
  const cors = corsHeaders(req);
  const respond = (body: unknown, status = 200) => json(body, status, cors);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return respond({ error: 'Method not allowed' }, 405);

  try {
    const auth = req.headers.get('Authorization') ?? '';
    const userRes = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
      headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY')! },
    });
    if (!userRes.ok) return respond({ error: 'unauthorized' }, 401);

    const { url } = await req.json();
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
      return respond({ error: 'invalid url' }, 400);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    let html = '';
    let finalUrl = url;
    try {
      const result = await safeFetch(url, controller.signal);
      if (!result) return respond({ error: 'fetch failed' }, 200);
      finalUrl = result.finalUrl;
      html = new TextDecoder('utf-8').decode(result.body);
    } finally {
      clearTimeout(timer);
    }

    const title = metaTag(html, 'og:title') || titleTag(html) || url;
    const description = metaTag(html, 'og:description') || metaTag(html, 'description');
    let image = metaTag(html, 'og:image');
    if (image && !/^https?:\/\//i.test(image)) {
      // Resolve a relative og:image URL against the page's own origin.
      try {
        image = new URL(image, finalUrl).toString();
      } catch {
        image = null;
      }
    }
    // An attacker-controlled og:image pointing at a private address would
    // otherwise get rendered client-side as an <Image> fetch · validate it
    // the same way as the page fetch itself.
    if (image) {
      try {
        const imgHost = new URL(image).hostname;
        if (!(await hostIsSafe(imgHost))) image = null;
      } catch {
        image = null;
      }
    }
    const siteName = metaTag(html, 'og:site_name') || new URL(finalUrl).hostname;

    return respond({ url: finalUrl, title, description, image, siteName });
  } catch (err) {
    console.error('link-preview error:', err);
    return respond({ error: 'internal error' }, 200);
  }
});
