import { serveRequest } from '../../shared/proxy-handler.js';
import { errorResponse } from '../../shared/errors.js';
import CacheManager from '../../shared/cache-manager.js';

const cache = new CacheManager();
export const config = {
  path: '/*', preferStatic: true, excludedPath: ['/', '/index.html', '/assets', '/assets/*']
};

function fromEvent(event) {
  const headers = new Headers(event.headers);
  const url = event.rawUrl || `https://${headers.get('host') || 'localhost'}${event.path || '/'}${event.rawQuery ? '?' + event.rawQuery : ''}`;
  const method = event.httpMethod || 'GET';
  const init = { method, headers };
  if (event.body && !['GET', 'HEAD'].includes(method)) {
    init.body = event.isBase64Encoded ? Buffer.from(event.body, 'base64') : event.body;
  }
  return new Request(url, init);
}

export default async function handler(input) {
  const options = { platform: 'netlify', env: process.env, cache, node: true };
  if (input?.url && input.method && input.headers) return serveRequest(input, options);

  // Preserve the legacy event interface for callers using Lambda compatibility.
  let request;
  try { request = fromEvent(input); } catch { /* malformed input */ }
  const response = request ? await serveRequest(request, options) : errorResponse(null, 400);
  const headers = Object.fromEntries(response.headers);
  const cookies = response.headers.getSetCookie();
  delete headers['set-cookie'];
  return {
    statusCode: response.status, headers,
    ...(cookies.length ? { multiValueHeaders: { 'set-cookie': cookies } } : {}),
    isBase64Encoded: true, body: Buffer.from(await response.arrayBuffer()).toString('base64')
  };
}
