import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { VERSION } from '../shared/runtime.js';
import { proxyRules } from '../shared/config.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const count = Object.values(proxyRules).filter(rule => rule.type !== 'health').length;
for (const dir of ['pages/build', 'worker/public', 'netlify/build', 'vercel/public']) {
  const html = read(`${dir}/index.html`);
  assert.equal(html.match(/class="rule-card"/g)?.length, count, dir);
  assert.match(html, /href="\/assets\/home.css"/);
  assert.match(html, /src="\/assets\/home.js"/);
  assert.doesNotMatch(html, /<style|onclick=/);
  for (const file of ['home.css', 'home.js', 'link.js', 'health.css', 'health.js']) {
    assert.equal(read(`${dir}/assets/${file}`), read(`web/assets/${file}`), `${dir}/${file}`);
  }
}
new Script(read('web/assets/health.js'));
const { build } = await import('esbuild');
await build({ entryPoints: ['pages/build/assets/home.js'], bundle: true, write: false, platform: 'browser' });

// Import from a data URL: relative imports cannot accidentally resolve from the checkout.
const bundle = Buffer.from(read('pages/build/_worker.js')).toString('base64');
const { default: worker } = await import(`data:text/javascript;base64,${bundle}`);
const original = globalThis.fetch;
try {
  globalThis.fetch = async request => request instanceof Request ? new Response(request.url) : Response.json({});
  const run = path => worker.fetch(new Request(`https://test.invalid${path}`), {
    ASSETS: { fetch: request => new Response(read('pages/build' + new URL(request.url).pathname)) }
  });
  assert.equal(await (await run('/assets/home.js')).text(), read('web/assets/home.js'));
  assert.equal(await (await run('/npm/vue')).text(), 'https://registry.npmjs.org/vue');
  assert.equal((await run('/ai2/v1/models')).status, 404);
  const dashboard = await (await run('/health')).text();
  assert.match(dashboard, /href="\/assets\/health.css"/);
  assert.match(dashboard, /src="\/assets\/health.js"/);
  assert.match(dashboard, /id="snapshot"/);
  const report = await (await run('/health/json')).json();
  assert.equal(report.version, VERSION);
  assert.equal(report.checks.summary.healthy, report.checks.summary.total);
} finally {
  globalThis.fetch = original;
}
console.log(`NetGit ${VERSION}: 4 static builds and standalone Pages module verified`);
