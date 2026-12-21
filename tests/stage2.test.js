import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../worker/src/proxy-worker.js';
import netlify from '../netlify/functions/proxy.js';
import { runVercel } from './vercel-adapter.js';
import { serveRequest } from '../shared/proxy-handler.js';
import { runtimeSettings, VERSION } from '../shared/runtime.js';
import { proxyRules } from '../shared/config.js';
import { generateStaticHomePage } from '../web/home.js';
import CacheManager from '../shared/cache-manager.js';

const req = (path, init) => new Request('https://test.invalid' + path, init);
const platforms = [
  (path, init) => worker.fetch(req(path, init), {}),
  (path, init) => netlify(req(path, init)),
  runVercel
];
const config = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));

test('runtime, build packages and lockfile agree on the version', () => {
  for (const root of ['', 'worker/', 'pages/', 'netlify/', 'vercel/']) {
    assert.equal(config(`${root}package.json`).version, VERSION);
  }
  assert.equal(config('package-lock.json').packages[''].version, VERSION);
});

test('each published proxy example reaches the same target through all three adapters', async t => {
  t.mock.method(globalThis, 'fetch', async r => new Response(r.url));
  const html = generateStaticHomePage('Vercel', 'https://test.invalid');
  const examples = [...html.matchAll(/data-path="([^"]+)"/g)].map(m => m[1]);
  const rules = Object.entries(proxyRules).filter(([, rule]) => rule.type !== 'health');
  assert.equal(examples.length, rules.length);
  for (const [prefix, rule] of rules) {
    const example = rule.examplePath.trim();
    const path = prefix + (rule.type === 'url' ? example.replace(/^https:\/\//, '') : example);
    assert.ok(examples.includes(path), `Missing ${path}`);
    const base = rule.type === 'host' ? `https://${rule.target}` : rule.target;
    const expected = rule.type === 'url' ? example : `${base}/${example}`;
    for (const run of platforms) {
      const res = await run(path);
      assert.equal(res.status, 200, prefix);
      assert.equal(await res.text(), expected, prefix);
    }
  }
});

test('preserves encoded paths, duplicate query keys, and upstream status without forwarding platform headers', async t => {
  t.mock.method(globalThis, 'fetch', async r => new Response(JSON.stringify({ url: r.url, headers: Object.fromEntries(r.headers) }), { status: 429 }));
  for (const run of platforms) {
    const res = await run('/maven/a%2Fb?tag=1&tag=2', { headers: { 'cf-ray': 'cf', 'x-nf-request-id': 'nf', 'x-vercel-id': 'v', 'x-forwarded-host': 'ignored', 'accept-language': 'zh' } });
    assert.equal(res.status, 429);
    const data = await res.json();
    assert.equal(data.url, 'https://repo1.maven.org/maven2/a%2Fb?tag=1&tag=2');
    assert.equal(data.headers['accept-language'], 'zh');
    for (const key of ['cf-ray', 'x-nf-request-id', 'x-vercel-id', 'x-forwarded-host']) assert.ok(!(key in data.headers));
  }
});

test('AI routes keep POST bodies and streamed replies on the selected upstream without caching or fallback', async t => {
  const body = JSON.stringify({ stream: true, messages: [] });
  const calls = [];
  t.mock.method(globalThis, 'fetch', async r => {
    calls.push([r.url, r.method, r.redirect, await r.text()]);
    return new Response('data: [DONE]\n\n', { headers: { 'Content-Type': 'text/event-stream' } });
  });
  for (const run of platforms) {
    for (const [prefix, upstream] of [['ai', 'ai.zyyun.xyz'], ['ai2', 'ai.zhongygod.com']]) {
      const response = await run(`/${prefix}/v1/chat/completions?stream=true`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body
      });
      assert.deepEqual(calls.splice(0), [[`https://${upstream}/v1/chat/completions?stream=true`, 'POST', 'manual', body]]);
      assert.equal(response.headers.get('x-cache-status'), 'BYPASS');
      assert.match(response.headers.get('cache-control'), /no-store/);
      assert.match(response.headers.get('content-type'), /text\/event-stream/);
      assert.equal(await response.text(), 'data: [DONE]\n\n');
    }
  }
});

test('Zhongygod HTML denials stay 403, never reach API clients as HTML, and never trigger fallback', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('blocked-page', {
    status: 403, headers: { 'content-type': 'text/html; charset=UTF-8', 'set-cookie': 'unexpected=value' }
  }));
  const headers = { accept: 'text/html' };
  for (const run of platforms) {
    const res = await run('/ai2/v1/models', { headers });
    assert.equal(res.status, 403);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('set-cookie'), null);
    const { error } = await res.json();
    assert.equal(error.code, 'upstream_access_restricted');
    assert.equal(error.requestId, res.headers.get('x-request-id'));
    const page = await run('/ai2/', { headers });
    assert.equal(page.status, 403);
    assert.match(await page.text(), /上游站点限制了访问/);
  }
  assert.equal(fetch.mock.callCount(), platforms.length * 2);
});

test('Zhongygod API errors in JSON pass through unchanged', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ reason: 'model_unavailable' }, { status: 403 }));
  const response = await worker.fetch(req('/ai2/v1/models'), {});
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { reason: 'model_unavailable' });
});

