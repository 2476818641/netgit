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
  for (const file of ['home.css', 'home.js', 'health.css']) {
    assert.equal(read(`${dir}/assets/${file}`), read(`web/assets/${file}`), `${dir}/${file}`);
  }
}
new Script(read('web/assets/home.js'));

// Import from a data URL: relative imports cannot accidentally resolve from the checkout.
const bundle = Buffer.from(read('pages/build/_worker.js')).toString('base64');
const { default: worker } = await import(`data:text/javascript;base64,${bundle}`);
const original = globalThis.fetch;
try {
  globalThis.fetch = async request => new Response(request instanceof Request ? request.url : null);
  const run = path => worker.fetch(new Request(`https://test.invalid${path}`), {
    ASSETS: { fetch: request => new Response(read('pages/build' + new URL(request.url).pathname)) }
  });
  assert.equal(await (await run('/assets/home.js')).text(), read('web/assets/home.js'));
  assert.equal(await (await run('/npm/vue')).text(), 'https://registry.npmjs.org/vue');
  assert.match(await (await run('/health')).text(), /href="\/assets\/health.css"/);
  const report = await (await run('/health/json')).json();
  assert.equal(report.version, VERSION);
  assert.equal(report.checks.summary.healthy, report.checks.summary.total);
} finally {
  globalThis.fetch = original;
}
console.log(`NetGit ${VERSION}: 4 static builds and standalone Pages module verified`);
