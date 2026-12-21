// Only these settings cross the platform boundary. Never serialize env or bindings.
export const VERSION = '1.5.3';

function integer(value, fallback, min, max) {
  if (!/^\d+$/.test(String(value))) return fallback;
  const n = Number(value);
  return n >= min && n <= max ? n : fallback;
}

export function runtimeSettings(env = {}) {
  return {
    timeoutMs: integer(env.NETGIT_UPSTREAM_TIMEOUT_MS, 30000, 1000, 55000),
    healthTimeoutMs: integer(env.NETGIT_HEALTH_TIMEOUT_MS, 5000, 500, 15000),
    cacheSeconds: integer(env.NETGIT_CACHE_SECONDS, 300, 0, 3600),
    logLevel: ['off', 'error', 'info'].includes(env.NETGIT_LOG_LEVEL) ? env.NETGIT_LOG_LEVEL : 'error'
  };
}

export function logger(platform, level, requestId) {
  return (event, fields = {}, failed = false) => {
    if (level === 'off' || (!failed && level !== 'info')) return;
    const record = { event, level: failed ? 'error' : 'info', platform, version: VERSION, requestId, ...fields };
    console[failed ? 'error' : 'log'](JSON.stringify(record));
  };
}