test('AI redirects are neither followed nor passed through to clients', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.redirect('https://elsewhere.invalid/', 307));
  const reply = await worker.fetch(req('/ai2/v1/models'), { NETGIT_LOG_LEVEL: 'off' });
  assert.equal(reply.status, 502);
  assert.equal(reply.headers.has('location'), false);
  assert.equal(fetch.mock.callCount(), 1);
});

test('health HTML, JSON and HEAD are shared; POST does not run probes', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null));
  for (const run of platforms) {
    assert.equal((await (await run('/health/json/')).json()).version, VERSION);
    assert.match(await (await run('/health/')).text(), /\/assets\/health\.css/);
    assert.equal((await run('/health/json', { method: 'HEAD' })).body, null);
    const before = fetch.mock.callCount();
    const rejected = await run('/health', { method: 'POST' });
    assert.equal(rejected.status, 405);
    assert.equal(rejected.headers.get('allow'), 'GET, HEAD');
    assert.equal(fetch.mock.callCount(), before);
  }
});

test('invalid routes produce safe JSON or HTML without going upstream', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail());
  for (const run of platforms) {
    for (const [path, status] of [['/ghproxy/', 400], ['/ghproxy/invalid.example', 403], ['/health/extra', 404]]) {
      const res = await run(path);
      assert.equal(res.status, status);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      const { error } = await res.json();
      assert.equal(error.status, status);
      assert.equal(error.requestId, res.headers.get('x-request-id'));
    }
    const page = await run('/ghproxy/invalid.example', { headers: { accept: 'text/html' } });
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.doesNotMatch(await page.text(), /invalid\.example/);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('log fields exclude credentials, query, body, path and upstream exception details', async t => {
  const records = [];
  for (const method of ['log', 'error']) t.mock.method(console, method, line => records.push(line));
  t.mock.method(globalThis, 'fetch', async () => { throw Error('private-stack'); });
  const res = await worker.fetch(req('/ai/private-path?private-query', {
    method: 'POST', headers: { authorization: 'private-auth' }, body: 'private-body'
  }), { NETGIT_LOG_LEVEL: 'info' });
  assert.equal(res.status, 502);
  const id = res.headers.get('x-request-id');
  assert.equal(JSON.parse(records[0]).requestId, id);
  assert.equal(JSON.parse(records[0]).route, '/ai/');
  assert.doesNotMatch(records.join('') + await res.text(), /private-/);
  await worker.fetch(req('/health/json'), { NETGIT_LOG_LEVEL: 'off' });
  assert.equal(records.length, 1);
});

test('timeout abort maps to 504 and successful streaming response clears its timer', async t => {
  let callback, signal, cleared = 0;
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { callback = fn; assert.equal(ms, 1500); return 1; });
  t.mock.method(globalThis, 'clearTimeout', () => { cleared++; });
  t.mock.method(globalThis, 'fetch', async r => {
    signal = r.signal;
    if (r.url.endsWith('/timeout')) { callback(); signal.throwIfAborted(); }
    return new Response('data: ok\n\n');
  });
  const env = { NETGIT_LOG_LEVEL: 'off', NETGIT_UPSTREAM_TIMEOUT_MS: '1500' };
  assert.equal((await worker.fetch(req('/ai/timeout'), env)).status, 504);
  assert.ok(signal.aborted);
  const success = await worker.fetch(req('/ai/stream'), env);
  assert.equal(cleared, 2);
  assert.equal(signal.aborted, false);
  assert.equal(await success.text(), 'data: ok\n\n');
});

test('cache TTL cap, disable switch and unique request IDs on cache hits', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('ok', { headers: { 'cache-control': 'public, max-age=600', 'content-length': '2' } }));
  const cache = new CacheManager();
  const run = seconds => serveRequest(req('/npm/ttl'), { cache, env: { NETGIT_CACHE_SECONDS: seconds } });
  const first = await run('60');
  const second = await run('60');
  assert.equal(first.headers.get('cache-control'), 'public, max-age=60');
  assert.equal(second.headers.get('x-cache-status'), 'HIT');
  assert.notEqual(first.headers.get('x-request-id'), second.headers.get('x-request-id'));
  assert.equal((await run('0')).headers.get('x-cache-status'), 'BYPASS');
  assert.equal((await run('10')).headers.get('x-cache-status'), 'MISS');
  assert.deepEqual(runtimeSettings({ NETGIT_CACHE_SECONDS: '-3', NETGIT_UPSTREAM_TIMEOUT_MS: 'x', NETGIT_HEALTH_TIMEOUT_MS: '100000', NETGIT_LOG_LEVEL: 'bad' }), runtimeSettings());
});

test('Vercel streams arbitrary bytes and preserves independent Set-Cookie headers', async t => {
  const bytes = new Uint8Array([0, 128, 255]);
  t.mock.method(globalThis, 'fetch', async () => new Response(bytes, { headers: [['set-cookie', 'a=1'], ['set-cookie', 'b=2']] }));
  const res = await runVercel('/catbox/test.bin');
  assert.deepEqual(res.headers.getSetCookie(), ['a=1', 'b=2']);
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), bytes);
});
