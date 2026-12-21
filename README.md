# NetGit - 多平台 HTTP 代理服务

🚀 功能全面的代理服务，支持 GitHub、Docker Hub、NPM、PyPI 等多种资源访问，集成健康检查和历史数据统计。

[![部署状态](https://img.shields.io/badge/部署-Cloudflare%20Pages-orange)](https://cf.liuass.eu.org)
[![版本](https://img.shields.io/badge/版本-v1.3.0-blue)](https://github.com/2476818641/netgit)

## ✨ 核心功能

### 📦 代理服务（共享配置 16 条，另有 2 条健康路由）

**代码托管平台**
- `/ghproxy/` - GitHub 资源代理
- `/gitlab/` - GitLab 资源代理
- `/` - 通用 URL 代理（支持多域名白名单）

**容器镜像仓库**
- `/dockerproxy/` - Docker Hub
- `/gcr/` - Google Container Registry
- `/quay/` - Quay.io
- `/ghcr/` - GitHub Container Registry

**包管理器**
- `/npm/` - NPM 包注册表
- `/pypi/` - PyPI Python 包
- `/maven/` - Maven Central 仓库

**CDN 资源**
- `/jsdelivr/` - jsDelivr CDN
- `/unpkg/` - Unpkg CDN

**文件托管**
- `/imgur/` - Imgur 图片
- `/catbox/` - Catbox.moe 文件

**AI 服务**
- `/ai/` - AI API 聚合代理（OpenAI 兼容）

**其他**
- `/ssh/` - WebSSH 的 HTTPS 页面映射，不提供原生 SSH TCP 代理

### 🏥 健康检查系统

**双格式输出**
- `/health` - 美观的 HTML 页面，实时状态展示
- `/health/json` - 纯 JSON 格式，适合脚本监控

**实时监控（9个目标）**
- GitHub API & Raw CDN
- GitLab
- Docker Hub Registry
- NPM Registry
- PyPI
- jsDelivr CDN
- Unpkg CDN
- AI API 聚合

**30天历史统计**
- 平均延迟计算
- 服务可用率统计
- 自动数据汇总
- KV 存储支持（30天 TTL）

**定时检查**
- 每 30 分钟自动执行
- Workers Cron Triggers
- 自动保存到 KV

## 🚀 快速开始

### 使用示例

```bash
# GitHub 文件代理
curl https://cf.liuass.eu.org/raw.githubusercontent.com/torvalds/linux/master/README

# NPM 包查询
curl https://cf.liuass.eu.org/npm/vue

# Docker Hub HTTP 接口（可能返回预期的 401；不保证支持完整 docker pull 流程）
curl -i https://cf.liuass.eu.org/dockerproxy/v2/

# jsDelivr CDN
curl https://cf.liuass.eu.org/jsdelivr/npm/vue@3/dist/vue.global.js

# 健康检查
curl https://cf.liuass.eu.org/health/json
```

## 📊 部署架构

### v1.3.0 阶段一：构建与上传

在项目根目录使用 Node.js 22.19+（推荐 24 LTS）。Windows 和 Linux 通用：

```bash
npm ci
npm test
npm run build
```

- **Cloudflare Pages，手动上传**：上传 `pages/build` 的内容或其 ZIP。压缩包根目录必须直接包含 `index.html` 和已打包的 `_worker.js`。不要上传源码包或 `worker/public`。已有 Git 集成项目请走原仓库构建流程，不必切换到 Direct Upload。
- **Cloudflare Pages，Git 集成**：可选项目根目录 `pages`，构建 `npm run build`，输出 `build`；需保留仓库中的 `worker` 和 `shared`。或者从仓库根执行 `npm run build:pages`，输出 `pages/build`。Pages 不使用根目录的 Worker Cron 配置。
- **Cloudflare Workers，含定时任务**：使用根目录 `wrangler.toml`，部署前核对 `name` 是否与目标 Worker 一致。`npm run build:worker` 将首页写入 `worker/public`。先用 `npx wrangler deploy --dry-run` 预演，确认无误后才执行 `npm run deploy`。不要把 Pages 的 `_worker.js` 作为静态资源发布。
- **KV 可选**：若需要 30 天历史数据，在 Cloudflare 创建或选择已有 KV 命名空间，取消根配置中三行 KV 声明的注释并填写真实 ID。每 30 分钟由 Worker 更新一次。Pages 如需显示同一份历史，在控制台添加同名 `KV` 命名空间绑定并重新部署。只部署 Pages 不会自行运行 Cron。未绑定时实时检查仍可用，`stats30d` 为 `null`；已绑定但未采集时 `daysWithData` 为 0。升级后旧汇总按新公式重算，不会补写历史探测结果。
- **Netlify / Vercel**：保留原子目录入口和根目录 `shared`；构建环境必须能读取项目子目录外的共享模块。Vercel 仅发布 `/ghproxy/`、`/dockerproxy/`、`/catbox/`、`/ssh/`、`/ai/`，没有健康路由。

### 上传验收

1. 打开 `/` 和 `/index.html`（平台可能重定向至首页）。Cloudflare 应显示 16 个示例，复制的域名与当前站点一致。
2. 检查 `/health`、`/health/json`，版本应为 `1.3.0`、目标数为 9。状态取决于实际网络。5xx 和超时判异常；Docker Hub 401 是预期认证挑战；只有健康样本计入可用率。
3. 对同一公开、可缓存文件连续发送两次普通 GET，查看 `X-Cache-Status`。首次未命中为 `MISS`，写入完成且命中同一缓存时为 `HIT`。非公开响应、携带身份信息、范围请求、带查询串或动态 API 等显示 `BYPASS`。部分预览域名不支持边缘缓存，不能保证第二次必定命中。
4. 若启用 KV 和 Cron，至少等一个调度周期，确认 Worker 定时日志和 `stats30d.summary.totalChecks` 有更新。没有启用历史记录时可跳过。

### 本地调试（任选对应平台）

```bash
npx wrangler dev
npx wrangler pages dev pages/build --kv KV
```

## 📖 配置说明

### 修改代理规则

编辑 `shared/config.js`：

```javascript
export const proxyRules = {
  '/your-path/': {
    type: 'path',  // 'path' | 'url' | 'host' | 'health'
    target: 'https://your-target.com',
    description: '你的代理描述',
    examplePath: 'api/data'
  }
};
```

### 添加健康检查目标

编辑 `shared/health-checker.js`：

```javascript
export const healthCheckTargets = [
  { 
    name: 'Your Service', 
    url: 'https://your-service.com/api', 
    type: 'api' // 'api' | 'cdn' | 'registry'
  }
];
```

### 调整定时频率

编辑 `wrangler.toml`：

```toml
[triggers]
crons = ["0 * * * *"]  # 改为每小时
```

## 📈 性能优化

- ✅ Cloudflare CDN 缓存
- ✅ Workers KV 高速存储
- ✅ 智能路径匹配（长路径优先）
- ✅ 响应头优化
- ✅ 30 天数据自动过期

## 🎨 UI 特性

- ✅ 深色/浅色模式切换
- ✅ 一键复制示例
- ✅ 响应式设计
- ✅ 彩色状态标签
- ✅ 实时延迟显示
- ✅ 30天趋势对比

## 📝 API 响应格式

### `/health/json` 响应示例

```json
{
  "status": "degraded",
  "timestamp": "2026-07-01T06:00:00.000Z",
  "version": "1.3.0",
  "checks": {
    "targets": [
      {
        "name": "GitHub",
        "type": "api",
        "latency": 136,
        "status": "healthy",
        "statusCode": 200,
        "available": true
      }
    ],
    "summary": {
      "total": 9,
      "healthy": 8,
      "degraded": 1,
      "unhealthy": 0
    }
  },
  "stats30d": {
    "period": "30d",
    "summary": {
      "totalChecks": 1440,
      "daysWithData": 30
    },
    "targets": {
      "GitHub": {
        "avgLatency": 145,
        "availability": "99.31",
        "healthyCount": 1430,
        "degradedCount": 8,
        "unhealthyCount": 2
      }
    }
  }
}
```

## 🔒 安全性

- ✅ 域名白名单验证
- ✅ 请求头过滤
- 健康探测超时 5 秒，不是所有下载的超时限制。
- 代理会将业务请求发送到配置的第三方上游。上线前确认目标服务可信、数据授权及访问控制；不要在公共实例中提交敏感信息。

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📄 许可证

MIT License

## 🔗 相关链接

- [GitHub 仓库](https://github.com/2476818641/netgit)
- [Cloudflare Pages 文档](https://developers.cloudflare.com/pages/)
- [Workers KV 文档](https://developers.cloudflare.com/kv/)
- [Cron Triggers 文档](https://developers.cloudflare.com/workers/configuration/cron-triggers/)

---

⭐ 如果这个项目对你有帮助，请给一个 Star！
