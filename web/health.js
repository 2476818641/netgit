import { escapeHtml as esc } from './html.js';

const paths = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  nodes: 'M3 4h18v6H3z M3 14h18v6H3z M6 7h1m-1 10h1',
  clock: 'M12 3a9 9 0 1 0 .01 0 M12 7v5l4 2',
  chart: 'M4 20V9m8 11V4m8 16v-7',
  code: 'M7 6l-6 6 6 6m10-12 6 6-6 6M14 4l-4 16',
  home: 'M3 11 12 3l9 8v10h-6v-7H9v7H3z',
  refresh: 'M20 5v5h-5M4 19v-5h5M4 10a8 8 0 0 1 16 0M20 14a8 8 0 0 1-16 0'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const states = { healthy: '正常', degraded: '降级', unhealthy: '异常' };
const headings = { healthy: '正常运行', degraded: '部分服务降级', unhealthy: '服务异常' };
const hasResponse = t => Number.isFinite(t.latency) && !t.error;
const time = t => hasResponse(t) ? `${t.latency} ms` : t.error === 'timeout' ? '超时' : '连接失败';
const percent = value => value == null ? '—' : `${esc(value)}%`;
const displayName = t => t.name === 'GitHub' ? 'GitHub API' : t.name === 'AI API 聚合' ? 'AI · Zyyun' : esc(t.name);
const dateTime = value => `<time datetime="${esc(value)}">${esc(value.slice(0, 19).replace('T', ' '))} UTC</time>`;

function metric(type, label, value, unit, note) {
  return `<article class="metric"><h3>${icon(type)}${label}</h3>
    <b>${esc(value)}</b> ${esc(unit)}<small>${esc(note)}</small></article>`;
}

function latencyChart(targets) {
  const max = Math.max(1, ...targets.filter(hasResponse).map(t => t.latency));
  const sorted = [...targets].sort((a, b) => (hasResponse(b) ? b.latency : Infinity) - (hasResponse(a) ? a.latency : Infinity));
  const bar = t => `<div class="latency ${t.status}"><span>${displayName(t)}</span>
    <meter min="0" max="${max}" value="${hasResponse(t) ? t.latency : 0}" aria-label="${displayName(t)} 延迟">${time(t)}</meter>
    <code>${time(t)}</code></div>`;
  return sorted.slice(0, 8).map(bar).join('') + (sorted.length > 8
    ? `<details id="all-latencies"><summary>其余 ${sorted.length - 8} 个节点</summary>${sorted.slice(8).map(bar).join('')}</details>` : '');
}

function trend(stats) {
  if (!stats?.summary.totalChecks) {
    const reason = stats ? '尚未采集到历史记录' : '历史存储未绑定或当前不可用';
    return `<div class="empty">${icon('chart')}<strong>${reason}</strong>
      <p>由绑定同一 KV 的 Worker 定时采集。<br>看板刷新不增加历史采样。</p></div>`;
  }
  const days = stats.daily;
  const max = Math.max(1, ...days.map(d => d.avgLatency ?? 0));
  // Keep the true date spacing. Never connect points across a missing day.
  let previous = null;
  const dots = days.map((d, i) => {
    if (d.avgLatency == null) { previous = null; return ''; }
    const x = 10 + i * 20, y = 151 - 137 * d.avgLatency / max;
    const line = previous ? `<line x1="${previous.x}" y1="${previous.y}" x2="${x}" y2="${y}"/>` : '';
    previous = { x, y };
    return `${line}<circle cx="${x}" cy="${y}" r="5"><title>${esc(d.date)} · ${esc(d.avgLatency)} ms · 可用率 ${percent(d.availability)}</title></circle>`;
  }).join('');
  const graph = dots ? `<div class="plot"><div class="scale"><span>${max} ms</span><span>0 ms</span></div>
    <svg class="chart" viewBox="0 0 600 162" role="img" aria-label="近 30 天每日平均延迟，纵轴上限 ${max} 毫秒">
    <path d="M0 14h600M0 60h600M0 106h600M0 151h600"/>${dots}</svg></div>` : '<p>暂无有效延迟样本</p>';
  return `<div class="trend"><p>${esc(stats.summary.daysWithData)} 天有记录 · ${esc(stats.summary.totalChecks)} 次定时检查</p>
    ${graph}<div class="ticks">${[0, 7, 14, 21, 29].map(i => `<span>${esc(days[i].date.slice(5))}</span>`).join('')}</div>
    <details><summary>每日明细 · UTC</summary><table><thead><tr><th>日期</th><th>采样</th><th>延迟</th><th>可用率</th></tr></thead>
    <tbody>${days.filter(d => d.checks).reverse().map(d => `<tr><td>${esc(d.date.slice(5))}</td><td>${esc(d.checks)}</td><td>${d.avgLatency == null ? '—' : `${esc(d.avgLatency)} ms`}</td><td>${percent(d.availability)}</td></tr>`).join('')}</tbody></table></details></div>`;
}

