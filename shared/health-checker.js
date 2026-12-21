import { VERSION } from './runtime.js';
import { proxyRules } from './config.js';
import { isAccessPage } from './errors.js';

const github = { name: 'GitHub', url: 'https://api.github.com', type: 'api' };
const source = (name, prefix, type, path = '/') => {
  const { type: mode, target } = proxyRules[prefix];
  const base = mode === 'host' && !target.startsWith('https://') ? `https://${target}` : target;
  return { name, type, url: base + path };
};
const registry = (name, prefix) => ({ ...source(name, prefix, 'registry', '/v2/'), expectedStatuses: [401] });

// Names are also historical KV keys. Keep 'GitHub' for API samples only.
export const healthCheckTargets = [
  github,
  { name: 'GitHub 主站', url: 'https://github.com/', type: 'web' },
  { name: 'GitHub Raw', url: 'https://raw.githubusercontent.com/github/gitignore/main/Node.gitignore', type: 'cdn' },
  { name: 'GitLab', url: 'https://gitlab.com', type: 'api' },
  { name: 'Bitbucket', url: 'https://bitbucket.org/', type: 'web' },
  { name: 'Gitee', url: 'https://gitee.com/', type: 'web' },
  { name: 'CODING', url: 'https://coding.net/', type: 'web' },
  registry('Docker Hub', '/dockerproxy/'),
  { ...registry('GHCR', '/ghcr/'), method: 'GET' }, // GHCR rejects HEAD /v2/ with 405.
  registry('GCR', '/gcr/'),
  registry('Quay.io', '/quay/'),
  source('NPM Registry', '/npm/', 'registry'),
  source('PyPI', '/pypi/', 'registry'),
  source('Maven Central', '/maven/', 'registry', '/junit/junit/maven-metadata.xml'),
  source('jsDelivr CDN', '/jsdelivr/', 'cdn'),
  source('Unpkg CDN', '/unpkg/', 'cdn'),
  { name: 'cdnjs', url: 'https://cdnjs.cloudflare.com/ajax/libs/jquery/3.7.1/jquery.min.js', type: 'cdn' },
  source('Imgur', '/imgur/', 'file'),
  source('Catbox', '/catbox/', 'file'),
  { name: 'Postimages', url: 'https://i.postimg.cc/', type: 'file' },
  source('AI API 聚合', '/ai/', 'api'),
  // HEAD is not supported here. Verify the anonymous API challenge, not the CDN homepage.
  { ...source('AI · Zhongygod', '/ai2/', 'api', '/v1/models'), method: 'GET', expectedStatuses: [401], expectJson: true },
  source('WebSSH', '/ssh/', 'web')
];

// GitHub can also return 403 for reasons other than quota exhaustion.
function githubCooldown(response) {
  const now = Date.now();
  const retry = response.headers.get('retry-after');
  const retryAt = retry && /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry);
  const exhausted = response.headers.get('x-ratelimit-remaining') === '0';
  const reset = exhausted ? Number(response.headers.get('x-ratelimit-reset')) * 1000 : 0;
  const rateLimited = response.status === 429 || exhausted || !!retry;
  const until = Math.max(now + 1_800_000, ...[retryAt, reset].filter(t => t > now && t <= 8.64e15));
  return { rateLimited, retryAt: new Date(until).toISOString() };
}

