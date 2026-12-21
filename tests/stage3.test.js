import test from 'node:test';
import assert from 'node:assert/strict';
import { proxyRules } from '../shared/config.js';
import { resolveRoute } from '../shared/proxy-logic.js';
import { get30DayStats, healthCheckTargets, saveHealthCheckToKV } from '../shared/health-checker.js';
import { serveRequest } from '../shared/proxy-handler.js';
import { buildProxyUrl } from '../web/assets/link.js';
import { generateStaticHomePage } from '../web/home.js';
import { renderHealth } from '../web/health.js';

const origin = 'https://site.invalid:8443';
const generate = (prefix, input) => buildProxyUrl(origin, prefix, proxyRules[prefix], input);
const run = kv => serveRequest(new Request(`${origin}/health`), { kv, env: { NETGIT_LOG_LEVEL: 'off' } });

test('index publishes generated examples matching all proxy rules', () => {
  const page = generateStaticHomePage('Pages', origin);
  assert.match(page, /<script type="module" src="\/assets\/home.js"/);
  assert.match(page, /href="\/health"/);
  for (const [prefix, rule] of Object.entries(proxyRules)) {
    if (rule.type === 'health') continue;
    const url = new URL(generate(prefix, rule.examplePath.trim() || '/'));
    assert.equal(url.origin, origin);
    assert.equal(resolveRoute(url).prefix, prefix);
    assert.ok(page.includes(`data-path="${url.pathname}${url.search}"`));
  }
});

test('builder accepts URL, host, base-relative and path input without dropping query or anchor', () => {
  const tail = 'user/a%2Fb?tag=one&tag=two#section';
  assert.equal(generate('/ghproxy/', `https://github.com/${tail}`), `${origin}/ghproxy/github.com/${tail}`);
  assert.equal(generate('/', `github.com/${tail}`), `${origin}/github.com/${tail}`);
  assert.equal(generate('/gitlab/', 'http://gitlab.com/test'), `${origin}/gitlab/http://gitlab.com/test`);
  assert.equal(generate('/maven/', `https://repo1.maven.org/maven2/${tail}`), `${origin}/maven/${tail}`);
  assert.equal(generate('/npm/', `/@vue/${tail}`), `${origin}/npm/@vue/${tail}`);
  assert.equal(generate('/ssh/', '/'), `${origin}/ssh/`);
});

test('builder explains unsupported inputs before generating a link', () => {
  for (const [prefix, input] of [['/npm/', ''], ['/ghproxy/', 'https://notgithub.com/a'], ['/ghproxy/', 'https://user@github.com/a'],
    ['/maven/', 'https://repo1.maven.org/elsewhere/a'], ['/npm/', 'https://example.org/a'], ['/npm/', '../health'], ['/', 'ftp://github.com/a']]) {
    assert.throws(() => generate(prefix, input), Error);
  }
});

test('missing KV and empty KV produce different empty states, not simulated history', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null));
  const unbound = await (await run()).text();
  assert.match(unbound, /历史存储未绑定/);
  const kv = { get: t.mock.fn(async () => null), put: t.mock.fn() };
  const empty = await (await run(kv)).text();
  assert.match(empty, /尚未采集到历史记录/);
  assert.doesNotMatch(empty, /class="chart"|99\.96%|0\.00%/);
  assert.ok(kv.put.mock.calls.every(c => c.arguments[0] === 'health-cache:github-api:v1'));
  assert.equal(kv.get.mock.calls.filter(c => c.arguments[0].startsWith('stats:daily:')).length, 30);
});

test('monitor covers every configured upstream and separates GitHub sites', () => {
  assert.equal(new Set(healthCheckTargets.map(t => t.name)).size, 23);
  const hosts = new Set(healthCheckTargets.map(t => new URL(t.url).hostname));
  for (const rule of Object.values(proxyRules)) {
    if (rule.type === 'health') continue;
    const url = rule.type === 'url' ? rule.examplePath : rule.type === 'host' ? `https://${rule.target}` : rule.target;
    assert.ok(hosts.has(new URL(url).hostname), url);
  }
  assert.ok(hosts.has('api.github.com'));
});

