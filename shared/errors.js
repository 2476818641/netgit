import { renderError } from '../web/error.js';

export const noStore = { 'Cache-Control': 'no-store', 'X-Cache-Status': 'BYPASS' };
const messages = {
  400: ['invalid_request', '请求地址或格式无效'],
  403: ['domain_not_allowed', '目标域名不在允许列表中'],
  404: ['not_found', '未找到对应资源'],
  405: ['method_not_allowed', '此地址不支持该请求方法'],
  500: ['internal_error', '服务暂时无法处理请求'],
  502: ['upstream_error', '无法连接上游服务'],
  504: ['upstream_timeout', '等待上游响应超时']
};

export function isAccessPage(response) {
  return response.status === 403 && (response.headers.get('cf-mitigated') === 'challenge' ||
    /^text\/html(?:\s*;|$)/i.test(response.headers.get('content-type') ?? ''));
}

const upstreamDenied = ['upstream_access_restricted', '上游站点限制了访问，请联系站方确认服务范围。'];

export function errorResponse(request, status, requestId = crypto.randomUUID(), restricted = false) {
  const [code, message] = restricted ? upstreamDenied : messages[status];
  const html = request?.headers.get('accept')?.includes('text/html') &&
    !/^\/(?:health\/json\/?$|ai2\/v1(?:\/|$))/.test(new URL(request.url).pathname);
  const headers = new Headers(noStore);
  headers.set('X-Request-Id', requestId);
  headers.set('Content-Type', `${html ? 'text/html' : 'application/json'}; charset=utf-8`);
  if (status === 405) headers.set('Allow', 'GET, HEAD');
  const body = html ? renderError(status, message, requestId) : JSON.stringify({ error: { status, code, message, requestId } });
  return new Response(request?.method === 'HEAD' ? null : body, { status, headers });
}

export class UpstreamError extends Error {
  constructor(timedOut) {
    super(timedOut ? 'upstream_timeout' : 'upstream_error');
    this.status = timedOut ? 504 : 502;
  }
}
