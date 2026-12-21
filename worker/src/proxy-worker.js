import { serveRequest } from '../../shared/proxy-handler.js';
import { checkAllTargets, saveHealthCheckToKV } from '../../shared/health-checker.js';
import { runtimeSettings, logger } from '../../shared/runtime.js';

export default {
  fetch(request, env, ctx) {
    return serveRequest(request, {
      platform: 'cloudflare', env, ctx, assets: env.ASSETS, kv: env.KV, cache: globalThis.caches?.default
    });
  },

  async scheduled(event, env) {
    const settings = runtimeSettings(env);
    const log = logger('cloudflare', settings.logLevel, crypto.randomUUID());
    if (!env.KV) return log('scheduled_skipped', { reason: 'kv_not_bound' });
    const results = await checkAllTargets(settings.healthTimeoutMs, { kv: env.KV, log });
    if (!await saveHealthCheckToKV(env.KV, results)) {
      log('kv_write_failed', {}, true);
      throw new Error('Failed to persist health check');
    }
    log('scheduled_saved', results.summary);
  }
};
