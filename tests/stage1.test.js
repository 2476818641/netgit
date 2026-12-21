import test from 'node:test';
import assert from 'node:assert/strict';
import { runVercel } from './vercel-adapter.js';
import { readFileSync } from 'node:fs';
import worker from '../worker/src/proxy-worker.js';
import netlify from '../netlify/functions/proxy.js';
import { VERSION } from '../shared/runtime.js';
import CacheManager from '../shared/cache-manager.js';
import { serveRequest } from '../shared/proxy-handler.js';
import { healthCheckTargets, checkAllTargets, get30DayStats, saveHealthCheckToKV } from '../shared/health-checker.js';
import { proxyRules } from '../shared/config.js';
import { generateStaticHomePage } from '../web/home.js';

const proxyWithCache = (request, cache) => serveRequest(request, { cache });

const url = path => `https://test.invalid${path}`;
const req = (path = '/npm/vue', options) => new Request(url(path), options);
const publicFile = (text = 'v1', headers = {}, status = 200) => new Response(text, {
  status, headers: { 'cache-control': 'public, max-age=600', 'content-length': String(text.length), ...headers }
});
const cacheStatus = response => response.headers.get('X-Cache-Status');
function mockGlobal(t, key, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
}
function memoryKV() {
  const store = new Map();
  return { store, async get(k) { return store.get(k); }, async put(k, v) { store.set(k, v); } };
}

test('Worker: MISS then HIT, only one upstream fetch, one header, own host key', async t => {
  const records = new Map();
  const pending = [];
  let calls = 0;
  mockGlobal(t, 'fetch', async () => publicFile(`v${++calls}`, { 'X-Cache-Status': 'legacy' }));
  mockGlobal(t, 'caches', { default: {
    match: async key => records.get(key)?.clone(),
    put: async (key, response) => records.set(key, response)
  } });
  const run = () => worker.fetch(req(), {}, { waitUntil: p => pending.push(p) });
  const first = await run();
  assert.equal(cacheStatus(first), 'MISS');
  assert.equal(await first.text(), 'v1');
  await Promise.all(pending);
  assert.equal(new URL([...records.keys()][0]).host, 'test.invalid');
  const second = await run();
  assert.equal(cacheStatus(second), 'HIT');
  assert.equal(await second.text(), 'v1');
  assert.equal(calls, 1);
});

test('Authenticated, dynamic, conditional, range and non-GET requests bypass a warm cache', async t => {
  const cache = new CacheManager();
  let calls = 0;
  mockGlobal(t, 'fetch', async () => publicFile(`v${++calls}`));
  await proxyWithCache(req(), cache);
  const requests = ['Authorization', 'Cookie', 'Range', 'If-None-Match', 'X-API-Key'].map(name =>
    req('/npm/vue', { headers: { [name]: 'test' } }));
  requests.push(req('/ai/v1/models'), req('/npm/vue?tag=next'), req('/ssh/'), req('/dockerproxy/v2/'),
    req('/npm/vue', { method: 'HEAD' }), req('/npm/vue', { method: 'POST', body: 'test' }),
    req('/npm/vue', { headers: { 'Cache-Control': 'no-cache' } }));
  for (const request of requests) {
    const result = await proxyWithCache(request, cache);
    assert.equal(cacheStatus(result), 'BYPASS');
    assert.match(result.headers.get('cache-control'), /no-store/);
  }
  assert.equal(calls, requests.length + 1);
  assert.equal(await (await proxyWithCache(req(), cache)).text(), 'v1');
});

test('Non-public responses, partial content and failures never populate shared storage', async t => {
  const cache = new CacheManager();
  const cases = ['private', 'no-cache', 'no-store', 'max-age=60', 'public, max-age=0', 'public, s-maxage=0, max-age=60']
    .map(policy => publicFile('v1', { 'cache-control': policy }));
  cases.push(publicFile('v1', { 'Set-Cookie': 'a=b' }), publicFile('v1', { Vary: '*' }),
    publicFile('v1', { Vary: 'Accept-Language' }), publicFile('v1', {}, 206), publicFile('v1', {}, 503));
  mockGlobal(t, 'fetch', async () => cases.shift());
  while (cases.length) assert.equal(cacheStatus(await proxyWithCache(req(), cache)), 'BYPASS');
  assert.equal(cache.entries.size, 0);
});

test('Memory cache respects variants, upstream lifetime, entry and byte limits', async t => {
  const cache = new CacheManager({ maxEntries: 2, maxBytes: 5, maxItemBytes: 4 });
  let now = 100000;
  t.mock.method(Date, 'now', () => now);
  mockGlobal(t, 'fetch', async () => publicFile('v1', { 'cache-control': 'public, max-age=20', age: '5' }));
  const run = accept => proxyWithCache(req('/npm/vue', { headers: { accept } }), cache);
  assert.equal(cacheStatus(await run('text/plain')), 'MISS');
  assert.equal(cacheStatus(await run('application/json')), 'MISS');
  assert.equal(cacheStatus(await run('text/plain')), 'HIT');
  await cache.put('third', publicFile('12'));
  assert.equal(cache.entries.size, 2);
  assert.equal(cacheStatus(await run('text/plain')), 'HIT');
  now += 16000;
  assert.equal(cacheStatus(await run('text/plain')), 'MISS');
  await cache.put('fourth', publicFile('1234'));
  assert.equal(cache.bytes, 4);
  await cache.put('large', publicFile('12345'));
  await cache.put('wrong-length', publicFile('12345', { 'content-length': '2' }));
  assert.equal(cache.bytes, 4);
  assert.equal(cache.match('wrong-length'), undefined);
});

