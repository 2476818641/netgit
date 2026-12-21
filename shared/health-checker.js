import { VERSION } from './runtime.js';

// 定义需要检测延迟的目标
export const healthCheckTargets = [
  { name: 'GitHub', url: 'https://api.github.com', type: 'api' },
  { name: 'GitHub Raw', url: 'https://raw.githubusercontent.com', type: 'cdn' },
  { name: 'GitLab', url: 'https://gitlab.com', type: 'api' },
  { name: 'Docker Hub', url: 'https://registry-1.docker.io/v2/', type: 'registry', expectedStatuses: [401] },
  { name: 'NPM Registry', url: 'https://registry.npmjs.org', type: 'registry' },
  { name: 'PyPI', url: 'https://pypi.org', type: 'registry' },
  { name: 'jsDelivr CDN', url: 'https://cdn.jsdelivr.net', type: 'cdn' },
  { name: 'Unpkg CDN', url: 'https://unpkg.com', type: 'cdn' },
  { name: 'AI API 聚合', url: 'https://ai.zyyun.xyz', type: 'api' }
];

// 检测单个目标的延迟
export async function checkTargetLatency(target, timeoutMs = 5000) {
  const startTime = Date.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(target.url, {
      method: 'HEAD',
      headers: { 'User-Agent': `NetGit-Health/${VERSION}` },
      signal: controller.signal
    });

    const latency = Date.now() - startTime;
    const available = response.ok || target.expectedStatuses?.includes(response.status) === true;

    return {
      name: target.name,
      type: target.type,
      url: target.url,
      status: available ? 'healthy' : response.status >= 500 ? 'unhealthy' : 'degraded',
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
      status: 'unhealthy',
      latency: controller.signal.aborted ? 'timeout' : latency,
      error: controller.signal.aborted ? 'timeout' : 'connection_failed',
      available: false
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

// 批量检测所有目标
export async function checkAllTargets(timeoutMs) {
  const results = await Promise.all(
    healthCheckTargets.map(target => checkTargetLatency(target, timeoutMs))
  );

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
    const dailyStats = await Promise.all(dates.map(date => KV.get(`stats:daily:${date}`)));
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
