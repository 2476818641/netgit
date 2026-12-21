import { escapeHtml as esc } from './html.js';

const statuses = {
  healthy: ['✅', '正常运行'], degraded: ['⚠️', '部分服务异常'], unhealthy: ['❌', '服务异常']
};
function row(target, stats) {
  const [icon, label] = statuses[target.status];
  const latency = target.latency;
  const speed = latency < 200 ? 'healthy' : latency < 500 ? 'degraded' : 'unhealthy';
  const history = stats ? `平均: <strong>${esc(stats.avgLatency)}ms</strong><br>可用率: <strong>${esc(stats.availability)}%</strong>` : '-';
  return `<tr><td><span title="${label}">${icon}</span> ${esc(target.name)}</td>
    <td><span class="badge ${esc(target.type)}">${esc(target.type)}</span></td>
    <td class="${speed}">${latency === 'timeout' ? '超时' : `${esc(latency)}ms`}</td>
    <td>${history}</td><td>${esc(target.statusCode || '-')}</td><td><code>${esc(target.url)}</code></td></tr>`;
}

export function renderHealth(data) {
  const { checks, stats30d } = data;
  const [icon, label] = statuses[data.status];
  const stats = stats30d?.summary;
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>健康检查 - NetGit 代理服务</title><link rel="stylesheet" href="/assets/health.css"></head>
<body><main>
  <h1>NetGit 健康检查</h1>
  <p class="${data.status}">${icon} ${label}</p>
  <p>版本 ${esc(data.version)} · 检查时间 ${esc(data.timestamp)} · 进程运行时间 ${typeof data.uptime === 'number' ? Math.floor(data.uptime) + ' 秒' : 'N/A'}</p>
  <section>${[['total', '检测目标'], ['healthy', '正常'], ['degraded', '降级'], ['unhealthy', '异常']].map(([key, name]) =>
    `<div>${name}<strong class="${key}">${esc(checks.summary[key])}</strong></div>`).join('')}</section>
  ${stats ? `<p class="history">📊 30 天统计数据：基于 ${esc(stats.totalChecks)} 次检查（${esc(stats.daysWithData)} 天有数据）</p>` : ''}
  <div class="table"><table><thead><tr><th>服务</th><th>类型</th><th>延迟</th><th>30 天统计</th><th>状态码</th><th>目标地址</th></tr></thead>
  <tbody>${checks.targets.map(target => row(target, stats30d?.targets[target.name])).join('\n')}</tbody></table></div>
  <footer><a href="/health/json">JSON 数据</a> · <a href="/">返回首页</a></footer>
</main></body></html>`;
}
