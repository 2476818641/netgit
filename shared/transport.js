// Only public download routes participate. Dynamic APIs, registries requiring
// authentication, signed URLs, partial and conditional reads bypass both layers.
const publicPaths = /^\/(?:npm|pypi|maven|jsdelivr|unpkg|imgur|catbox|ghproxy|gitlab)\//;
const bypass = ['authorization', 'proxy-authorization', 'cookie', 'range', 'x-api-key',
  'api-key', 'x-auth-token', 'private-token', 'x-access-token', 'upgrade', 'pragma'];

function cacheKey(request) {
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.search || !publicPaths.test(url.pathname) ||
      bypass.some(name => request.headers.has(name)) ||
      [...request.headers.keys()].some(name => name.startsWith('if-')) ||
      /no-cache|no-store|max-age\s*=\s*0/i.test(request.headers.get('cache-control') || '')) return null;
  // Cloudflare Cache API keys must stay on our own host. Separate variants even
  // when the runtime does not implement HTTP Vary matching.
  url.searchParams.set('__netgit_cache', '1.3');
  for (const field of ['accept', 'accept-encoding', 'origin']) {
    if (request.headers.has(field)) url.searchParams.set(field, request.headers.get(field));
  }
  return url.href;
}

function freshness(response) {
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
  return Math.max(0, Math.min(300, ...ages.map(m => Number(m[1]) - age)));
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

export async function forward(request, targetUrl, headers, cache, ctx) {
  const key = cache && cacheKey(request);
  if (key) {
    try {
      const cached = await cache.match(key);
      if (cached) return withStatus(cached, 'HIT');
    } catch {
      console.warn('Cache lookup failed; using upstream');
    }
  }

  const init = { method: request.method, headers, redirect: 'follow' };
  if (request.body && request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
    init.duplex = 'half'; // Required by Node fetch for a ReadableStream body.
  }
  const upstream = await fetch(new Request(targetUrl, init));
  const ttl = key && (!cache.canStore || cache.canStore(upstream)) ? freshness(upstream) : 0;
  const result = withStatus(upstream, ttl ? 'MISS' : 'BYPASS', ttl);
  if (ttl) {
    const save = async () => {
      try {
        await cache.put(key, result.clone());
      } catch {
        console.warn('Cache write failed; serving upstream response');
      }
    };
    if (ctx?.waitUntil) ctx.waitUntil(save());
    else await save();
  }
  return result;
}
