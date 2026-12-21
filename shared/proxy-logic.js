import { proxyRules } from './config.js';

const routes = Object.entries(proxyRules).sort(([a], [b]) => b.length - a.length);
const allowed = (host, rule) => rule.allowedDomains.some(domain => host === domain || host.endsWith(`.${domain}`));

// Pure routing: no upstream requests, KV access or platform-specific rewrites.
export function resolveRoute(url) {
  const path = url.pathname;
  // Don't let the static site's SPA fallback answer retired API requests.
  if (path === '/ai2' || path.startsWith('/ai2/')) return { type: 'error', prefix: 'retired', status: 404 };
  for (const [prefix, rule] of routes) {
    if (rule.type === 'health') {
      if (path === prefix || path === `${prefix}/`) return { type: 'health', prefix, format: rule.format };
      continue;
    }
    if (!path.startsWith(prefix)) continue;
    const rest = path.slice(prefix.length);
    let targetUrl;
    if (rule.type === 'url') {
      const hasScheme = /^https?:\/\//i.test(rest);
      // Root URLs share their namespace with local files, unlike /ghproxy/.
      if (prefix === '/' && !hasScheme && !allowed(rest.split(/[/:]/, 1)[0].toLowerCase(), rule)) {
        return { type: 'asset', prefix: 'static' };
      }
      let target;
      try {
        target = new URL(`${hasScheme ? '' : 'https://'}${rest}${url.search}`);
      } catch {
        return { type: 'error', prefix, status: 400 };
      }
      if (target.username || target.password) return { type: 'error', prefix, status: 400 };
      if (!allowed(target.hostname, rule)) return { type: 'error', prefix, status: 403 };
      targetUrl = target.href;
    } else {
      const base = rule.type === 'host' && !/^https?:\/\//i.test(rule.target) ? `https://${rule.target}` : rule.target;
      targetUrl = `${base}/${rest}${url.search}`;
    }
    return { type: 'proxy', prefix, targetUrl, cacheable: rule.cache === true, redirect: rule.redirect ?? 'follow' };
  }
  return { type: 'error', prefix: 'unknown', status: 404 };
}
