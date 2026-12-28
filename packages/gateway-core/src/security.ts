/**
 * 公网 BYOK 边缘代理允许访问的受控 AI 厂商域名白名单（防 SSRF 内网探测）
 */
export const ALLOWED_BYOK_HOSTS = new Set<string>([
  'api.deepseek.com',
  'api.siliconflow.cn',
  'dashscope.aliyuncs.com',
  'open.bigmodel.cn',
  'api.moonshot.cn',
  'ark.cn-beijing.volces.com',
  'api.openai.com',
  'openrouter.ai',
]);

const PRIVATE_HOST_REGEX =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.|0\.0\.0\.0|\[::1\]|.*\.local$)/i;

export interface UrlValidationResult {
  ok: boolean;
  normalizedUrl?: string;
  reason?: string;
}

/**
 * 校验公网 BYOK 代理目标地址：
 * 1. 仅允许 HTTPS 协议
 * 2. 拒绝内网 IP、localhost、云元数据地址（169.254.169.254）
 * 3. 仅放行受控主流 AI 厂商白名单域名
 */
export function validateByokUpstreamUrl(rawUrl: string): UrlValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: '目标 baseUrl 不是合法 URL。' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: '公网 BYOK 代理仅允许 HTTPS 上游地址。' };
  }

  const host = parsed.hostname.toLowerCase();
  if (PRIVATE_HOST_REGEX.test(host)) {
    return {
      ok: false,
      reason: '安全拦截（SSRF 防护）：禁止访问本地或内网地址，内网模型请使用 LOCAL GATEWAY 模式。',
    };
  }

  if (!ALLOWED_BYOK_HOSTS.has(host)) {
    return {
      ok: false,
      reason: `域名 ${host} 不在公网 BYOK 白名单内（自定义内网地址请改用 LOCAL GATEWAY 本地 Hono 网关）。`,
    };
  }

  return {
    ok: true,
    normalizedUrl: parsed.toString().replace(/\/+$/, ''),
  };
}
