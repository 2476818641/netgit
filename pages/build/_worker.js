// ../shared/config.js
var proxyRules = {
  "/health": {
    type: "health",
    format: "human",
    description: "健康检查端点（人类可读）",
    examplePath: ""
  },
  "/health/json": {
    type: "health",
    format: "json",
    description: "健康检查端点（JSON格式）",
    examplePath: ""
  },
  "/ai/": {
    type: "path",
    target: "https://ai.zyyun.xyz",
    description: "AI API 聚合代理",
    examplePath: "v1/chat/completions"
  },
  "/ghproxy/": {
    type: "url",
    description: "GitHub 资源代理",
    examplePath: "https://github.com/louislam/uptime-kuma/archive/refs/tags/2.0.2.zip",
    allowedDomains: [
      "github.com",
      "raw.githubusercontent.com",
      "user-images.githubusercontent.com",
      "avatars.githubusercontent.com",
      "objects.githubusercontent.com",
      "gist.github.com",
      "github.githubassets.com",
      "camo.githubusercontent.com",
      "gist.githubusercontent.com"
    ]
  },
  "/gitlab/": {
    type: "url",
    description: "GitLab 资源代理",
    examplePath: "https://gitlab.com/username/project/-/archive/main/project-main.zip",
    allowedDomains: ["gitlab.com", "gitlab.io"]
  },
  "/dockerproxy/": {
    type: "path",
    target: "https://registry-1.docker.io",
    description: "Docker Hub 镜像代理",
    examplePath: "v2/"
  },
  "/gcr/": {
    type: "path",
    target: "https://gcr.io",
    description: "Google Container Registry 代理",
    examplePath: "v2/"
  },
  "/quay/": {
    type: "path",
    target: "https://quay.io",
    description: "Quay.io 容器镜像代理",
    examplePath: "v2/"
  },
  "/ghcr/": {
    type: "path",
    target: "https://ghcr.io",
    description: "GitHub Container Registry 代理",
    examplePath: "v2/"
  },
  "/npm/": {
    type: "path",
    target: "https://registry.npmjs.org",
    description: "NPM 包注册表代理",
    examplePath: "vue"
  },
  "/pypi/": {
    type: "path",
    target: "https://pypi.org",
    description: "PyPI Python 包代理",
    examplePath: "simple/pip/"
  },
  "/maven/": {
    type: "path",
    target: "https://repo1.maven.org/maven2",
    description: "Maven Central 仓库代理",
    examplePath: "org/springframework/spring-core/"
  },
  "/jsdelivr/": {
    type: "path",
    target: "https://cdn.jsdelivr.net",
    description: "jsDelivr CDN 代理",
    examplePath: "npm/vue@3/dist/vue.global.js"
  },
  "/unpkg/": {
    type: "path",
    target: "https://unpkg.com",
    description: "Unpkg CDN 代理",
    examplePath: "vue@3/dist/vue.global.js"
  },
  "/imgur/": {
    type: "path",
    target: "https://i.imgur.com",
    description: "Imgur 图片代理",
    examplePath: "abc123.jpg"
  },
  "/catbox/": {
    type: "path",
    target: "https://files.catbox.moe",
    description: "Catbox.moe 文件代理",
    examplePath: "yqh1it.png"
  },
  "/ssh/": {
    type: "host",
    target: "subsequent-ardelle-bbttca23-472bd3ef.koyeb.app",
    description: "Koyeb WebSSH 透明代理 (Host 模式)",
    examplePath: " "
  },
  "/": {
    type: "url",
    description: "通用 URL 代理（根路径）",
    examplePath: "https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/refs/heads/master/Clash/config/ACL4SSR_Online.ini",
    allowedDomains: [
      // GitHub 相关
      "github.com",
      "raw.githubusercontent.com",
      "user-images.githubusercontent.com",
      "avatars.githubusercontent.com",
      "objects.githubusercontent.com",
      "gist.github.com",
      "github.githubassets.com",
      "camo.githubusercontent.com",
      "gist.githubusercontent.com",
      // GitLab
      "gitlab.com",
      "gitlab.io",
      // Bitbucket
      "bitbucket.org",
      // 其他代码托管
      "gitee.com",
      "coding.net",
      // CDN 资源
      "cdn.jsdelivr.net",
      "unpkg.com",
      "cdnjs.cloudflare.com",
      // 图片托管
      "i.imgur.com",
      "imgur.com",
      "files.catbox.moe",
      "i.postimg.cc",
      // 文档和资源
      "raw.githubusercontent.com"
    ]
  }
};