test('concurrent checks share one fetch; GitHub observes Retry-After across cold starts and cron', async t => {
  const start = Date.UTC(2026, 4, 3, 8);
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const records = new Map();
  const kv = { get: async key => records.get(key), put: async (key, value) => records.set(key, value) };
  let github = 0, other = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.method, ['https://ghcr.io/v2/', 'https://ai.zhongygod.com/v1/models'].includes(url) ? 'GET' : 'HEAD');
    if (url === 'https://api.github.com') {
      github++;
      if (github === 1) return new Response(null, { status: 429, headers: { 'Retry-After': '3600' } });
    } else other++;
    return new Response(null);
  });
  const first = await import('../shared/health-checker.js?cold-start');
  const run = module => module.checkAllTargets(5000, { kv });
  const results = await Promise.all(Array.from({ length: 8 }, () => run(first)));
  assert.equal(github, 1);
  assert.equal(other, healthCheckTargets.length - 1);
  const api = results[0].targets.find(t => t.name === 'GitHub');
  assert.equal(api.rateLimited, true);
  assert.equal(api.status, 'degraded');
  assert.equal(Date.parse(api.nextCheckAt), start + 3_600_000);
  await saveHealthCheckToKV(kv, results[0]);
  t.mock.timers.tick(60_000);
  await run(first);
  assert.equal(github, 1);
  assert.equal(other, 2 * (healthCheckTargets.length - 1));
  t.mock.timers.tick(1_740_000);
  const second = await import('../shared/health-checker.js?another-worker');
  await saveHealthCheckToKV(kv, await run(second));
  assert.equal(github, 1);
  assert.equal((await get30DayStats(kv)).targets.GitHub.degradedCount, 1);
  t.mock.timers.tick(1_800_000);
  const fresh = (await run(second)).targets.find(t => t.name === 'GitHub');
  assert.equal(github, 2);
  assert.equal(fresh.status, 'healthy');
  assert.equal(Date.parse(fresh.nextCheckAt) - Date.parse(fresh.checkedAt), 900_000);
});

test('Zhongygod checks API reachability without a key and rejects HTML challenge pages', async t => {
  const { checkTargetLatency } = await import('../shared/health-checker.js');
  const target = healthCheckTargets.find(t => t.url === 'https://ai.zhongygod.com/v1/models');
  const replies = [Response.json({}, { status: 401 }), new Response('challenge'), Response.json({}, { status: 403 })];
  const seen = [];
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    seen.push([init.method, new Headers(init.headers).has('authorization')]);
    return replies.shift();
  });
  for (const status of ['healthy', 'degraded', 'degraded']) assert.equal((await checkTargetLatency(target)).status, status);
  assert.deepEqual(seen, Array(3).fill(['GET', false]));
  assert.equal(generate('/ai2/', 'https://ai.zhongygod.com/v1'), `${origin}/ai2/v1`);
  assert.throws(() => generate('/ai/', 'https://ai.zhongygod.com/v1'));
});

test('Zhongygod 403 HTML is a reachable but restricted endpoint, not a timeout or a healthy API', async t => {
  const { checkTargetLatency } = await import('../shared/health-checker.js');
  t.mock.method(globalThis, 'fetch', async () => new Response('denied', { status: 403, headers: { 'Content-Type': 'text/html' } }));
  const target = await checkTargetLatency(healthCheckTargets.find(t => t.url === 'https://ai.zhongygod.com/v1/models'));
  assert.equal(target.accessRestricted, true);
  assert.equal(target.available, false);
  assert.equal(target.status, 'degraded');
  const html = renderHealth({ version: 'test', timestamp: new Date().toISOString(), status: 'degraded',
    checks: { summary: { total: 1, healthy: 0, degraded: 1, unhealthy: 0 }, targets: [target] } });
  assert.match(html, /访问受限/);
  assert.doesNotMatch(html, /连接失败/);
});

