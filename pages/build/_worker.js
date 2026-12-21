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
    redirect: "error",
    description: "AI API 聚合代理 · ai.zyyun.xyz",
    examplePath: "v1/chat/completions"
  },
  "/ai2/": {
    type: "path",
    target: "https://ai.zhongygod.com",
    redirect: "error",
    description: "AI API · ai.zhongygod.com",
    examplePath: "v1/chat/completions"
  },
  "/ghproxy/": {
    type: "url",
    cache: true,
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
    cache: true,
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
    cache: true,
    target: "https://registry.npmjs.org",
    description: "NPM 包注册表代理",
    examplePath: "vue"
  },
  "/pypi/": {
    type: "path",
    cache: true,
    target: "https://pypi.org",
    description: "PyPI Python 包代理",
    examplePath: "simple/pip/"
  },
  "/maven/": {
    type: "path",
    cache: true,
    target: "https://repo1.maven.org/maven2",
    description: "Maven Central 仓库代理",
    examplePath: "org/springframework/spring-core/"
  },
  "/jsdelivr/": {
    type: "path",
    cache: true,
    target: "https://cdn.jsdelivr.net",
    description: "jsDelivr CDN 代理",
    examplePath: "npm/vue@3/dist/vue.global.js"
  },
  "/unpkg/": {
    type: "path",
    cache: true,
    target: "https://unpkg.com",
    description: "Unpkg CDN 代理",
    examplePath: "vue@3/dist/vue.global.js"
  },
  "/imgur/": {
    type: "path",
    cache: true,
    target: "https://i.imgur.com",
    description: "Imgur 图片代理",
    examplePath: "abc123.jpg"
  },
  "/catbox/": {
    type: "path",
    cache: true,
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

// ../shared/proxy-logic.js
var routes = Object.entries(proxyRules).sort(([a], [b]) => b.length - a.length);
var allowed = (host, rule) => rule.allowedDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
function resolveRoute(url) {
  const path = url.pathname;
  for (const [prefix, rule] of routes) {
    if (rule.type === "health") {
      if (path === prefix || path === `${prefix}/`) return { type: "health", prefix, format: rule.format };
      continue;
    }
    if (!path.startsWith(prefix)) continue;
    const rest = path.slice(prefix.length);
    let targetUrl;
    if (rule.type === "url") {
      const hasScheme = /^https?:\/\//i.test(rest);
      if (prefix === "/" && !hasScheme && !allowed(rest.split(/[/:]/, 1)[0].toLowerCase(), rule)) {
        return { type: "asset", prefix: "static" };
      }
      let target;
      try {
        target = new URL(`${hasScheme ? "" : "https://"}${rest}${url.search}`);
      } catch {
        return { type: "error", prefix, status: 400 };
      }
      if (target.username || target.password) return { type: "error", prefix, status: 400 };
      if (!allowed(target.hostname, rule)) return { type: "error", prefix, status: 403 };
      targetUrl = target.href;
    } else {
      const base = rule.type === "host" && !/^https?:\/\//i.test(rule.target) ? `https://${rule.target}` : rule.target;
      targetUrl = `${base}/${rest}${url.search}`;
    }
    return { type: "proxy", prefix, targetUrl, cacheable: rule.cache === true, redirect: rule.redirect ?? "follow" };
  }
  return { type: "error", prefix: "unknown", status: 404 };
}

// ../shared/runtime.js
var VERSION = "1.5.3";
function integer(value, fallback, min, max) {
  if (!/^\d+$/.test(String(value))) return fallback;
  const n = Number(value);
  return n >= min && n <= max ? n : fallback;
}
function runtimeSettings(env = {}) {
  return {
    timeoutMs: integer(env.NETGIT_UPSTREAM_TIMEOUT_MS, 3e4, 1e3, 55e3),
    healthTimeoutMs: integer(env.NETGIT_HEALTH_TIMEOUT_MS, 5e3, 500, 15e3),
    cacheSeconds: integer(env.NETGIT_CACHE_SECONDS, 300, 0, 3600),
    logLevel: ["off", "error", "info"].includes(env.NETGIT_LOG_LEVEL) ? env.NETGIT_LOG_LEVEL : "error"
  };
}
function logger(platform, level, requestId) {
  return (event, fields = {}, failed = false) => {
    if (level === "off" || !failed && level !== "info") return;
    const record = { event, level: failed ? "error" : "info", platform, version: VERSION, requestId, ...fields };
    console[failed ? "error" : "log"](JSON.stringify(record));
  };
}

// ../web/error.js
function renderError(status, message, id) {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${status} · NetGit</title><link rel="stylesheet" href="/assets/home.css"></head>
<body><main class="container"><h1>${status} · ${message}</h1>
<p>反馈问题时可提供下方请求编号，请勿发送密钥。</p>
<p>请求编号：<code>${id}</code></p><p><a href="/">返回首页</a> · <a href="/health">查看服务状态</a></p>
</main></body></html>`;
}

// ../shared/errors.js
var noStore = { "Cache-Control": "no-store", "X-Cache-Status": "BYPASS" };
var messages = {
  400: ["invalid_request", "请求地址或格式无效"],
  403: ["domain_not_allowed", "目标域名不在允许列表中"],
  404: ["not_found", "未找到对应资源"],
  405: ["method_not_allowed", "此地址不支持该请求方法"],
  500: ["internal_error", "服务暂时无法处理请求"],
  502: ["upstream_error", "无法连接上游服务"],
  504: ["upstream_timeout", "等待上游响应超时"]
};
function isAccessPage(response) {
  return response.status === 403 && (response.headers.get("cf-mitigated") === "challenge" || /^text\/html(?:\s*;|$)/i.test(response.headers.get("content-type") ?? ""));
}
var upstreamDenied = ["upstream_access_restricted", "上游站点限制了访问，请联系站方确认服务范围。"];
function errorResponse(request, status, requestId = crypto.randomUUID(), restricted = false) {
  const [code, message] = restricted ? upstreamDenied : messages[status];
  const html = request?.headers.get("accept")?.includes("text/html") && !/^\/(?:health\/json\/?$|ai2\/v1(?:\/|$))/.test(new URL(request.url).pathname);
  const headers = new Headers(noStore);
  headers.set("X-Request-Id", requestId);
  headers.set("Content-Type", `${html ? "text/html" : "application/json"}; charset=utf-8`);
  if (status === 405) headers.set("Allow", "GET, HEAD");
  const body = html ? renderError(status, message, requestId) : JSON.stringify({ error: { status, code, message, requestId } });
  return new Response(request?.method === "HEAD" ? null : body, { status, headers });
}
var UpstreamError = class extends Error {
  constructor(timedOut) {
    super(timedOut ? "upstream_timeout" : "upstream_error");
    this.status = timedOut ? 504 : 502;
  }
};

// ../shared/health-checker.js
var github = { name: "GitHub", url: "https://api.github.com", type: "api" };
var source = (name, prefix, type, path = "/") => {
  const { type: mode, target } = proxyRules[prefix];
  const base = mode === "host" && !target.startsWith("https://") ? `https://${target}` : target;
  return { name, type, url: base + path };
};
var registry = (name, prefix) => ({ ...source(name, prefix, "registry", "/v2/"), expectedStatuses: [401] });
var healthCheckTargets = [
  github,
  { name: "GitHub 主站", url: "https://github.com/", type: "web" },
  { name: "GitHub Raw", url: "https://raw.githubusercontent.com/github/gitignore/main/Node.gitignore", type: "cdn" },
  { name: "GitLab", url: "https://gitlab.com", type: "api" },
  { name: "Bitbucket", url: "https://bitbucket.org/", type: "web" },
  { name: "Gitee", url: "https://gitee.com/", type: "web" },
  { name: "CODING", url: "https://coding.net/", type: "web" },
  registry("Docker Hub", "/dockerproxy/"),
  { ...registry("GHCR", "/ghcr/"), method: "GET" },
  // GHCR rejects HEAD /v2/ with 405.
  registry("GCR", "/gcr/"),
  registry("Quay.io", "/quay/"),
  source("NPM Registry", "/npm/", "registry"),
  source("PyPI", "/pypi/", "registry"),
  source("Maven Central", "/maven/", "registry", "/junit/junit/maven-metadata.xml"),
  source("jsDelivr CDN", "/jsdelivr/", "cdn"),
  source("Unpkg CDN", "/unpkg/", "cdn"),
  { name: "cdnjs", url: "https://cdnjs.cloudflare.com/ajax/libs/jquery/3.7.1/jquery.min.js", type: "cdn" },
  source("Imgur", "/imgur/", "file"),
  source("Catbox", "/catbox/", "file"),
  { name: "Postimages", url: "https://i.postimg.cc/", type: "file" },
  source("AI API 聚合", "/ai/", "api"),
  // HEAD is not supported here. Verify the anonymous API challenge, not the CDN homepage.
  { ...source("AI · Zhongygod", "/ai2/", "api", "/v1/models"), method: "GET", expectedStatuses: [401], expectJson: true },
  source("WebSSH", "/ssh/", "web")
];
function githubCooldown(response) {
  const now = Date.now();
  const retry = response.headers.get("retry-after");
  const retryAt = retry && /^\d+$/.test(retry) ? now + Number(retry) * 1e3 : Date.parse(retry);
  const exhausted = response.headers.get("x-ratelimit-remaining") === "0";
  const reset = exhausted ? Number(response.headers.get("x-ratelimit-reset")) * 1e3 : 0;
  const rateLimited = response.status === 429 || exhausted || !!retry;
  const until = Math.max(now + 18e5, ...[retryAt, reset].filter((t) => t > now && t <= 864e13));
  return { rateLimited, retryAt: new Date(until).toISOString() };
}
async function checkTargetLatency(target, timeoutMs = 5e3) {
  const startTime = Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(target.url, {
      method: target.method ?? "HEAD",
      redirect: target.expectJson ? "manual" : "follow",
      headers: { "User-Agent": `NetGit-Health/${VERSION}` },
      signal: controller.signal
    });
    const latency = Date.now() - startTime;
    if (target.method === "GET") await response.body?.cancel().catch(() => {
    });
    const expected = response.ok || target.expectedStatuses?.includes(response.status) === true;
    const available = expected && (!target.expectJson || /^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? ""));
    return {
      name: target.name,
      type: target.type,
      url: target.url,
      status: available ? "healthy" : response.status >= 500 ? "unhealthy" : "degraded",
      latency,
      statusCode: response.status,
      ...target.expectJson && isAccessPage(response) ? { accessRestricted: true } : {},
      ...target === github && [403, 429].includes(response.status) ? githubCooldown(response) : {},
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
      error: controller.signal.aborted ? "timeout" : "connection_failed",
      available: false
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
var githubKey = "health-cache:github-api:v1";
var local = /* @__PURE__ */ new Map();
var inFlight = /* @__PURE__ */ new Map();
async function probe(target, timeoutMs, kv, log) {
  const shared = target === github && kv;
  if (shared) {
    try {
      const saved = JSON.parse(await kv.get(githubKey) || "null");
      if (saved?.url === github.url && saved.name === github.name && saved.type === github.type && ["healthy", "degraded", "unhealthy"].includes(saved.status) && Number.isFinite(Date.parse(saved.checkedAt)) && Date.parse(saved.nextCheckAt) > Date.now()) return saved;
    } catch {
      log?.("health_cache_read_failed", {}, true);
    }
  }
  const sample = await checkTargetLatency(target, timeoutMs);
  const now = Date.now();
  const interval = target === github ? 9e5 : 6e4;
  sample.checkedAt = new Date(now).toISOString();
  sample.nextCheckAt = sample.retryAt ?? new Date(now + interval).toISOString();
  if (shared) {
    try {
      const expirationTtl = Math.ceil((Date.parse(sample.nextCheckAt) - now) / 1e3);
      await kv.put(githubKey, JSON.stringify(sample), { expirationTtl });
    } catch {
      log?.("health_cache_write_failed", {}, true);
    }
  }
  return sample;
}
async function cachedProbe(target, timeoutMs, { kv, log }) {
  const saved = local.get(target);
  if (saved && Date.parse(saved.nextCheckAt) > Date.now()) return saved;
  if (!inFlight.has(target)) {
    const pending = probe(target, timeoutMs, kv, log).then((sample) => {
      local.set(target, sample);
      return sample;
    }).finally(() => inFlight.delete(target));
    inFlight.set(target, pending);
  }
  return inFlight.get(target);
}
async function checkAllTargets(timeoutMs, options = {}) {
  const results = await Promise.all(healthCheckTargets.map((target) => cachedProbe(target, timeoutMs, options)));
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
  } catch {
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
      if (target.checkedAt && target.checkedAt.slice(0, 10) !== dateKey) return;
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
      if (target.checkedAt) {
        if (targetStats.lastCheckedAt === target.checkedAt) return;
        targetStats.lastCheckedAt = target.checkedAt;
      }
      if (target.latency === "timeout") {
        targetStats.timeoutCount++;
      } else if (!target.error && Number.isFinite(target.latency)) {
        targetStats.totalLatency += target.latency;
        targetStats.latencyCount++;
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
async function get30DayStats(KV, log) {
  if (!KV) return null;
  const results = {
    period: "30d",
    daily: [],
    targets: {},
    summary: {
      totalChecks: 0,
      daysWithData: 0
    }
  };
  try {
    const today = /* @__PURE__ */ new Date();
    const dates = Array.from({ length: 30 }, (_, i) => {
      const date = new Date(today);
      date.setUTCDate(date.getUTCDate() - 29 + i);
      return date.toISOString().slice(0, 10);
    });
    const keys = dates.map((date) => `stats:daily:${date}`);
    const batch = typeof KV.getWithMetadata === "function" ? await KV.get(keys, "text") : null;
    const dailyStats = batch instanceof Map ? keys.map((key) => batch.get(key)) : await Promise.all(keys.map((key) => KV.get(key)));
    let healthy = 0, attempts = 0;
    dailyStats.forEach((statsJson, index) => {
      const point = { date: dates[index], checks: 0, avgLatency: null, availability: null };
      results.daily.push(point);
      if (!statsJson) return;
      const dayStats = JSON.parse(statsJson);
      if (!dayStats.checkCount) return;
      point.checks = dayStats.checkCount;
      results.summary.totalChecks += dayStats.checkCount;
      results.summary.daysWithData++;
      let dayHealthy = 0, dayAttempts = 0, latency = 0, samples = 0;
      Object.values(dayStats.targets).forEach((target) => {
        dayHealthy += target.healthyCount;
        dayAttempts += target.healthyCount + target.degradedCount + target.unhealthyCount;
        latency += target.totalLatency;
        samples += target.latencyCount;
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
      if (samples) point.avgLatency = Math.round(latency / samples);
      if (dayAttempts) point.availability = (dayHealthy / dayAttempts * 100).toFixed(2);
      healthy += dayHealthy;
      attempts += dayAttempts;
    });
    results.summary.availability = attempts ? (healthy / attempts * 100).toFixed(2) : null;
    Object.values(results.targets).forEach((target) => {
      if (target.latencyCount > 0) {
        target.avgLatency = Math.round(target.totalLatency / target.latencyCount);
      }
      const totalAttempts = target.healthyCount + target.degradedCount + target.unhealthyCount;
      if (totalAttempts > 0) {
        target.availability = (target.healthyCount / totalAttempts * 100).toFixed(2);
      }
      target.latencySamples = target.latencyCount;
      delete target.totalLatency;
      delete target.latencyCount;
    });
    return results;
  } catch {
    log?.("kv_read_failed", {}, true);
    return null;
  }
}

// ../shared/transport.js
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
function cacheKey(request, maxAge) {
  const url = new URL(request.url);
  if (request.method !== "GET" || url.search || bypass.some((name) => request.headers.has(name)) || [...request.headers.keys()].some((name) => name.startsWith("if-")) || /no-cache|no-store|max-age\s*=\s*0/i.test(request.headers.get("cache-control") || "")) return null;
  url.searchParams.set("__netgit_cache", `${VERSION}-${maxAge}`);
  for (const field of ["accept", "accept-encoding", "origin"]) {
    if (request.headers.has(field)) url.searchParams.set(field, request.headers.get(field));
  }
  return url.href;
}
function freshness(response, maxAge) {
  const h = response.headers;
  if (response.status !== 200 || h.has("set-cookie") || h.has("content-range") || h.has("vercel-cdn-cache-control") || h.has("www-authenticate") || h.has("pragma") || h.has("cdn-cache-control") || h.has("cloudflare-cdn-cache-control") || h.has("surrogate-control")) return 0;
  if (h.has("vary") && h.get("vary").toLowerCase().split(",").some((v) => !["accept", "accept-encoding", "origin"].includes(v.trim()))) return 0;
  const policy = h.get("cache-control") || "";
  if (/private|no-cache|no-store/i.test(policy)) return 0;
  const ages = [...policy.matchAll(/(?:^|,)\s*(?:s-)?max-?age\s*=\s*"?(\d+)"?\s*(?=,|$)/gi)];
  if (ages.length === 0 || !/(?:^|,)\s*(?:public\s*(?:,|$)|s-maxage\s*=)/i.test(policy)) return 0;
  const age = Number(h.get("age") || 0);
  if (!Number.isSafeInteger(age) || age < 0) return 0;
  return Math.max(0, Math.min(maxAge, ...ages.map((m) => Number(m[1]) - age)));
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
var hopHeaders = [
  "connection",
  "keep-alive",
  "proxy-authorization",
  "proxy-authenticate",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade"
];
function requestHeaders(request, node) {
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) {
    if (hopHeaders.includes(name) || ["host", "cdn-loop", "content-length", "expect"].includes(name) || /^(cf-|x-forwarded-|x-vercel-|x-nf-)/i.test(name)) headers.delete(name);
  }
  if (node) headers.set("accept-encoding", "identity");
  return headers;
}
async function forward(request, targetUrl, { cache, ctx, settings, log, node, redirect = "follow" }) {
  const key = cache && cacheKey(request, settings.cacheSeconds);
  if (key) {
    try {
      const cached = await cache.match(key);
      if (cached) return withStatus(cached, "HIT");
    } catch {
      log("cache_read_failed", {}, true);
    }
  }
  const controller = new AbortController();
  const init = {
    method: request.method,
    headers: requestHeaders(request, node),
    redirect: redirect === "error" ? "manual" : "follow",
    signal: controller.signal
  };
  if (request.body && request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    init.duplex = "half";
  }
  const timer = setTimeout(() => controller.abort(), settings.timeoutMs);
  let upstream;
  try {
    upstream = await fetch(new Request(targetUrl, init));
    if (redirect === "error" && [301, 302, 303, 307, 308].includes(upstream.status)) {
      await upstream.body?.cancel();
      throw new UpstreamError(false);
    }
  } catch {
    throw new UpstreamError(controller.signal.aborted);
  } finally {
    clearTimeout(timer);
  }
  const ttl = key && (!cache.canStore || cache.canStore(upstream)) ? freshness(upstream, settings.cacheSeconds) : 0;
  const result = withStatus(upstream, ttl ? "MISS" : "BYPASS", ttl);
  for (const name of hopHeaders) result.headers.delete(name);
  if (node && result.body && /^(?:gzip|deflate|br)$/i.test(result.headers.get("content-encoding") || "")) {
    result.headers.delete("content-encoding");
    result.headers.delete("content-length");
  }
  if (ttl) {
    const save = async () => {
      try {
        await cache.put(key, result.clone());
      } catch {
        log("cache_write_failed", {}, true);
      }
    };
    if (ctx?.waitUntil) ctx.waitUntil(save());
    else await save();
  }
  return result;
}

// ../web/html.js
var entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => entities[char]);
}

// ../web/health.js
var paths = {
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  pulse: "M2 12h5l3-9 4 18 3-9h5",
  nodes: "M3 4h18v6H3z M3 14h18v6H3z M6 7h1m-1 10h1",
  clock: "M12 3a9 9 0 1 0 .01 0 M12 7v5l4 2",
  chart: "M4 20V9m8 11V4m8 16v-7",
  code: "M7 6l-6 6 6 6m10-12 6 6-6 6M14 4l-4 16",
  home: "M3 11 12 3l9 8v10h-6v-7H9v7H3z",
  refresh: "M20 5v5h-5M4 19v-5h5M4 10a8 8 0 0 1 16 0M20 14a8 8 0 0 1-16 0"
};
var icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
var states = { healthy: "正常", degraded: "降级", unhealthy: "异常" };
var headings = { healthy: "正常运行", degraded: "部分服务降级", unhealthy: "服务异常" };
var hasResponse = (t) => Number.isFinite(t.latency) && !t.error;
var time = (t) => hasResponse(t) ? `${t.latency} ms` : t.error === "timeout" ? "超时" : "连接失败";
var percent = (value) => value == null ? "—" : `${escapeHtml(value)}%`;
var displayName = (t) => t.name === "GitHub" ? "GitHub API" : t.name === "AI API 聚合" ? "AI · Zyyun" : escapeHtml(t.name);
var dateTime = (value) => `<time datetime="${escapeHtml(value)}">${escapeHtml(value.slice(0, 19).replace("T", " "))} UTC</time>`;
function metric(type, label, value, unit, note) {
  return `<article class="metric"><h3>${icon(type)}${label}</h3>
    <b>${escapeHtml(value)}</b> ${escapeHtml(unit)}<small>${escapeHtml(note)}</small></article>`;
}
function latencyChart(targets) {
  const max = Math.max(1, ...targets.filter(hasResponse).map((t) => t.latency));
  const sorted = [...targets].sort((a, b) => (hasResponse(b) ? b.latency : Infinity) - (hasResponse(a) ? a.latency : Infinity));
  const bar = (t) => `<div class="latency ${t.status}"><span>${displayName(t)}</span>
    <meter min="0" max="${max}" value="${hasResponse(t) ? t.latency : 0}" aria-label="${displayName(t)} 延迟">${time(t)}</meter>
    <code>${time(t)}</code></div>`;
  return sorted.slice(0, 8).map(bar).join("") + (sorted.length > 8 ? `<details id="all-latencies"><summary>其余 ${sorted.length - 8} 个节点</summary>${sorted.slice(8).map(bar).join("")}</details>` : "");
}
function trend(stats) {
  if (!stats?.summary.totalChecks) {
    const reason = stats ? "尚未采集到历史记录" : "历史存储未绑定或当前不可用";
    return `<div class="empty">${icon("chart")}<strong>${reason}</strong>
      <p>由绑定同一 KV 的 Worker 定时采集。<br>看板刷新不增加历史采样。</p></div>`;
  }
  const days = stats.daily;
  const max = Math.max(1, ...days.map((d) => d.avgLatency ?? 0));
  let previous = null;
  const dots = days.map((d, i) => {
    if (d.avgLatency == null) {
      previous = null;
      return "";
    }
    const x = 10 + i * 20, y = 151 - 137 * d.avgLatency / max;
    const line = previous ? `<line x1="${previous.x}" y1="${previous.y}" x2="${x}" y2="${y}"/>` : "";
    previous = { x, y };
    return `${line}<circle cx="${x}" cy="${y}" r="5"><title>${escapeHtml(d.date)} · ${escapeHtml(d.avgLatency)} ms · 可用率 ${percent(d.availability)}</title></circle>`;
  }).join("");
  const graph = dots ? `<div class="plot"><div class="scale"><span>${max} ms</span><span>0 ms</span></div>
    <svg class="chart" viewBox="0 0 600 162" role="img" aria-label="近 30 天每日平均延迟，纵轴上限 ${max} 毫秒">
    <path d="M0 14h600M0 60h600M0 106h600M0 151h600"/>${dots}</svg></div>` : "<p>暂无有效延迟样本</p>";
  return `<div class="trend"><p>${escapeHtml(stats.summary.daysWithData)} 天有记录 · ${escapeHtml(stats.summary.totalChecks)} 次定时检查</p>
    ${graph}<div class="ticks">${[0, 7, 14, 21, 29].map((i) => `<span>${escapeHtml(days[i].date.slice(5))}</span>`).join("")}</div>
    <details><summary>每日明细 · UTC</summary><table><thead><tr><th>日期</th><th>采样</th><th>延迟</th><th>可用率</th></tr></thead>
    <tbody>${days.filter((d) => d.checks).reverse().map((d) => `<tr><td>${escapeHtml(d.date.slice(5))}</td><td>${escapeHtml(d.checks)}</td><td>${d.avgLatency == null ? "—" : `${escapeHtml(d.avgLatency)} ms`}</td><td>${percent(d.availability)}</td></tr>`).join("")}</tbody></table></details></div>`;
}
function row(t, history) {
  const hasSamples = history?.latencySamples > 0;
  const checked = t.checkedAt ? `<small>探测于 ${dateTime(t.checkedAt)}</small>` : "";
  const next = t.name === "GitHub" && t.nextCheckAt ? `<small>最早复查 ${dateTime(t.nextCheckAt)}</small>` : "";
  return `<tr data-state="${t.status}" data-type="${escapeHtml(t.type)}"><th scope="row">${displayName(t)}<small>${escapeHtml(t.url)}</small>${checked}${next}</th>
    <td>${escapeHtml(t.type.toUpperCase())}</td><td><span class="badge ${t.status}">${t.accessRestricted ? "访问受限" : t.rateLimited ? "降级 · 限流" : states[t.status]}</span></td>
    <td>${time(t)}</td><td>${escapeHtml(t.statusCode ?? "—")}${t.available && t.statusCode === 401 ? " (预期)" : ""}</td>
    <td>${hasSamples ? `${escapeHtml(history.avgLatency)} ms` : "—"}</td><td>${percent(history?.availability)}</td></tr>`;
}
function renderHealth({ status, checks, stats30d, version, timestamp }) {
  const { summary: s, targets } = checks;
  const responses = targets.filter(hasResponse);
  const mean = responses.length ? Math.round(responses.reduce((sum, t) => sum + t.latency, 0) / responses.length) : null;
  const stats = stats30d?.summary;
  const types = { api: "API", web: "网站", registry: "仓库", cdn: "CDN", file: "文件" };
  const groups = Object.entries(types).map(([key, label]) => {
    const group = targets.filter((t) => t.type === key);
    return `<option value="${key}">${label} · ${group.filter((t) => t.available).length}/${group.length} 正常</option>`;
  }).join("");
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>服务统计 · NetGit</title><link rel="stylesheet" href="/assets/health.css"><script defer src="/assets/health.js"><\/script></head>
<body id="top"><aside><a class="brand" href="/" aria-label="NetGit 首页"><svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="11"/><path d="M11 29V11l18 18V11"/></svg>NetGit</a>
  <small>WORKSPACE</small><a href="#top">${icon("grid")}运行总览</a><a href="#history">${icon("chart")}历史趋势</a><a href="#nodes">${icon("nodes")}节点明细</a>
  <small>RESOURCES</small><a href="/health/json">${icon("code")}JSON 数据</a><a href="/">${icon("home")}代理首页</a>
  <footer>NetGit <code>v${escapeHtml(version)}</code></footer></aside>
<main><header><span>NetGit &nbsp; / &nbsp; 服务统计</span><a href="/">返回首页 ↗</a></header>
  <div class="bar toolbar"><h1>服务概览</h1><div class="actions">
    <label hidden><input type="checkbox" id="auto"> 每 60 秒刷新</label>
    <a href="/health" id="refresh">${icon("refresh")}立即刷新</a></div></div>
  <div id="message" role="status"></div>
  <div id="snapshot" data-timestamp="${escapeHtml(timestamp)}">
    <div class="stamp"><span class="badge ${status}">${headings[status]}</span> 看板更新 ${dateTime(timestamp)}</div>
    <section class="metrics" aria-label="关键指标">
      ${metric("pulse", "健康节点", s.healthy, `/ ${s.total}`, `降级 ${s.degraded} · 异常 ${s.unhealthy}`)}
      ${metric("clock", "平均响应", mean ?? "—", mean == null ? "" : "ms", `收到 ${responses.length} 个 HTTP 响应`)}
      ${metric("chart", "30 天可用率", stats?.availability ?? "—", stats?.availability == null ? "" : "%", "按有效探测次数加权")}
      ${metric("nodes", "30 天采样", stats?.totalChecks ?? "—", stats ? "次" : "", stats ? `${stats.daysWithData} 天有记录` : "暂无历史数据")}
    </section>
    <section class="panels"><article><div class="bar"><h2>节点延迟</h2><span>无响应优先 · 延迟降序</span></div>${latencyChart(targets)}</article>
      <article id="history"><div class="bar"><h2>响应趋势</h2><span>30 天 · 日均 ms</span></div>${trend(stats30d)}</article></section>
    <article id="nodes"><div class="bar"><h2>节点明细</h2><div class="filters">
      <select hidden aria-label="筛选站点类型" id="kind"><option value="">全部类型</option>${groups}</select>
      <select hidden aria-label="筛选节点状态" id="filter"><option value="">所有状态</option>
      ${Object.entries(states).map(([key, name]) => `<option value="${key}">${name} (${s[key]})</option>`).join("")}</select></div></div>
      <p>普通节点结果复用 60 秒。GitHub API 每 15 分钟最多检查一次，遇到 403 或 429 至少等 30 分钟，主站和 Raw 单独统计。</p>
      <div class="table"><table><thead><tr><th>探测目标</th><th>类型</th><th>状态</th><th>最近延迟</th><th>HTTP</th><th>30 天均值</th><th>30 天可用率</th></tr></thead>
      <tbody>${targets.map((t) => row(t, stats30d?.targets[t.name])).join("\n")}</tbody></table></div>
      <p hidden id="no-match">没有符合筛选条件的节点。</p>
    </article>
  </div><p>延迟测量服务端收到响应头所需的时间，不代表下载速度。四个容器仓库 /v2/ 的 401 和 Zhongygod /v1/models 的 401 JSON 均为预期认证响应，只表示接口可达。</p>
</main></body></html>`;
}

// ../shared/proxy-handler.js
async function healthResponse(format, kv, settings, log) {
  const [checks, stats30d] = await Promise.all([
    checkAllTargets(settings.healthTimeoutMs, { kv, log }),
    get30DayStats(kv, log)
  ]);
  const { healthy, unhealthy, total } = checks.summary;
  const data = {
    status: healthy === total ? "healthy" : unhealthy === total ? "unhealthy" : "degraded",
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    uptime: typeof process !== "undefined" && process.uptime ? process.uptime() : "N/A",
    service: "NetGit Proxy Service",
    version: VERSION,
    checks,
    stats30d
  };
  if (format === "json") return Response.json(data, { headers: noStore });
  return new Response(renderHealth(data), { headers: { ...noStore, "Content-Type": "text/html; charset=utf-8" } });
}
async function dispatch(request, route, options, settings, log, fail) {
  switch (route.type) {
    case "asset": {
      if (!options.assets) return fail(404);
      if (!["GET", "HEAD"].includes(request.method)) return fail(405);
      const asset = await options.assets.fetch(request);
      return asset.status === 404 ? fail(404) : asset;
    }
    case "health":
      if (!["GET", "HEAD"].includes(request.method)) return fail(405);
      return healthResponse(route.format, options.kv, settings, log);
    case "proxy":
      return forward(request, route.targetUrl, {
        cache: route.cacheable && settings.cacheSeconds ? options.cache : null,
        ctx: options.ctx,
        settings,
        log,
        node: options.node,
        redirect: route.redirect
      });
    default:
      return fail(route.status);
  }
}
async function serveRequest(request, options = {}) {
  const start = Date.now();
  const settings = runtimeSettings(options.env);
  const requestId = crypto.randomUUID();
  const log = logger(options.platform ?? "local", settings.logLevel, requestId);
  const fail = (status) => errorResponse(request, status, requestId);
  let route, response;
  try {
    route = resolveRoute(new URL(request.url));
    response = await dispatch(request, route, options, settings, log, fail);
    if (route.prefix === "/ai2/" && isAccessPage(response)) {
      await response.body?.cancel().catch(() => {
      });
      response = errorResponse(request, 403, requestId, true);
    }
  } catch (error) {
    response = fail(error instanceof UpstreamError ? error.status : 500);
  }
  const headers = new Headers(response.headers);
  headers.set("X-Request-Id", requestId);
  log("request", {
    route: route?.prefix || "unknown",
    method: request.method,
    status: response.status,
    cache: headers.get("X-Cache-Status") || "BYPASS",
    durationMs: Date.now() - start
  }, response.status >= 500);
  return new Response(request.method === "HEAD" ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

// ../worker/src/proxy-worker.js
var proxy_worker_default = {
  fetch(request, env, ctx) {
    return serveRequest(request, {
      platform: "cloudflare",
      env,
      ctx,
      assets: env.ASSETS,
      kv: env.KV,
      cache: globalThis.caches?.default
    });
  },
  async scheduled(event, env) {
    const settings = runtimeSettings(env);
    const log = logger("cloudflare", settings.logLevel, crypto.randomUUID());
    if (!env.KV) return log("scheduled_skipped", { reason: "kv_not_bound" });
    const results = await checkAllTargets(settings.healthTimeoutMs, { kv: env.KV, log });
    if (!await saveHealthCheckToKV(env.KV, results)) {
      log("kv_write_failed", {}, true);
      throw new Error("Failed to persist health check");
    }
    log("scheduled_saved", results.summary);
  }
};
export {
  proxy_worker_default as default
};
