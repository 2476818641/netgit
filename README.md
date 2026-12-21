# NetGit - 多平台 HTTP 代理服务

🚀 功能全面的代理服务，支持 GitHub、Docker Hub、NPM、PyPI 等多种资源访问，集成健康检查和历史数据统计。

[![部署状态](https://img.shields.io/badge/部署-Cloudflare%20Pages-orange)](https://cf.liuass.eu.org)
[![版本](https://img.shields.io/badge/版本-v1.5.3-blue)](https://github.com/2476818641/netgit)

## ✨ 核心功能

### 📦 代理服务（共享配置 17 条，另有 2 条健康路由）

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
- `/ai/` → `https://ai.zyyun.xyz`，原有地址继续使用。
- `/ai2/` → `https://ai.zhongygod.com`，OpenAI 兼容客户端 Base URL 为 `https://cf.liuass.eu.org/ai2/v1`。客户端若自动补 `/v1`，只填 `https://cf.liuass.eu.org/ai2`。
- 两站独立，不自动切换或跟随重定向，不使用 NetGit 共享缓存。只在可信客户端中配置对应站点的密钥，不要把密钥写进 URL。Zhongygod 使用 Cloudflare CDN，代理沿用站点的 HTTPS 域名。上游有地区限制：若返回 403 拦截网页，`/ai2/v1/` 接口保留 HTTP 403，返回 JSON 错误 `upstream_access_restricted`，看板探测到此类页面时标为“访问受限”。请联系上游站方确认服务范围，原生 JSON 错误仍按原样返回。

**其他**
- `/ssh/` - WebSSH 的 HTTPS 页面映射，不提供原生 SSH TCP 代理

### 🏥 健康检查系统

**双格式输出**
- `/health` - 美观的 HTML 页面，实时状态展示
- `/health/json` - 纯 JSON 格式，适合脚本监控

**站点监控（23 个目标）**
- GitHub API、GitHub 主站、GitHub Raw 分开统计；GitLab、Bitbucket、Gitee、CODING
- Docker Hub、GHCR、GCR、Quay.io；npm、PyPI、Maven Central
- jsDelivr、UNPKG、cdnjs；Imgur、Catbox、Postimages；Zyyun、Zhongygod 两个 AI 站点及 WebSSH 页面

检测的是代表性公开地址的 HTTP 响应，不保证站内所有文件、账户授权或镜像拉取都可用。GitHub API 沿用原有 `GitHub` 统计键，403/429 保留降级状态，只有收到限流信号才标注限流。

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

### v1.5.3：代理索引与服务统计

- `/`：搜索服务名、源站或路径，按 `/` 快速定位，选中规则后可填写资源链接或路径、生成地址并复制。链接在浏览器内生成，不写入存储。手机上可以直接使用生成器中的服务选择框。
- `/health`：公开只读的服务健康看板，不是管理后台。展示最近的 HTTP 探测（GHCR 使用 GET /v2/，Zhongygod 使用不带密钥的 GET /v1/models，其余使用 HEAD）、平均响应、状态筛选及可选的 30 天历史。普通站点在同一运行实例内复用 60 秒的结果，HTML/JSON 与并发请求共享。GitHub API 正常间隔 15 分钟，403/429 退避至少 30 分钟，遵守更长的 Retry-After 或额度重置时间。绑定 KV 时会跨实例复用 API 的探测时间与结果（键 `health-cache:github-api:v1`，不计入历史）；KV 为最终一致，冷启动并发时不保证全局严格限次。每个节点以 `checkedAt` 和 `nextCheckAt` 表示实际检查和最早复查时间。默认关闭自动刷新；勾选后每次完成 60 秒再刷新，后台标签页暂停。刷新失败保留上一份结果。
- `/health/json`：保留原有字段；绑定 KV 后增加 `stats30d.daily`（UTC 最近 30 天，按日期升序）和 `stats30d.summary.availability`（健康样本 / 所有目标样本，以百分数表示）。无记录的天数显示缺口，未采集不等于可用率为零。平均响应只计收到 HTTP 响应的节点。看板不采集访客或下载量。

### 构建与部署

Cloudflare、Netlify、Vercel 共用 17 条代理规则和 2 个健康端点。平台入口负责请求转换、静态文件与存储绑定。`shared/proxy-logic.js` 匹配路由，`shared/proxy-handler.js` 调度，`shared/transport.js` 转发并应用缓存策略。页面模板放在 `web/`，公开脚本和样式只从 `web/assets/` 复制，不要直接改构建产物。

从 1.3 升级：Pages 的构建命令和输出目录不变，原有 KV 数据可继续使用。务必同时发布 `assets/`。若设置过 Git 构建监听目录，加入 `web/`、`shared/`、`worker/` 和 `pages/`。Vercel 从原 5 条扩展到全部规则，部署前确认这些路由都允许公开。

在项目根目录使用 Node.js 22.19+（推荐 24 LTS）。Windows 和 Linux 通用：

```bash
npm ci
npm run check
```

`npm run check` 依次运行离线测试、四平台构建和独立 Pages 成品检查。GitHub Actions 在 push / PR 时还会于 Linux 和 Windows 上执行 Wrangler 打包预演，不使用部署凭据，也不代替 Cloudflare 的 Git 自动部署。

- **Cloudflare Pages，手动上传**：上传 `pages/build` 的内容或其 ZIP。压缩包根目录必须直接包含 `index.html`、`assets/` 和已打包的 `_worker.js`。不要上传源码包或 `worker/public`。已有 Git 集成项目请走原仓库构建流程，不必切换到 Direct Upload。
- **Cloudflare Pages，Git 集成**：可选项目根目录 `pages`，构建 `npm run build`，输出 `build`；需保留仓库中的 `worker`、`web` 和 `shared`。或者从仓库根执行 `npm run build:pages`，输出 `pages/build`。Pages 不使用根目录的 Worker Cron 配置。
- **Cloudflare Workers，含定时任务**：使用根目录 `wrangler.toml`，部署前核对 `name` 是否与目标 Worker 一致。`npm run build:worker` 将首页写入 `worker/public`。先用 `npx wrangler deploy --dry-run` 预演，确认无误后才执行 `npm run deploy`。不要把 Pages 的 `_worker.js` 作为静态资源发布。
- **KV 可选**：若需要 30 天历史数据，在 Cloudflare 创建或选择已有 KV 命名空间，取消根配置中三行 KV 声明的注释并填写真实 ID。每 30 分钟由 Worker 更新一次。Pages 如需显示同一份历史，在控制台添加同名 `KV` 命名空间绑定并重新部署。只部署 Pages 不会自行运行 Cron。未绑定时实时检查仍可用，`stats30d` 为 `null`；已绑定但未采集时 `daysWithData` 为 0。升级后旧汇总按新公式重算，不会补写历史探测结果。
- **Netlify / Vercel**：以 `netlify` 或 `vercel` 为根，运行 `npm run build`，分别发布 `build`、`public`。保留项目子目录外的 `shared/`、`web/`，Vercel 需允许构建访问根目录以外的文件。两者只提供实时检查与进程内缓存，不运行 Worker Cron。

### 上传验收

1. 打开 `/` 和 `/index.html`（平台可能重定向至首页）。Cloudflare 应显示 17 个示例，复制的域名与当前站点一致。
2. 检查 `/health`、`/health/json`，版本应为 `1.5.3`、目标数为 23。状态取决于实际网络。5xx 和超时判异常；四个容器仓库 `/v2/` 的 401 及 Zhongygod `/v1/models` 的 401 JSON 是预期认证挑战，仅代表接口可达，不代表付费模型可用；只有健康样本计入可用率。
3. 对同一公开、可缓存文件连续发送两次普通 GET，查看 `X-Cache-Status`。首次未命中为 `MISS`，写入完成且命中同一缓存时为 `HIT`。非公开响应、携带身份信息、范围请求、带查询串或动态 API 等显示 `BYPASS`。部分预览域名不支持边缘缓存，不能保证第二次必定命中。
4. 若启用 KV 和 Cron，至少等一个调度周期，确认 Worker 定时日志和 `stats30d.summary.totalChecks` 有更新。没有启用历史记录时可跳过。

### 本地调试（任选对应平台）

```bash
npx wrangler dev
npx wrangler pages dev pages/build --kv KV
```

## 📖 配置说明

### 环境变量与排障

所有变量均可不填。构建变量在打包时读取，运行变量由 Cloudflare 绑定或 Node 环境传入。超出范围或格式不合法的运行值回退到默认值。

| 环境变量 | 默认值 | 用途 |
| --- | --- | --- |
| `NETGIT_HOME_DOMAIN` | 平台域名配置 | 构建时填写完整 HTTP(S) 地址，浏览器复制示例仍使用实际域名 |
| `NETGIT_UPSTREAM_TIMEOUT_MS` | `30000` | 等待上游响应头，1000–55000 ms，收到响应头即停止计时；下载仍受平台时限约束 |
| `NETGIT_HEALTH_TIMEOUT_MS` | `5000` | 单个健康探测，500–15000 ms |
| `NETGIT_CACHE_SECONDS` | `300` | 显式公开响应缓存上限，0–3600 秒，0 禁用，不延长上游有效期 |
| `NETGIT_LOG_LEVEL` | `error` | `off` / `error` / `info`；排障时用 `info` 查看每次请求或 Cron 成功事件 |

应用日志为 JSON，使用规则前缀，不包含完整路径、查询参数、凭据或请求体。共享处理器返回 `X-Request-Id` 便于关联请求，即使缓存命中也会重新分配。代理自身错误默认返回 `{ "error": { "status": 502, "code": "upstream_error", "message": "无法连接上游服务", "requestId": "…" } }`，浏览器显式接受 HTML 时可见错误页。连接失败为 502、等待响应头超时为 504；上游实际返回的 HTTP 错误保留其状态和内容。

### 修改代理规则

编辑 `shared/config.js`。默认不缓存新规则，只有可公开共享的下载路由才设置 `cache: true`。修改后执行 `npm run check` 并重新发布各平台：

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
- ✅ 30 天平均延迟与可用率（需 KV 历史数据）

## 📝 API 响应格式

### `/health/json` 响应示例

```json
{
  "status": "degraded",
  "timestamp": "2026-07-01T06:00:00.000Z",
  "version": "1.5.3",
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
      "total": 23,
      "healthy": 22,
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