test('GHCR probes its GET endpoint once and releases the response body', async t => {
  const { checkTargetLatency } = await import('../shared/health-checker.js');
  let cancelled = false;
  const fetch = t.mock.method(globalThis, 'fetch', async (_, init) => init.method === 'GET'
    ? new Response(new ReadableStream({ cancel() { cancelled = true; } }), { status: 401 })
    : new Response(null, { status: 405 }));
  const result = await checkTargetLatency(healthCheckTargets.find(t => t.name === 'GHCR'));
  assert.equal(result.available, true);
  assert.equal(cancelled, true);
  assert.equal(fetch.mock.callCount(), 1);
});

test('403 cooldown never hides denial or mislabels plain forbidden as quota exhaustion', async t => {
  const start = Date.UTC(2026, 4, 6);
  t.mock.timers.enable({ apis: ['Date'], now: start });
  let headers = {};
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 403, headers }));
  const { checkAllTargets } = await import('../shared/health-checker.js?forbidden');
  const api = async () => (await checkAllTargets()).targets.find(t => t.name === 'GitHub');
  const first = await api();
  assert.equal(first.status, 'degraded');
  assert.equal(first.rateLimited, false);
  assert.equal(Date.parse(first.nextCheckAt), start + 1_800_000);
  t.mock.timers.tick(1_800_000);
  headers = { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(start / 1000 + 5400) };
  const next = await api();
  assert.equal(next.rateLimited, true);
  assert.equal(Date.parse(next.nextCheckAt), start + 5_400_000);
});

test('Workers KV reads all UTC buckets in one batch', async () => {
  const kv = { getWithMetadata() {}, async get(keys) {
    assert.equal(keys.length, 30);
    return new Map([[keys[29], JSON.stringify({ checkCount: 1, targets: {} })]]);
  } };
  assert.equal((await get30DayStats(kv)).summary.totalChecks, 1);
});

test('daily aggregation weights attempts, preserves UTC gaps, omits missing latency', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1, 3) });
  const records = new Map();
  const kv = { get: async key => records.get(key), put: async (key, content) => records.set(key, content) };
  const checks = { targets: [{ name: 'GitHub', type: 'api', status: 'healthy', latency: 20 }] };
  await saveHealthCheckToKV(kv, checks);
  t.mock.timers.tick(2 * 86400000);
  const failed = { targets: [{ name: 'GitHub', type: 'api', status: 'unhealthy', latency: 1, error: 'connection_failed' }] };
  await saveHealthCheckToKV(kv, failed);
  t.mock.timers.tick(1);
  await saveHealthCheckToKV(kv, failed);
  const stats = await get30DayStats(kv);
  assert.equal(stats.daily.length, 30);
  assert.deepEqual(stats.summary, { totalChecks: 3, daysWithData: 2, availability: '33.33' });
  assert.deepEqual(stats.daily.at(-3), { date: '2026-01-01', checks: 1, avgLatency: 20, availability: '100.00' });
  assert.equal(stats.daily.at(-2).availability, null);
  assert.equal(stats.daily.at(-1).availability, '0.00');
  assert.equal(stats.daily.at(-1).avgLatency, null);
  assert.equal(stats.targets.GitHub.avgLatency, 20);
  assert.equal(stats.targets.GitHub.latencySamples, 1);
});

test('dashboard uses recorded samples, escapes values and keeps broken series disconnected', async () => {
  let i = 0;
  const kv = { get: () => [1, 4, 5].includes(i++) ? JSON.stringify({ checkCount: 1, targets: {
    GitHub: { name: 'GitHub', type: 'api', totalLatency: 120, latencyCount: 1, healthyCount: 1, degradedCount: 0, unhealthyCount: 0, timeoutCount: 0 }
  } }) : null };
  const stats30d = await get30DayStats(kv);
  const html = renderHealth({ status: 'unhealthy', version: 'test', timestamp: new Date().toISOString(), stats30d,
    checks: { summary: { total: 1, healthy: 0, degraded: 0, unhealthy: 1 }, targets: [
      { name: '<tag>', type: 'api', status: 'unhealthy', latency: 'timeout', error: 'timeout', url: 'https://example.org' }
    ] } });
  assert.match(html, /&lt;tag&gt;/);
  assert.match(html, /超时/);
  assert.equal(html.match(/<line /g).length, 1);
  assert.equal(html.match(/<circle /g).length, 3);
  assert.doesNotMatch(html, /NaN|undefined|<tag>/);
});
