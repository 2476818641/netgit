// Only controlled strings and a server-generated UUID are interpolated here.
export function renderError(status, message, id) {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${status} · NetGit</title><link rel="stylesheet" href="/assets/home.css"></head>
<body><main class="container"><h1>${status} · ${message}</h1>
<p>请检查地址，或稍后重试。反馈问题时可提供下方请求编号。</p>
<p>请求编号：<code>${id}</code></p><p><a href="/">返回首页</a> · <a href="/health">查看服务状态</a></p>
</main></body></html>`;
}