// ../shared/health-checker.js
var healthCheckTargets = [
  { name: "GitHub", url: "https://api.github.com", type: "api" },
  { name: "GitHub Raw", url: "https://raw.githubusercontent.com", type: "cdn" },
  { name: "GitLab", url: "https://gitlab.com", type: "api" },
  { name: "Docker Hub", url: "https://registry-1.docker.io/v2/", type: "registry", expectedStatuses: [401] },
  { name: "NPM Registry", url: "https://registry.npmjs.org", type: "registry" },
  { name: "PyPI", url: "https://pypi.org", type: "registry" },
  { name: "jsDelivr CDN", url: "https://cdn.jsdelivr.net", type: "cdn" },
  { name: "Unpkg CDN", url: "https://unpkg.com", type: "cdn" },
  { name: "AI API 聚合", url: "https://ai.zyyun.xyz", type: "api" }
];
async function checkTargetLatency(target) {
  const startTime = Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5e3);
  try {
    const response = await fetch(target.url, {
      method: "HEAD",
      headers: { "User-Agent": "NetGit-Health/1.3" },
      signal: controller.signal
    });
    const latency = Date.now() - startTime;
    const available = response.ok || target.expectedStatuses?.includes(response.status) === true;
    return {
      name: target.name,
      type: target.type,
      url: target.url,
      status: available ? "healthy" : response.status >= 500 ? "unhealthy" : "degraded",
      latency,
      statusCode: response.status,
      available
    };
  } catch (error) {
    const latency = Date.now() - startTime;
    return {
      name: target.name,
      type: target.type,
      url: target.url,
      status: "unhealthy",
      latency: controller.signal.aborted ? "timeout" : latency,
      error: error.message,
      available: false
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
async function checkAllTargets() {
  const results = await Promise.all(
    healthCheckTargets.map((target) => checkTargetLatency(target))
  );
  const summary = {
    total: results.length,
    healthy: results.filter((r) => r.status === "healthy").length,
    degraded: results.filter((r) => r.status === "degraded").length,
    unhealthy: results.filter((r) => r.status === "unhealthy").length
  };
  return { targets: results, summary };
}
async function saveHealthCheckToKV(KV, checkResults) {
  if (!KV) return null;
  const timestamp = Date.now();
  const dateKey = new Date(timestamp).toISOString().split("T")[0];
  const recordKey = `health:${dateKey}:${timestamp}`;
  const record = {
    timestamp,
    date: dateKey,
    checks: checkResults
  };
  try {
    await KV.put(recordKey, JSON.stringify(record), {
      expirationTtl: 30 * 24 * 60 * 60
      // 30天
    });
    await updateDailyStats(KV, dateKey, checkResults);
    return recordKey;
  } catch (error) {
    console.error("Failed to save to KV:", error);
    return null;
  }
}
async function updateDailyStats(KV, dateKey, checkResults) {
  const statsKey = `stats:daily:${dateKey}`;
  try {
    const existingStatsJson = await KV.get(statsKey);
    let stats = existingStatsJson ? JSON.parse(existingStatsJson) : {
      date: dateKey,
      targets: {},
      checkCount: 0
    };
    stats.checkCount++;
    checkResults.targets.forEach((target) => {
      if (!stats.targets[target.name]) {
        stats.targets[target.name] = {
          name: target.name,
          type: target.type,
          totalLatency: 0,
          latencyCount: 0,
          healthyCount: 0,
          degradedCount: 0,
          unhealthyCount: 0,
          timeoutCount: 0
        };
      }
      const targetStats = stats.targets[target.name];
      if (target.latency !== "timeout") {
        targetStats.totalLatency += target.latency;
        targetStats.latencyCount++;
      } else {
        targetStats.timeoutCount++;
      }
      if (target.status === "healthy") targetStats.healthyCount++;
      else if (target.status === "degraded") targetStats.degradedCount++;
      else targetStats.unhealthyCount++;
    });
    await KV.put(statsKey, JSON.stringify(stats), {
      expirationTtl: 31 * 24 * 60 * 60
    });
  } catch (error) {
    throw new Error("Failed to update daily stats", { cause: error });
  }
}
async function get30DayStats(KV) {
  if (!KV) return null;
  const results = {
    period: "30d",
    targets: {},
    summary: {
      totalChecks: 0,
      daysWithData: 0
    }
  };
  try {
    const today = /* @__PURE__ */ new Date();
    const promises = [];
    for (let i = 0; i < 30; i++) {
      const date = new Date(today);
      date.setUTCDate(date.getUTCDate() - i);
      const dateKey = date.toISOString().split("T")[0];
      promises.push(KV.get(`stats:daily:${dateKey}`));
    }
    const dailyStats = await Promise.all(promises);
    dailyStats.forEach((statsJson) => {
      if (!statsJson) return;
      const dayStats = JSON.parse(statsJson);
      results.summary.totalChecks += dayStats.checkCount;
      results.summary.daysWithData++;
      Object.values(dayStats.targets).forEach((target) => {
        if (!results.targets[target.name]) {
          results.targets[target.name] = {
            name: target.name,
            type: target.type,
            totalLatency: 0,
            latencyCount: 0,
            healthyCount: 0,
            degradedCount: 0,
            unhealthyCount: 0,
            timeoutCount: 0,
            avgLatency: 0,
            availability: 0
          };
        }
        const t = results.targets[target.name];
        t.totalLatency += target.totalLatency;
        t.latencyCount += target.latencyCount;
        t.healthyCount += target.healthyCount;
        t.degradedCount += target.degradedCount;
        t.unhealthyCount += target.unhealthyCount;
        t.timeoutCount += target.timeoutCount;
      });
    });
    Object.values(results.targets).forEach((target) => {
      if (target.latencyCount > 0) {
        target.avgLatency = Math.round(target.totalLatency / target.latencyCount);
      }
      const totalAttempts = target.healthyCount + target.degradedCount + target.unhealthyCount;
      if (totalAttempts > 0) {
        target.availability = (target.healthyCount / totalAttempts * 100).toFixed(2);
      }
      delete target.totalLatency;
      delete target.latencyCount;
    });
    return results;
  } catch (error) {
    console.error("Failed to get 30-day stats:", error);
    return null;
  }
}

// ../shared/proxy-logic.js
async function handleRequest(request, KV = null) {
  const url = new URL(request.url);
  const path = url.pathname;
  const sortedPrefixes = Object.keys(proxyRules).sort((a, b) => b.length - a.length);
  for (const prefix of sortedPrefixes) {
    if (path.startsWith(prefix)) {
      const rule = proxyRules[prefix];
      let targetUrlStr;
      if (rule.type === "health") {
        if (path !== prefix && path !== prefix + "/") continue;
        const checkResults = await checkAllTargets();
        const uptime = typeof process !== "undefined" && process.uptime ? process.uptime() : "N/A";
        const stats30d = await get30DayStats(KV);
        const healthData = {
          status: checkResults.summary.healthy === checkResults.summary.total ? "healthy" : checkResults.summary.unhealthy === checkResults.summary.total ? "unhealthy" : "degraded",
          timestamp: (/* @__PURE__ */ new Date()).toISOString(),
          uptime,
          service: "NetGit Proxy Service",
          version: "1.3.0",
          checks: checkResults,
          stats30d
        };
        return {
          status: "health",
          format: rule.format || "json",
          data: healthData
        };
      }
      if (rule.type === "path") {
        const subpath = path.substring(prefix.length);
        targetUrlStr = `${rule.target}/${subpath}${url.search}`;
      } else if (rule.type === "url") {
        targetUrlStr = path.substring(prefix.length);
        if (url.search) {
          targetUrlStr += url.search;
        }
        if (!/^https?:\/\//i.test(targetUrlStr)) {
          targetUrlStr = `https://${targetUrlStr}`;
        }
        try {
          let targetDomain = new URL(targetUrlStr).hostname;
          const isAllowed = rule.allowedDomains.some((domain) => {
            return targetDomain === domain || targetDomain.endsWith("." + domain);
          });
          if (!isAllowed) {
            return {
              status: "error",
              message: "Forbidden: Domain not allowed for this proxy.",
              statusCode: 403
            };
          }
        } catch (e) {
          return {
            status: "error",
            message: "Bad Request: Invalid target URL.",
            statusCode: 400
          };
        }
      } else if (rule.type === "host") {
        const subpath = path.substring(prefix.length);
        const targetProtocol = rule.target.startsWith("http") ? "" : "https://";
        targetUrlStr = `${targetProtocol}${rule.target}/${subpath}${url.search}`;
      }
      if (targetUrlStr) {
        return {
          status: "proxy",
          targetUrl: targetUrlStr
        };
      }
    }
  }
  return { status: "not_found" };
}

// ../shared/transport.js
var publicPaths = /^\/(?:npm|pypi|maven|jsdelivr|unpkg|imgur|catbox|ghproxy|gitlab)\//;
var bypass = [
  "authorization",
  "proxy-authorization",
  "cookie",
  "range",
  "x-api-key",
  "api-key",
  "x-auth-token",
  "private-token",
  "x-access-token",
  "upgrade",
  "pragma"
];
function cacheKey(request) {
  const url = new URL(request.url);
  if (request.method !== "GET" || url.search || !publicPaths.test(url.pathname) || bypass.some((name) => request.headers.has(name)) || [...request.headers.keys()].some((name) => name.startsWith("if-")) || /no-cache|no-store|max-age\s*=\s*0/i.test(request.headers.get("cache-control") || "")) return null;
  url.searchParams.set("__netgit_cache", "1.3");
  for (const field of ["accept", "accept-encoding", "origin"]) {
    if (request.headers.has(field)) url.searchParams.set(field, request.headers.get(field));
  }
  return url.href;
}
function freshness(response) {
  const h = response.headers;
  if (response.status !== 200 || h.has("set-cookie") || h.has("content-range") || h.has("vercel-cdn-cache-control") || h.has("www-authenticate") || h.has("pragma") || h.has("cdn-cache-control") || h.has("cloudflare-cdn-cache-control") || h.has("surrogate-control")) return 0;
  if (h.has("vary") && h.get("vary").toLowerCase().split(",").some((v) => !["accept", "accept-encoding", "origin"].includes(v.trim()))) return 0;
  const policy = h.get("cache-control") || "";
  if (/private|no-cache|no-store/i.test(policy)) return 0;
  const ages = [...policy.matchAll(/(?:^|,)\s*(?:s-)?max-?age\s*=\s*"?(\d+)"?\s*(?=,|$)/gi)];
  if (ages.length === 0 || !/(?:^|,)\s*(?:public\s*(?:,|$)|s-maxage\s*=)/i.test(policy)) return 0;
  const age = Number(h.get("age") || 0);
  if (!Number.isSafeInteger(age) || age < 0) return 0;
  return Math.max(0, Math.min(300, ...ages.map((m) => Number(m[1]) - age)));
}
function withStatus(response, status, ttl) {
  const headers = new Headers(response.headers);
  headers.set("X-Cache-Status", status);
  if (ttl !== void 0) {
    headers.set("Cache-Control", ttl ? `public, max-age=${ttl}` : "private, no-store");
    for (const name of ["cdn-cache-control", "cloudflare-cdn-cache-control", "vercel-cdn-cache-control", "surrogate-control"]) {
      headers.delete(name);
    }
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
async function forward(request, targetUrl, headers, cache, ctx) {
  const key = cache && cacheKey(request);
  if (key) {
    try {
      const cached = await cache.match(key);
      if (cached) return withStatus(cached, "HIT");
    } catch {
      console.warn("Cache lookup failed; using upstream");
    }
  }
  const init = { method: request.method, headers, redirect: "follow" };
  if (request.body && request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    init.duplex = "half";
  }
  const upstream = await fetch(new Request(targetUrl, init));
  const ttl = key && (!cache.canStore || cache.canStore(upstream)) ? freshness(upstream) : 0;
  const result = withStatus(upstream, ttl ? "MISS" : "BYPASS", ttl);
  if (ttl) {
    const save = async () => {
      try {
        await cache.put(key, result.clone());
      } catch {
        console.warn("Cache write failed; serving upstream response");
      }
    };
    if (ctx?.waitUntil) ctx.waitUntil(save());
    else await save();
  }
  return result;
}

// ../shared/proxy-handler.js
var noStore = { "Cache-Control": "no-store", "X-Cache-Status": "BYPASS" };
function normalizeRequestHeaders(headers) {
  const normalized = {};
  for (const [key, value] of headers.entries()) {
    const lowerKey = key.toLowerCase();
    if (lowerKey === "host") {
      continue;
    }
    if (!lowerKey.startsWith("x-forwarded-") && !lowerKey.startsWith("cf-") && lowerKey !== "cdn-loop") {
      normalized[key] = value;
    }
  }
  return normalized;
}
async function proxyWithCache(request, cacheManager = null, KV = null, ctx = null) {
  const result = await handleRequest(request, KV);
  switch (result.status) {
    case "health": {
      if (result.format === "json") {
        return new Response(JSON.stringify(result.data, null, 2), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            ...noStore
          }
        });
      }
      const data = result.data;
      const overallStatus = data.status;
      const statusEmoji = overallStatus === "healthy" ? "✅" : overallStatus === "degraded" ? "⚠️" : "❌";
      const statusColor = overallStatus === "healthy" ? "#4caf50" : overallStatus === "degraded" ? "#ff9800" : "#f44336";
      let targetsHtml = "";
      data.checks.targets.forEach((target) => {
        const targetEmoji = target.status === "healthy" ? "✅" : target.status === "degraded" ? "⚠️" : "❌";
        const latencyText = target.latency === "timeout" ? "超时" : target.latency + "ms";
        const latencyColor = target.latency === "timeout" ? "#f44336" : target.latency < 200 ? "#4caf50" : target.latency < 500 ? "#ff9800" : "#f44336";
        let stats30dCell = "-";
        if (data.stats30d && data.stats30d.targets[target.name]) {
          const stats = data.stats30d.targets[target.name];
          stats30dCell = '<div style="font-size: 0.85rem;"><div>平均: <strong>' + stats.avgLatency + 'ms</strong></div><div>可用率: <strong style="color: ' + (stats.availability >= 99 ? "#4caf50" : stats.availability >= 95 ? "#ff9800" : "#f44336") + ';">' + stats.availability + "%</strong></div></div>";
        }
        targetsHtml += "<tr><td>" + targetEmoji + " " + target.name + '</td><td><span class="badge badge-' + target.type + '">' + target.type + '</span></td><td style="color: ' + latencyColor + '; font-weight: bold;">' + latencyText + "</td><td>" + stats30dCell + "</td><td>" + (target.statusCode || "-") + '</td><td><code class="url-code">' + target.url + "</code></td></tr>";
      });
      let statsInfoHtml = "";
      if (data.stats30d) {
        statsInfoHtml = '<div style="background: #e3f2fd; padding: 1rem; border-radius: 8px; margin-bottom: 1.5rem;"><p style="color: #1976d2; margin: 0;"><strong>📊 30天统计数据</strong>：基于 ' + data.stats30d.summary.totalChecks + " 次检查（" + data.stats30d.summary.daysWithData + " 天有数据）</p></div>";
      }
      const html = '<!DOCTYPE html><html lang="zh-CN"><head>    <meta charset="UTF-8">    <meta name="viewport" content="width=device-width, initial-scale=1.0">    <title>健康检查 - NetGit 代理服务</title>    <style>        * { margin: 0; padding: 0; box-sizing: border-box; }        body {            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);            padding: 2rem;            min-height: 100vh;        }        .container {            max-width: 1200px;            margin: 0 auto;            background: white;            border-radius: 16px;            box-shadow: 0 20px 60px rgba(0,0,0,0.3);            overflow: hidden;        }        .header {            background: ' + statusColor + ';            color: white;            padding: 2rem;            text-align: center;        }        .header h1 {            font-size: 2.5rem;            margin-bottom: 0.5rem;        }        .status-emoji {            font-size: 4rem;            margin-bottom: 1rem;        }        .header p {            opacity: 0.9;            font-size: 1.1rem;        }        .stats {            display: grid;            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));            gap: 1rem;            padding: 2rem;            background: #f5f5f5;        }        .stat-card {            background: white;            padding: 1.5rem;            border-radius: 8px;            text-align: center;            box-shadow: 0 2px 8px rgba(0,0,0,0.1);        }        .stat-label {            color: #666;            font-size: 0.9rem;            margin-bottom: 0.5rem;        }        .stat-value {            font-size: 2rem;            font-weight: bold;            color: #333;        }        .content {            padding: 2rem;        }        h2 {            color: #333;            margin-bottom: 1.5rem;            font-size: 1.8rem;        }        table {            width: 100%;            border-collapse: collapse;            background: white;            border-radius: 8px;            overflow: hidden;            box-shadow: 0 2px 8px rgba(0,0,0,0.1);        }        th {            background: #667eea;            color: white;            padding: 1rem;            text-align: left;            font-weight: 600;        }        td {            padding: 1rem;            border-bottom: 1px solid #eee;        }        tr:last-child td {            border-bottom: none;        }        tr:hover {            background: #f9f9f9;        }        .badge {            display: inline-block;            padding: 0.25rem 0.75rem;            border-radius: 12px;            font-size: 0.85rem;            font-weight: 600;        }        .badge-api { background: #e3f2fd; color: #1976d2; }        .badge-cdn { background: #f3e5f5; color: #7b1fa2; }        .badge-registry { background: #e8f5e9; color: #388e3c; }        .url-code {            font-family: "SF Mono", "Menlo", "Consolas", monospace;            font-size: 0.85rem;            color: #666;            word-break: break-all;        }        .footer {            text-align: center;            padding: 1.5rem;            color: #666;            font-size: 0.9rem;            border-top: 1px solid #eee;        }        .footer a {            color: #667eea;            text-decoration: none;        }        .footer a:hover {            text-decoration: underline;        }        @media (max-width: 768px) {            body { padding: 1rem; }            .header h1 { font-size: 1.8rem; }            .stats { grid-template-columns: 1fr; }            table { font-size: 0.9rem; }            th, td { padding: 0.75rem; }        }    </style></head><body>    <div class="container">        <div class="header">            <div class="status-emoji">' + statusEmoji + "</div>            <h1>服务状态: " + (overallStatus === "healthy" ? "正常运行" : overallStatus === "degraded" ? "部分降级" : "服务异常") + '</h1>            <p>NetGit 代理服务健康检查报告</p>            <p style="font-size: 0.9rem; margin-top: 0.5rem;">' + data.timestamp + '</p>        </div>        <div class="stats">            <div class="stat-card">                <div class="stat-label">总计检查项</div>                <div class="stat-value">' + data.checks.summary.total + '</div>            </div>            <div class="stat-card">                <div class="stat-label">✅ 健康</div>                <div class="stat-value" style="color: #4caf50;">' + data.checks.summary.healthy + '</div>            </div>            <div class="stat-card">                <div class="stat-label">⚠️ 降级</div>                <div class="stat-value" style="color: #ff9800;">' + data.checks.summary.degraded + '</div>            </div>            <div class="stat-card">                <div class="stat-label">❌ 异常</div>                <div class="stat-value" style="color: #f44336;">' + data.checks.summary.unhealthy + '</div>            </div>        </div>        <div class="content">' + statsInfoHtml + "            <h2>🎯 目标服务延迟检测</h2>            <table>                <thead>                    <tr>                        <th>服务名称</th>                        <th>类型</th>                        <th>实时延迟</th>                        <th>30天统计</th>                        <th>状态码</th>                        <th>目标地址</th>                    </tr>                </thead>                <tbody>" + targetsHtml + '                </tbody>            </table>        </div>        <div class="footer">            <p>🚀 <strong>NetGit Proxy Service</strong> v' + data.version + '</p>            <p style="margin-top: 0.5rem;">                <a href="/health/json" target="_blank">查看 JSON 格式</a> |                <a href="/" target="_blank">返回首页</a>            </p>        </div>    </div></body></html>';
      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          ...noStore
        }
      });
    }
    case "proxy": {
      return forward(request, result.targetUrl, normalizeRequestHeaders(request.headers), cacheManager, ctx);
    }
    case "error": {
      return new Response(result.message, {
        status: result.statusCode,
        headers: noStore
      });
    }
    case "not_found":
    default: {
      return new Response("Not Found: No matching proxy rule.", {
        status: 404,
        headers: noStore
      });
    }
  }
}

// ../worker/src/proxy-worker.js
var routes = Object.keys(proxyRules).filter((path) => path !== "/");
function isAsset(path) {
  if (routes.some((route) => proxyRules[route].type === "health" ? path === route || path === route + "/" : path.startsWith(route))) return false;
  if (/^\/https?:\/\//i.test(path)) return false;
  const host = path.split("/")[1].toLowerCase().split(":")[0];
  return !proxyRules["/"].allowedDomains.some((domain) => host === domain || host.endsWith("." + domain));
}
var proxy_worker_default = {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (isAsset(pathname)) {
      if (env.ASSETS && ["GET", "HEAD"].includes(request.method)) {
        return env.ASSETS.fetch(request);
      }
      return new Response("Not Found", { status: 404 });
    }
    return proxyWithCache(request, globalThis.caches?.default, env.KV, ctx);
  },
  async scheduled(event, env) {
    if (!env.KV) {
      console.warn("KV not bound; scheduled health check skipped");
      return;
    }
    const results = await checkAllTargets();
    const key = await saveHealthCheckToKV(env.KV, results);
    if (!key) throw new Error("Failed to persist health check");
    console.log("Health check saved:", key, results.summary);
  }
};
export {
  proxy_worker_default as default
};
