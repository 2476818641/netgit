import { resolveRoute } from './proxy-logic.js';
import { checkAllTargets, get30DayStats } from './health-checker.js';
import { forward } from './transport.js';
import { errorResponse, isAccessPage, noStore, UpstreamError } from './errors.js';
import { runtimeSettings, logger, VERSION } from './runtime.js';
import { renderHealth } from '../web/health.js';

async function healthResponse(format, kv, settings, log) {
  const [checks, stats30d] = await Promise.all([
    checkAllTargets(settings.healthTimeoutMs, { kv, log }), get30DayStats(kv, log)
  ]);
  const { healthy, unhealthy, total } = checks.summary;
  const data = {
    status: healthy === total ? 'healthy' : unhealthy === total ? 'unhealthy' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: typeof process !== 'undefined' && process.uptime ? process.uptime() : 'N/A',
    service: 'NetGit Proxy Service', version: VERSION, checks, stats30d
  };
  if (format === 'json') return Response.json(data, { headers: noStore });
  return new Response(renderHealth(data), { headers: { ...noStore, 'Content-Type': 'text/html; charset=utf-8' } });
}

async function dispatch(request, route, options, settings, log, fail) {
  switch (route.type) {
    case 'asset': {
      if (!options.assets) return fail(404);
      if (!['GET', 'HEAD'].includes(request.method)) return fail(405);
      const asset = await options.assets.fetch(request);
      return asset.status === 404 ? fail(404) : asset;
    }
    case 'health':
      if (!['GET', 'HEAD'].includes(request.method)) return fail(405);
      return healthResponse(route.format, options.kv, settings, log);
    case 'proxy':
      return forward(request, route.targetUrl, {
        cache: route.cacheable && settings.cacheSeconds ? options.cache : null,
        ctx: options.ctx, settings, log, node: options.node, redirect: route.redirect
      });
    default:
      return fail(route.status);
  }
}

// One boundary for all public routes. Only rule prefixes (never URLs, request
// bodies, exception messages or headers) are included in application logs.
export async function serveRequest(request, options = {}) {
  const start = Date.now();
  const settings = runtimeSettings(options.env);
  const requestId = crypto.randomUUID();
  const log = logger(options.platform ?? 'local', settings.logLevel, requestId);
  const fail = status => errorResponse(request, status, requestId);
  let route, response;
  try {
    route = resolveRoute(new URL(request.url));
    response = await dispatch(request, route, options, settings, log, fail);
    if (route.prefix === '/ai2/' && isAccessPage(response)) {
      await response.body?.cancel().catch(() => {});
      response = errorResponse(request, 403, requestId, true);
    }
  } catch (error) {
    response = fail(error instanceof UpstreamError ? error.status : 500);
  }
  const headers = new Headers(response.headers);
  headers.set('X-Request-Id', requestId);
  log('request', {
    route: route?.prefix || 'unknown', method: request.method, status: response.status,
    cache: headers.get('X-Cache-Status') || 'BYPASS', durationMs: Date.now() - start
  }, response.status >= 500);
  return new Response(request.method === 'HEAD' ? null : response.body, {
    status: response.status, statusText: response.statusText, headers
  });
}
