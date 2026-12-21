import { proxyWithCache } from '../../shared/proxy-handler.js';
import { proxyRules } from '../../shared/config.js';
import { checkAllTargets, saveHealthCheckToKV } from '../../shared/health-checker.js';

const routes = Object.keys(proxyRules).filter(path => path !== '/');

function isAsset(path) {
    if (routes.some(route => proxyRules[route].type === 'health'
        ? path === route || path === route + '/'
        : path.startsWith(route))) return false;
    // Only treat host-like paths as root proxies. A file name such as
    // /index.html must never be interpreted as a proxy target.
    if (/^\/https?:\/\//i.test(path)) return false;
    const host = path.split('/')[1].toLowerCase().split(':')[0];
    return !proxyRules['/'].allowedDomains.some(domain => host === domain || host.endsWith('.' + domain));
}

export default {
    async fetch(request, env, ctx) {
        const { pathname } = new URL(request.url);
        if (isAsset(pathname)) {
            if (env.ASSETS && ['GET', 'HEAD'].includes(request.method)) {
                return env.ASSETS.fetch(request);
            }
            return new Response('Not Found', { status: 404 });
        }
        return proxyWithCache(request, globalThis.caches?.default, env.KV, ctx);
    },

    async scheduled(event, env) {
        if (!env.KV) {
            console.warn('KV not bound; scheduled health check skipped');
            return;
        }
        const results = await checkAllTargets();
        const key = await saveHealthCheckToKV(env.KV, results);
        if (!key) throw new Error('Failed to persist health check');
        console.log('Health check saved:', key, results.summary);
    }
};
