import { GITHUB_USERNAME, proxyRules } from '../shared/config.js';
import { escapeHtml } from './html.js';

const modes = { path: '路径映射', url: 'URL 参数', host: 'Host 模式', default: '未知' };
const repo = `https://github.com/${encodeURIComponent(GITHUB_USERNAME)}/netgit`;
const title = 'NetGit - 开源多平台代理服务';
const description = 'NetGit: 开源多平台代理服务，支持 Cloudflare、Netlify 和 Vercel，为 GitHub、Docker Hub、NPM、PyPI 等资源提供代理。';
const favicon = encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🚀</text></svg>");

function renderRule(prefix, rule, domain) {
  const mode = Object.hasOwn(modes, rule.type) ? rule.type : 'default';
  const example = (rule.examplePath || '').trim();
  const path = prefix + (mode === 'url' ? example.replace(/^https?:\/\//i, '') : example);
  const id = escapeHtml(`example-${prefix.replaceAll('/', '-')}`);
  return `
    <div class="rule-card">
      <div class="rule-header">
        <h3>${escapeHtml(rule.description)}</h3>
        <span class="badge badge-${mode}">${modes[mode]}</span>
      </div>
      <ul>
        <li><strong>代理路径:</strong> <code>${escapeHtml(prefix)}</code></li>
${rule.target ? `        <li><strong>目标源站:</strong> <code>${escapeHtml(rule.target)}</code></li>` : ''}
        <li>
          <strong>使用示例:</strong>
          <div class="example-container">
            <pre><code id="${id}" data-path="${escapeHtml(path)}">${escapeHtml(domain + path)}</code></pre>
            <button class="copy-btn" type="button" data-copy="${id}" title="复制示例" aria-label="复制 ${escapeHtml(prefix)} 示例">📋</button>
          </div>
        </li>
      </ul>
    </div>`;
}

export function generateStaticHomePage(platformName, currentHomeDomain) {
  const rules = Object.entries(proxyRules).filter(([, rule]) => rule.type !== 'health');
  const domain = (currentHomeDomain || '').replace(/\/+$/, '');
  const origin = escapeHtml(domain);
  const host = escapeHtml(domain.replace(/^https?:\/\//i, '') || '本站');
  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <meta name="keywords" content="NetGit, 代理服务, 开源, Cloudflare Pages, Netlify, Vercel, GitHub代理, Docker代理, Catbox代理, Koyeb代理, 反向代理, CDN, 部署, Host模式">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${origin}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:url" content="${origin}">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  <link rel="icon" href="data:image/svg+xml,${favicon}">
  <link rel="stylesheet" href="/assets/home.css">
  <script src="/assets/home.js" defer></script>
</head>
<body>
  <button id="theme-toggle" type="button" title="切换深色/浅色模式" aria-label="切换深色/浅色模式"></button>
  <main class="container">
    <h1>欢迎访问 NetGit 代理服务</h1>
    <p>
      这是一个由 <strong>${escapeHtml(platformName || 'Cloudflare Pages/Netlify')}</strong> 托管的 NetGit 服务入口 (<span id="service-host">${host}</span>)。
      本服务旨在提供灵活、快速的代理能力，帮助您轻松访问 GitHub、Docker Hub、NPM、PyPI 等资源。
    </p>
    <div class="stats">
      <div class="stat-item">
        <div class="stat-number">${rules.length}</div>
        <div class="stat-label">代理规则</div>
      </div>
      <div class="stat-item">
        <div class="stat-number"><a href="/health">查看状态</a></div>
        <div class="stat-label">健康检查</div>
      </div>
    </div>
    <h2>🚀 NetGit 代理规则列表</h2>
    <p>以下是该服务当前支持的代理规则，点击 📋 按钮可快速复制使用示例。</p>
${rules.map(([prefix, rule]) => renderRule(prefix, rule, domain)).join('\n')}
    <div class="note">
      <strong>重要提示：</strong>
      <ul>
        <li><strong>URL 参数模式:</strong> 代理路径后必须跟上完整的、在白名单内的 URL。</li>
        <li><strong>路径映射模式:</strong> 代理路径后直接跟上目标站点的文件路径。</li>
        <li><strong>Host 模式:</strong> 剥离代理路径，将剩余路径转发到目标域名。</li>
      </ul>
      <p><strong>注意：</strong> 此页面仅为服务入口和规则说明。完整项目和部署细节请访问
        <a href="${repo}" target="_blank" rel="noopener noreferrer">${repo}</a>。
      </p>
    </div>
    <footer class="footer">
      <p><a href="${repo}" target="_blank" rel="noopener noreferrer">查看 NetGit 源码 on GitHub</a></p>
    </footer>
  </main>
</body>
</html>
`;
}