test('Netlify Web Request forwards POST/PUT body bytes; HEAD carries no body', async t => {
  const seen = [];
  mockGlobal(t, 'fetch', async request => {
    seen.push([request.method, request.body ? await request.text() : null]);
    return new Response(null, { status: 204 });
  });
  for (const method of ['POST', 'PUT', 'HEAD']) {
    const result = await netlify(req('/ai/v1/chat/completions', { method, body: method === 'HEAD' ? null : '你好' }));
    assert.equal(result.status, 204);
  }
  assert.deepEqual(seen, [['POST', '你好'], ['PUT', '你好'], ['HEAD', null]]);
});

test('Vercel Node adapter forwards POST body and preserves the response', async t => {
  mockGlobal(t, 'fetch', async r => new Response(`${r.method}:${await r.text()}`, { status: 201 }));
  const res = await runVercel('/ai/v1/chat/completions', { method: 'POST', body: 'test' });
  assert.equal(res.status, 201);
  assert.equal(await res.text(), 'POST:test');
});

test('Worker routes static assets separately without breaking root URL proxies', async t => {
  const env = { ASSETS: { fetch: r => new Response('asset:' + new URL(r.url).pathname) } };
  mockGlobal(t, 'fetch', async r => new Response(r.url));
  for (const path of ['/', '/index.html', '/assets/main.css', '/health-icon.svg']) {
    assert.equal(await (await worker.fetch(req(path), env)).text(), 'asset:' + path);
  }
  for (const path of ['/raw.githubusercontent.com/a/b', '/https://raw.githubusercontent.com/a/b']) {
    assert.equal(await (await worker.fetch(req(path), env)).text(), 'https://raw.githubusercontent.com/a/b');
  }
  assert.equal((await worker.fetch(req('/ghproxy/invalid.example/a'), env)).status, 403);
});

test('All 503 => unhealthy and 0% availability, only container registries expect a non-JSON 401', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2025, 0, 1, 10) });
  let status = 503;
  const kv = memoryKV();
  mockGlobal(t, 'fetch', async () => new Response(null, { status }));
  await worker.scheduled({}, { KV: kv });
  const report = await (await worker.fetch(req('/health/json'), { KV: kv })).json();
  assert.equal(report.status, 'unhealthy');
  assert.equal(report.checks.summary.unhealthy, healthCheckTargets.length);
  assert.equal(report.stats30d.targets.GitHub.availability, '0.00');
  assert.equal(report.version, VERSION);
  status = 401;
  t.mock.timers.tick(1_800_000);
  const next = await checkAllTargets();
  assert.deepEqual(next.targets.filter(t => t.available).map(t => t.name), ['Docker Hub', 'GHCR', 'GCR', 'Quay.io']);
  assert.equal(next.targets.find(r => r.name === 'Docker Hub').available, true);
  assert.equal(next.targets.find(r => r.name === 'GitHub').available, false);
  await saveHealthCheckToKV(kv, next);
  const stats = await get30DayStats(kv);
  assert.equal(stats.targets['Docker Hub'].availability, '50.00');
  assert.equal(stats.targets.GitHub.availability, '0.00');
});

test('HTML and JSON health endpoints work without KV and never touch proxy cache', async t => {
  let calls = 0;
  mockGlobal(t, 'fetch', async () => { calls++; return Response.json({}); });
  const cache = { match: () => assert.fail(), put: () => assert.fail() };
  const json = await proxyWithCache(req('/health/json'), cache);
  assert.equal((await json.json()).stats30d, null);
  const html = await proxyWithCache(req('/health'), cache);
  assert.equal(cacheStatus(html), 'BYPASS');
  assert.match(await html.text(), /正常运行/);
  assert.equal(calls, healthCheckTargets.length, 'both views reuse the same observations');
});

test('Vercel homepage reflects published rewrites, including POST /ai/', () => {
  const { rewrites } = JSON.parse(readFileSync(new URL('../vercel/vercel.json', import.meta.url)));
  assert.equal(rewrites.length, 1);
  const pattern = new RegExp(`^${rewrites[0].source.replace(':path', '')}$`);
  const html = generateStaticHomePage('Vercel', url(''));
  for (const [, path] of html.matchAll(/data-path="([^"]+)"/g)) assert.match(path, pattern);
  for (const path of ['/health', '/health/json', '/npm/vue', '/ai/v1', '/ai2/v1']) assert.match(path, pattern);
  for (const path of ['/', '/index.html', '/assets/home.js', '/api/proxy/ai/v1']) assert.doesNotMatch(path, pattern);
  assert.match(html, /href="\/health"/);
});

test('Netlify event adapter preserves binary downloads', async t => {
  const bytes = Buffer.from([0, 255, 128, 1]);
  mockGlobal(t, 'fetch', async () => new Response(bytes));
  const result = await netlify({ httpMethod: 'GET', rawUrl: url('/catbox/file.bin') });
  assert.equal(result.isBase64Encoded, true);
  assert.deepEqual(Buffer.from(result.body, 'base64'), bytes);
});

test('Homepage count equals the number of non-health rule cards', () => {
  const count = Object.values(proxyRules).filter(rule => rule.type !== 'health').length;
  for (const platform of ['Cloudflare Pages', 'Cloudflare Workers', 'Netlify', 'Vercel']) {
    const html = generateStaticHomePage(platform, url(''));
    assert.equal(html.match(/class="rule-card"/g).length, count);
    assert.ok(html.includes(`id="count">${count}</span>`));
  }
});
