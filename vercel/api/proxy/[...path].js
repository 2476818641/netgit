import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { serveRequest } from '../../../shared/proxy-handler.js';
import { errorResponse } from '../../../shared/errors.js';
import { logger, runtimeSettings } from '../../../shared/runtime.js';
import CacheManager from '../../../shared/cache-manager.js';

const cache = new CacheManager();
export const config = { api: { bodyParser: false } };

function toRequest(req) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }
  // Depending on the runtime req.url may already be the original client URL.
  const path = (req.url || '/').replace(/^\/api\/proxy\//, '/');
  const url = `https://${headers.get('host') || 'localhost'}${path}`;
  const method = req.method || 'GET';
  const init = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = Readable.toWeb(req);
    init.duplex = 'half';
  }
  return new Request(url, init);
}

export default async function handler(req, res) {
  let request;
  try { request = toRequest(req); } catch { /* malformed input */ }
  const response = request
    ? await serveRequest(request, { platform: 'vercel', env: process.env, cache, node: true })
    : errorResponse(null, 400);
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    if (key !== 'set-cookie') res.setHeader(key, value);
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length) res.setHeader('Set-Cookie', cookies);
  if (!response.body) return res.end();
  try {
    await pipeline(Readable.fromWeb(response.body), res);
  } catch {
    const log = logger('vercel', runtimeSettings(process.env).logLevel, response.headers.get('x-request-id'));
    log('stream_interrupted', {}, true);
    if (!res.destroyed) res.destroy();
  }
}