function row(t, history) {
  const hasSamples = history?.latencySamples > 0;
  const checked = t.checkedAt ? `<small>探测于 ${dateTime(t.checkedAt)}</small>` : '';
  const next = t.name === 'GitHub' && t.nextCheckAt ? `<small>最早复查 ${dateTime(t.nextCheckAt)}</small>` : '';
  return `<tr data-state="${t.status}" data-type="${esc(t.type)}"><th scope="row">${displayName(t)}<small>${esc(t.url)}</small>${checked}${next}</th>
    <td>${esc(t.type.toUpperCase())}</td><td><span class="badge ${t.status}">${t.accessRestricted ? '访问受限' : t.rateLimited ? '降级 · 限流' : states[t.status]}</span></td>
    <td>${time(t)}</td><td>${esc(t.statusCode ?? '—')}${t.available && t.statusCode === 401 ? ' (预期)' : ''}</td>
    <td>${hasSamples ? `${esc(history.avgLatency)} ms` : '—'}</td><td>${percent(history?.availability)}</td></tr>`;
}

export function renderHealth({ status, checks, stats30d, version, timestamp }) {
  const { summary: s, targets } = checks;
  const responses = targets.filter(hasResponse);
  const mean = responses.length ? Math.round(responses.reduce((sum, t) => sum + t.latency, 0) / responses.length) : null;
  const stats = stats30d?.summary;
  const types = { api: 'API', web: '网站', registry: '仓库', cdn: 'CDN', file: '文件' };
  const groups = Object.entries(types).map(([key, label]) => {
    const group = targets.filter(t => t.type === key);
    return `<option value="${key}">${label} · ${group.filter(t => t.available).length}/${group.length} 正常</option>`;
  }).join('');
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>服务统计 · NetGit</title><link rel="stylesheet" href="/assets/health.css"><script defer src="/assets/health.js"></script></head>
<body id="top"><aside><a class="brand" href="/" aria-label="NetGit 首页"><svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="11"/><path d="M11 29V11l18 18V11"/></svg>NetGit</a>
  <small>WORKSPACE</small><a href="#top">${icon('grid')}运行总览</a><a href="#history">${icon('chart')}历史趋势</a><a href="#nodes">${icon('nodes')}节点明细</a>
  <small>RESOURCES</small><a href="/health/json">${icon('code')}JSON 数据</a><a href="/">${icon('home')}代理首页</a>
  <footer>NetGit <code>v${esc(version)}</code></footer></aside>
<main><header><span>NetGit &nbsp; / &nbsp; 服务统计</span><a href="/">返回首页 ↗</a></header>
  <div class="bar toolbar"><h1>服务概览</h1><div class="actions">
    <label hidden><input type="checkbox" id="auto"> 每 60 秒刷新</label>
    <a href="/health" id="refresh">${icon('refresh')}立即刷新</a></div></div>
  <div id="message" role="status"></div>
  <div id="snapshot" data-timestamp="${esc(timestamp)}">
    <div class="stamp"><span class="badge ${status}">${headings[status]}</span> 看板更新 ${dateTime(timestamp)}</div>
    <section class="metrics" aria-label="关键指标">
      ${metric('pulse', '健康节点', s.healthy, `/ ${s.total}`, `降级 ${s.degraded} · 异常 ${s.unhealthy}`)}
      ${metric('clock', '平均响应', mean ?? '—', mean == null ? '' : 'ms', `收到 ${responses.length} 个 HTTP 响应`)}
      ${metric('chart', '30 天可用率', stats?.availability ?? '—', stats?.availability == null ? '' : '%', '按有效探测次数加权')}
      ${metric('nodes', '30 天采样', stats?.totalChecks ?? '—', stats ? '次' : '', stats ? `${stats.daysWithData} 天有记录` : '暂无历史数据')}
    </section>
    <section class="panels"><article><div class="bar"><h2>节点延迟</h2><span>无响应优先 · 延迟降序</span></div>${latencyChart(targets)}</article>
      <article id="history"><div class="bar"><h2>响应趋势</h2><span>30 天 · 日均 ms</span></div>${trend(stats30d)}</article></section>
    <article id="nodes"><div class="bar"><h2>节点明细</h2><div class="filters">
      <select hidden aria-label="筛选站点类型" id="kind"><option value="">全部类型</option>${groups}</select>
      <select hidden aria-label="筛选节点状态" id="filter"><option value="">所有状态</option>
      ${Object.entries(states).map(([key, name]) => `<option value="${key}">${name} (${s[key]})</option>`).join('')}</select></div></div>
      <p>普通节点结果复用 60 秒。GitHub API 每 15 分钟最多检查一次，遇到 403 或 429 至少等 30 分钟，主站和 Raw 单独统计。</p>
      <div class="table"><table><thead><tr><th>探测目标</th><th>类型</th><th>状态</th><th>最近延迟</th><th>HTTP</th><th>30 天均值</th><th>30 天可用率</th></tr></thead>
      <tbody>${targets.map(t => row(t, stats30d?.targets[t.name])).join('\n')}</tbody></table></div>
      <p hidden id="no-match">没有符合筛选条件的节点。</p>
    </article>
  </div><p>延迟测量服务端收到响应头所需的时间，不代表下载速度。四个容器仓库 /v2/ 的 401 和 Zhongygod /v1/models 的 401 JSON 均为预期认证响应，只表示接口可达。</p>
</main></body></html>`;
}
