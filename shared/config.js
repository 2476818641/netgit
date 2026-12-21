// shared/config.js

/**
 * GitHub 用户名，用于生成指向你 GitHub 仓库的链接。
 * !! 重要 !! 请务必将其替换为您自己的 GitHub 用户名。
 */
export const GITHUB_USERNAME = "2476818641"; // 务必替换

/**
 * 你的 Netlify 部署后获得的域名。
 * 如果你未部署到 Netlify，请留空。
 */
export const NETLIFY_HOME_DOMAIN = ""; 

/**
 * 你的 Cloudflare Pages 部署后获得的域名。
 * 如果你未部署到 Cloudflare Pages，请留空。
 */
export const CF_PAGES_HOME_DOMAIN = "https://cf.liuass.eu.org"; 

/**
 * 你的 Vercel 部署后获得的域名。
 * 如果你未部署到 Vercel，请留空。
 */
export const VERCEL_HOME_DOMAIN = "https://vercel.20061021.xyz";

/**
 * 定义代理服务的规则。
 * type: 'url' - 代理路径后跟完整 URL；'path' - 代理路径映射到目标站点的路径； 'host' - 透明转发，保留头部信息。
 * examplePath: 用于生成使用示例。
 * allowedDomains: type='url' 时，允许代理的域名列表。
 */
export const proxyRules = {
  '/health': {
    type: 'health',
    format: 'human',
    description: '健康检查端点（人类可读）',
    examplePath: ''
  },
  '/health/json': {
    type: 'health',
    format: 'json',
    description: '健康检查端点（JSON格式）',
    examplePath: ''
  },
  '/ai/': {
    type: 'path',
    target: 'https://ai.zyyun.xyz',
    redirect: 'error',
    description: 'AI API 聚合代理 · ai.zyyun.xyz',
    examplePath: 'v1/chat/completions'
  },
  '/ai2/': {
    type: 'path',
    target: 'https://ai.zhongygod.com',
    redirect: 'error',
    description: 'AI API · ai.zhongygod.com',
    examplePath: 'v1/chat/completions'
  },
  '/ghproxy/': {
    type: 'url', cache: true,
    description: 'GitHub 资源代理',
    examplePath: 'https://github.com/louislam/uptime-kuma/archive/refs/tags/2.0.2.zip',
    allowedDomains: [
      'github.com', 'raw.githubusercontent.com', 'user-images.githubusercontent.com',
      'avatars.githubusercontent.com', 'objects.githubusercontent.com', 'gist.github.com',
      'github.githubassets.com', 'camo.githubusercontent.com', 'gist.githubusercontent.com'
    ]
  },
  '/gitlab/': {
    type: 'url', cache: true,
    description: 'GitLab 资源代理',
    examplePath: 'https://gitlab.com/username/project/-/archive/main/project-main.zip',
    allowedDomains: ['gitlab.com', 'gitlab.io']
  },
  '/dockerproxy/': {
    type: 'path',
    target: 'https://registry-1.docker.io',
    description: 'Docker Hub 镜像代理',
    examplePath: 'v2/'
  },
  '/gcr/': {
    type: 'path',
    target: 'https://gcr.io',
    description: 'Google Container Registry 代理',
    examplePath: 'v2/'
  },
  '/quay/': {
    type: 'path',
    target: 'https://quay.io',
    description: 'Quay.io 容器镜像代理',
    examplePath: 'v2/'
  },
  '/ghcr/': {
    type: 'path',
    target: 'https://ghcr.io',
    description: 'GitHub Container Registry 代理',
    examplePath: 'v2/'
  },
  '/npm/': {
    type: 'path', cache: true,
    target: 'https://registry.npmjs.org',
    description: 'NPM 包注册表代理',
    examplePath: 'vue'
  },
  '/pypi/': {
    type: 'path', cache: true,
    target: 'https://pypi.org',
    description: 'PyPI Python 包代理',
    examplePath: 'simple/pip/'
  },
  '/maven/': {
    type: 'path', cache: true,
    target: 'https://repo1.maven.org/maven2',
    description: 'Maven Central 仓库代理',
    examplePath: 'org/springframework/spring-core/'
  },
  '/jsdelivr/': {
    type: 'path', cache: true,
    target: 'https://cdn.jsdelivr.net',
    description: 'jsDelivr CDN 代理',
    examplePath: 'npm/vue@3/dist/vue.global.js'
  },
  '/unpkg/': {
    type: 'path', cache: true,
    target: 'https://unpkg.com',
    description: 'Unpkg CDN 代理',
    examplePath: 'vue@3/dist/vue.global.js'
  },
  '/imgur/': {
    type: 'path', cache: true,
    target: 'https://i.imgur.com',
    description: 'Imgur 图片代理',
    examplePath: 'abc123.jpg'
  },
  '/catbox/': {
    type: 'path', cache: true,
    target: 'https://files.catbox.moe',
    description: 'Catbox.moe 文件代理',
    examplePath: 'yqh1it.png'
  },
  '/ssh/': {
    type: 'host',
    target: 'subsequent-ardelle-bbttca23-472bd3ef.koyeb.app',
    description: 'Koyeb WebSSH 透明代理 (Host 模式)',
    examplePath: ' '
  },
  '/': {
    type: 'url',
    description: '通用 URL 代理（根路径）',
    examplePath: 'https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/refs/heads/master/Clash/config/ACL4SSR_Online.ini',
    allowedDomains: [
      // GitHub 相关
      'github.com', 'raw.githubusercontent.com', 'user-images.githubusercontent.com',
      'avatars.githubusercontent.com', 'objects.githubusercontent.com', 'gist.github.com',
      'github.githubassets.com', 'camo.githubusercontent.com', 'gist.githubusercontent.com',
      // GitLab
      'gitlab.com', 'gitlab.io',
      // Bitbucket
      'bitbucket.org',
      // 其他代码托管
      'gitee.com', 'coding.net',
      // CDN 资源
      'cdn.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com',
      // 图片托管
      'i.imgur.com', 'imgur.com', 'files.catbox.moe', 'i.postimg.cc',
      // 文档和资源
      'raw.githubusercontent.com'
    ]
  }
};
