import { GITHUB_USERNAME, proxyRules } from '../shared/config.js';
import { VERSION } from '../shared/runtime.js';
import { escapeHtml as esc } from './html.js';
import { marks, stack } from './illustrations.js';
import { buildProxyUrl } from './assets/link.js';

// Presentation order and short labels only. New routes appear automatically.
const labels = {
  '/ghproxy/': ['GitHub', '代码托管'], '/dockerproxy/': ['Docker Hub', '容器镜像'],
  '/npm/': ['npm', '包管理'], '/pypi/': ['PyPI', '包管理'],
  '/jsdelivr/': ['jsDelivr', 'CDN'], '/gitlab/': ['GitLab', '代码托管'],
  '/unpkg/': ['UNPKG', 'CDN'], '/maven/': ['Maven', '包管理'],
  '/ghcr/': ['GHCR', '容器镜像'], '/gcr/': ['GCR', '容器镜像'],
  '/quay/': ['Quay.io', '容器镜像'], '/imgur/': ['Imgur', '图床'],
  '/catbox/': ['Catbox', '图床'], '/ai/': ['AI · Zyyun', 'AI API'],
  '/ai2/': ['AI · Zhongygod', 'AI API'],
  '/ssh/': ['WebSSH', '其他'], '/': ['通用 URL', '代码托管']
};
const number = n => String(n).padStart(2, '0');
const arrow = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>';

function service(prefix) {
  const rule = proxyRules[prefix];
  const [name, category] = labels[prefix] ?? [rule.description || prefix, '其他'];
  const example = rule.examplePath.trim() || '/';
  const path = buildProxyUrl('https://example.org', prefix, rule, example).slice('https://example.org'.length);
  const mark = marks[prefix] ?? `<span class="mark fallback" aria-hidden="true">${esc(name.slice(0, 2).toUpperCase())}</span>`;
  return { prefix, name, category, mark, rule, path, example };
}

function row({ prefix, name, category, mark, rule, path, example }, i) {
  const data = { type: rule.type, target: rule.target, allowedDomains: rule.allowedDomains };
  return `<button class="rule-card" data-prefix="${esc(prefix)}" data-cat="${esc(category)}" data-rule="${esc(JSON.stringify(data))}"
    data-path="${esc(path)}" data-example="${esc(example)}" title="${esc(rule.description)}" aria-pressed="${i === 0}">
    <small>${number(i + 1)}</small>${mark}<strong>${esc(name)}</strong><code>${esc(prefix)}</code>${arrow}</button>`;
}

export function generateStaticHomePage(platformName, currentHomeDomain) {
  const prefixes = new Set([...Object.keys(labels), ...Object.keys(proxyRules)]);
  const entries = [...prefixes].filter(p => proxyRules[p] && proxyRules[p].type !== 'health').map(service);
  const categories = ['全部', ...new Set(entries.map(e => e.category))];
  const repo = `https://github.com/${encodeURIComponent(GITHUB_USERNAME)}/netgit`;
  const origin = esc(currentHomeDomain?.replace(/\/+$/, '') || '');
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>NetGit · 代理索引</title><meta name="description" content="搜索 GitHub、Docker Hub、npm 等资源服务，生成可复制的代理地址。">
<meta property="og:title" content="NetGit · 代理索引">${origin ? `<meta property="og:url" content="${origin}/">` : ''}
<link rel="stylesheet" href="/assets/home.css"><script type="module" src="/assets/home.js"></script></head>
<body><header><a href="/" class="brand"><svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40"/><path d="M11 29V11l18 18V11"/></svg>NetGit</a>
<nav><a href="#services">服务目录</a><a href="/health"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12h5l4-9 4 18 4-9h5"/></svg>服务统计</a><button id="guide">使用指南</button></nav>
<div class="tools"><a class="repo" href="${repo}" target="_blank" rel="noopener">${marks['/ghproxy/']}GitHub ↗</a><button id="theme-toggle" aria-label="切换深浅主题" title="切换主题">◐</button></div></header>
<main><section class="folio"><div><div class="eyebrow">NETGIT &nbsp; / &nbsp; RESOURCE INDEX &nbsp; 01—${number(entries.length)}</div><h1>代理索引<span>.</span></h1></div>${stack}</section>
<div class="work"><section id="services" aria-label="服务目录">
  <div class="bar"><label><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input id="search" type="search" placeholder="搜索名称或路径" aria-label="搜索名称或路径"></label><span>按 <kbd>/</kbd> 快速定位</span></div>
  <div class="filters">${categories.map((cat, i) => `<button data-cat="${esc(cat)}" aria-pressed="${i === 0}">${esc(cat)}</button>`).join('')}</div>
  <div class="legend"><span>编号</span><span>服务名称</span><span>路径前缀</span></div>
  <div id="list">${entries.map(row).join('\n')}</div>
  <p id="empty" hidden>没有匹配的服务。<button id="reset">清空筛选</button></p>
</section>
<section class="detail" aria-label="地址生成器"><div class="eyebrow">LINK BUILDER &nbsp; / &nbsp; 地址生成</div>
  <h2 id="selected"></h2><p id="desc"></p>
  <label class="mobile">选择服务<select id="svc">${entries.map(e => `<option value="${esc(e.prefix)}">${esc(e.name)} · ${esc(e.prefix)}</option>`).join('')}</select></label>
  <form id="form" autocomplete="off"><label class="target"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 15l6-6M7 11l-2 2a4.3 4.3 0 0 0 6 6l2-2m-2-10 2-2a4.3 4.3 0 0 1 6 6l-2 2"/></svg><input id="target" aria-label="源地址或路径" spellcheck="false"></label>
    <button class="primary" type="submit">生成地址 ${arrow}</button>
    <div class="hint"><button type="button" id="example">填入示例</button><span id="hint"></span></div>
    <p id="err" role="alert"></p><div id="result" hidden><code id="url" aria-live="polite"></code><button type="button" id="copy">复制</button></div>
  </form>
  <div class="how">选择服务，编辑源地址，再生成并复制链接。</div>
</section></div>
<noscript>启用 JavaScript 后可搜索服务并生成地址。${entries.map(e => `<p>${esc(e.name)}: <code>${origin}${esc(e.path)}</code></p>`).join('')}</noscript>
</main>
<dialog><button id="close" aria-label="关闭">×</button><h2>使用指南</h2>
<p>按 / 搜索服务，选择后会填入示例。在输入框中换成自己的资源，点击「生成地址」后复制。</p>
<p>GitHub、GitLab 和通用 URL 仅接受允许的域名。npm、PyPI 等可以直接输入路径。WebSSH 仅映射网页，不提供原生 SSH。</p>
<p>链接在本地生成。使用链接时请求会转发给第三方，请不要在地址里填写密码或令牌。</p></dialog>
<footer><span>NetGit v${VERSION} · ${esc(platformName)}</span><span>代理规则 <span id="count">${entries.length}</span></span><a href="/health">服务统计 ↗</a></footer>
</body></html>`;
}
