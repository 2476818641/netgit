import { UpstreamError } from './errors.js';
import { VERSION } from './runtime.js';

// Only routes explicitly marked cacheable in config can reach cacheKey().
const bypass = ['authorization', 'proxy-authorization', 'cookie', 'range', 'x-api-key',
  'api-key', 'x-auth-token', 'private-token', 'x-access-token', 'upgrade', 'pragma'];

function cacheKey(request, maxAge) {
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.search ||
      bypass.some(name => request.headers.has(name)) ||
      [...request.headers.keys()].some(name => name.startsWith('if-')) ||
      /no-cache|no-store|max-age\s*=\s*0/i.test(request.headers.get('cache-control') || '')) return null;
  // Cloudflare Cache API keys must stay on our own host. Separate variants even
  // when the runtime does not implement HTTP Vary matching.
  url.searchParams.set('__netgit_cache', `${VERSION}-${maxAge}`);
  for (const field of ['accept', 'accept-encoding', 'origin']) {
    if (request.headers.has(field)) url.searchParams.set(field, request.headers.get(field));
  }
  return url.href;
}

function freshness(response, maxAge) {
  const h = response.headers;
  if (response.status !== 200 || h.has('set-cookie') || h.has('content-range') || h.has('vercel-cdn-cache-control') ||
      h.has('www-authenticate') || h.has('pragma') || h.has('cdn-cache-control') ||
      h.has('cloudflare-cdn-cache-control') || h.has('surrogate-control')) return 0;
  if (h.has('vary') && h.get('vary').toLowerCase().split(',').some(v =>
    !['accept', 'accept-encoding', 'origin'].includes(v.trim()))) return 0;
  const policy = h.get('cache-control') || '';
  if (/private|no-cache|no-store/i.test(policy)) return 0;
  const ages = [...policy.matchAll(/(?:^|,)\s*(?:s-)?max-?age\s*=\s*"?(\d+)"?\s*(?=,|$)/gi)];
  if (ages.length === 0 || !/(?:^|,)\s*(?:public\s*(?:,|$)|s-maxage\s*=)/i.test(policy)) return 0;
  const age = Number(h.get('age') || 0);
  if (!Number.isSafeInteger(age) || age < 0) return 0;
  return Math.max(0, Math.min(maxAge, ...ages.map(m => Number(m[1]) - age)));
}

function withStatus(response, status, ttl) {
  const headers = new Headers(response.headers);
  headers.set('X-Cache-Status', status);
  if (ttl !== undefined) {
    headers.set('Cache-Control', ttl ? `public, max-age=${ttl}` : 'private, no-store');
    for (const name of ['cdn-cache-control', 'cloudflare-cdn-cache-control', 'vercel-cdn-cache-control', 'surrogate-control']) {
      headers.delete(name);
    }
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

const hopHeaders = ['connection', 'keep-alive', 'proxy-authorization', 'proxy-authenticate',
  'te', 'trailer', 'transfer-encoding', 'upgrade'];

function requestHeaders(request, node) {
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) {
    if (hopHeaders.includes(name) || ['host', 'cdn-loop', 'content-length', 'expect'].includes(name) ||
        /^(cf-|x-forwarded-|x-vercel-|x-nf-)/i.test(name)) headers.delete(name);
  }
  // Node fetch auto-decompresses responses, so prefer identity for downloads.
  if (node) headers.set('accept-encoding', 'identity');
  return headers;
}

export async function forward(request, targetUrl, { cache, ctx, settings, log, node, redirect = 'follow' }) {
  const key = cache && cacheKey(request, settings.cacheSeconds);
  if (key) {
    try {
      const cached = await cache.match(key);
      if (cached) return withStatus(cached, 'HIT');
    } catch {
      log('cache_read_failed', {}, true);
    }
  }

  const controller = new AbortController();
  // AI routes reject redirects rather than resending an API key or request body elsewhere.
  const init = { method: request.method, headers: requestHeaders(request, node),
    redirect: redirect === 'error' ? 'manual' : 'follow', signal: controller.signal };
  if (request.body && request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
    init.duplex = 'half'; // Required by Node fetch for a ReadableStream body.
  }
  // Only bound the wait for response headers. Do not interrupt SSE or downloads.
  const timer = setTimeout(() => controller.abort(), settings.timeoutMs);
  let upstream;
  try {
    upstream = await fetch(new Request(targetUrl, init));
    if (redirect === 'error' && [301, 302, 303, 307, 308].includes(upstream.status)) {
      await upstream.body?.cancel();
      throw new UpstreamError(false);
    }
  } catch {
    throw new UpstreamError(controller.signal.aborted);
  } finally {
    clearTimeout(timer);
  }
  const ttl = key && (!cache.canStore || cache.canStore(upstream)) ? freshness(upstream, settings.cacheSeconds) : 0;
  const result = withStatus(upstream, ttl ? 'MISS' : 'BYPASS', ttl);
  for (const name of hopHeaders) result.headers.delete(name);
  if (node && result.body && /^(?:gzip|deflate|br)$/i.test(result.headers.get('content-encoding') || '')) {
    result.headers.delete('content-encoding');
    result.headers.delete('content-length');
  }
  if (ttl) {
    const save = async () => {
      try {
        await cache.put(key, result.clone());
      } catch {
        log('cache_write_failed', {}, true);
      }
    };
    if (ctx?.waitUntil) ctx.waitUntil(save());
    else await save();
  }
  return result;
}
