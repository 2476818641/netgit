import test from 'node:test';
import assert from 'node:assert/strict';
import { proxyRules } from '../shared/config.js';
import { resolveRoute } from '../shared/proxy-logic.js';
import { get30DayStats, saveHealthCheckToKV } from '../shared/health-checker.js';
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
  assert.equal(kv.put.mock.callCount(), 0);
  assert.equal(kv.get.mock.callCount(), 30);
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