// 检测单个目标的延迟
export async function checkTargetLatency(target, timeoutMs = 5000) {
  const startTime = Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(target.url, {
      method: target.method ?? 'HEAD',
      redirect: target.expectJson ? 'manual' : 'follow',
      headers: { 'User-Agent': `NetGit-Health/${VERSION}` },
      signal: controller.signal
    });

    const latency = Date.now() - startTime;
    if (target.method === 'GET') await response.body?.cancel().catch(() => {});
    const expected = response.ok || target.expectedStatuses?.includes(response.status) === true;
    const available = expected && (!target.expectJson || /^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? ''));

    return {
      name: target.name,
      type: target.type,
      url: target.url,
      status: available ? 'healthy' : response.status >= 500 ? 'unhealthy' : 'degraded',
      latency,
      statusCode: response.status,
      ...(target.expectJson && isAccessPage(response) ? { accessRestricted: true } : {}),
      ...(target === github && [403, 429].includes(response.status) ? githubCooldown(response) : {}),
      available
    };
  } catch (error) {
    const latency = Date.now() - startTime;
    return {
      name: target.name,
      type: target.type,
      url: target.url,
      status: 'unhealthy',
      latency: controller.signal.aborted ? 'timeout' : latency,
      error: controller.signal.aborted ? 'timeout' : 'connection_failed',
      available: false
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

// Cache only completed plain data, never a platform Response or a request body.
// A shared KV entry lets Pages and the scheduled Worker observe the same cooldown.
const githubKey = 'health-cache:github-api:v1';
const local = new Map();
const inFlight = new Map();

async function probe(target, timeoutMs, kv, log) {
  const shared = target === github && kv;
  if (shared) {
    try {
      const saved = JSON.parse(await kv.get(githubKey) || 'null');
      if (saved?.url === github.url && saved.name === github.name && saved.type === github.type &&
          ['healthy', 'degraded', 'unhealthy'].includes(saved.status) && Number.isFinite(Date.parse(saved.checkedAt)) &&
          Date.parse(saved.nextCheckAt) > Date.now()) return saved;
    } catch { log?.('health_cache_read_failed', {}, true); }
  }
  const sample = await checkTargetLatency(target, timeoutMs);
  const now = Date.now();
  const interval = target === github ? 900_000 : 60_000;
  sample.checkedAt = new Date(now).toISOString();
  sample.nextCheckAt = sample.retryAt ?? new Date(now + interval).toISOString();
  if (shared) {
    try {
      const expirationTtl = Math.ceil((Date.parse(sample.nextCheckAt) - now) / 1000);
      await kv.put(githubKey, JSON.stringify(sample), { expirationTtl });
    } catch { log?.('health_cache_write_failed', {}, true); }
  }
  return sample;
}

async function cachedProbe(target, timeoutMs, { kv, log }) {
  const saved = local.get(target);
  if (saved && Date.parse(saved.nextCheckAt) > Date.now()) return saved;
  if (!inFlight.has(target)) {
    const pending = probe(target, timeoutMs, kv, log).then(sample => {
      local.set(target, sample);
      return sample;
    }).finally(() => inFlight.delete(target));
    inFlight.set(target, pending);
  }
  return inFlight.get(target);
}

export async function checkAllTargets(timeoutMs, options = {}) {
  const results = await Promise.all(healthCheckTargets.map(target => cachedProbe(target, timeoutMs, options)));

  const summary = {
    total: results.length,
    healthy: results.filter(r => r.status === 'healthy').length,
    degraded: results.filter(r => r.status === 'degraded').length,
    unhealthy: results.filter(r => r.status === 'unhealthy').length
  };

  return { targets: results, summary };
}

// 保存检测结果到 KV
export async function saveHealthCheckToKV(KV, checkResults) {
  if (!KV) return null;

  const timestamp = Date.now();
  const dateKey = new Date(timestamp).toISOString().split('T')[0]; // YYYY-MM-DD
  const recordKey = `health:${dateKey}:${timestamp}`;

  const record = {
    timestamp,
    date: dateKey,
    checks: checkResults
  };

  try {
    // 保存单次检测记录（30天后过期）
    await KV.put(recordKey, JSON.stringify(record), {
      expirationTtl: 30 * 24 * 60 * 60 // 30天
    });

    // 更新每日汇总统计
    await updateDailyStats(KV, dateKey, checkResults);

    return recordKey;
  } catch {
    return null;
  }
}

// 更新每日统计
async function updateDailyStats(KV, dateKey, checkResults) {
  const statsKey = `stats:daily:${dateKey}`;

  try {
    // 获取当天已有的统计数据
    const existingStatsJson = await KV.get(statsKey);
    let stats = existingStatsJson ? JSON.parse(existingStatsJson) : {
      date: dateKey,
      targets: {},
      checkCount: 0
    };

    stats.checkCount++;

    // 更新每个目标的统计
    checkResults.targets.forEach(target => {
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
      // A cooldown can span several cron ticks. Count the observation only once.
      if (target.checkedAt) {
        if (targetStats.lastCheckedAt === target.checkedAt) return;
        targetStats.lastCheckedAt = target.checkedAt;
      }

      if (target.latency === 'timeout') {
        targetStats.timeoutCount++;
      } else if (!target.error && Number.isFinite(target.latency)) {
        targetStats.totalLatency += target.latency;
        targetStats.latencyCount++;
      }

      if (target.status === 'healthy') targetStats.healthyCount++;
      else if (target.status === 'degraded') targetStats.degradedCount++;
      else targetStats.unhealthyCount++;
    });

    // 保存统计数据（31天后过期，比记录多保留1天）
    await KV.put(statsKey, JSON.stringify(stats), {
      expirationTtl: 31 * 24 * 60 * 60
    });
  } catch (error) {
    throw new Error('Failed to update daily stats', { cause: error });
  }
}

// 获取30天统计数据
export async function get30DayStats(KV, log) {
  if (!KV) return null;

  const results = {
    period: '30d',
    daily: [],
    targets: {},
    summary: {
      totalChecks: 0,
      daysWithData: 0
    }
  };

  try {
    const today = new Date();
    // Read each daily aggregate once. Missing UTC days remain gaps, not 0% outages.
    const dates = Array.from({ length: 30 }, (_, i) => {
      const date = new Date(today);
      date.setUTCDate(date.getUTCDate() - 29 + i);
      return date.toISOString().slice(0, 10);
    });
    const keys = dates.map(date => `stats:daily:${date}`);
    // Workers KV supports a multi-key read. Leave headroom for HTTP probes and redirects.
    const batch = typeof KV.getWithMetadata === 'function' ? await KV.get(keys, 'text') : null;
    const dailyStats = batch instanceof Map ? keys.map(key => batch.get(key)) : await Promise.all(keys.map(key => KV.get(key)));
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
      Object.values(dayStats.targets).forEach(target => {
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

    // 计算平均值和可用率
    Object.values(results.targets).forEach(target => {
      if (target.latencyCount > 0) {
        target.avgLatency = Math.round(target.totalLatency / target.latencyCount);
      }

      const totalAttempts = target.healthyCount + target.degradedCount + target.unhealthyCount;
      if (totalAttempts > 0) {
        target.availability = (target.healthyCount / totalAttempts * 100).toFixed(2);
      }

      // Distinguish no responses from a valid zero-millisecond measurement.
      target.latencySamples = target.latencyCount;
      delete target.totalLatency;
      delete target.latencyCount;
    });

    return results;
  } catch {
    log?.('kv_read_failed', {}, true);
    return null;
  }
}
