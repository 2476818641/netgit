// Keep this module independent of the DOM: the static builder uses the same
// normalization as the interactive form. The server still enforces allowlists.
export function buildProxyUrl(origin, prefix, rule, input) {
  const value = input.trim();
  if (!value) throw new Error('请输入资源地址，或填入示例。');
  if (/[\s\\]/.test(value)) throw new Error('地址不能含空格、换行或反斜杠。');
  const absolute = /^https?:\/\//i.test(value);
  if (!absolute && (/^[a-z][\w+.-]*:/i.test(value) || value.startsWith('//'))) {
    throw new Error('请输入 HTTP(S) 链接或资源路径。');
  }
  let suffix;
  if (rule.type === 'url') {
    const url = parse(absolute ? value : `https://${value}`);
    if (!rule.allowedDomains.some(d => url.hostname === d || url.hostname.endsWith(`.${d}`))) {
      throw new Error('当前服务不支持该域名，请检查所选服务。');
    }
    suffix = url.href.replace(/^https:\/\//, '');
  } else if (absolute) {
    const url = parse(value);
    const target = rule.type === 'host' && !/^https?:\/\//i.test(rule.target) ? `https://${rule.target}` : rule.target;
    if (!url.href.startsWith(`${target}/`)) throw new Error(`请输入以 ${target}/ 开头的链接，或只填资源路径。`);
    suffix = url.href.slice(target.length + 1);
  } else {
    suffix = value.replace(/^\//, '');
  }
  const result = new URL(origin + prefix + suffix);
  if (!result.pathname.startsWith(prefix)) throw new Error('路径超出了当前服务范围。');
  return result.href;
}

function parse(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('无法识别链接，请检查地址格式。'); }
  if (url.username || url.password) throw new Error('请勿在链接中包含用户名或密码。');
  return url;
}
