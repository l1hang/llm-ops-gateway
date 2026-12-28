/**
 * EdgeOne Pages 边缘无状态 BYOK LLM 代理函数（零跨目录依赖，完全自包含）
 * - 零落盘、零日志打印任何用户 API Key
 * - 强制 HTTPS + 白名单域名 + 内网 IP 拦截（防 SSRF）
 * - 单实例滑动窗口限流 + 上游超时熔断 + 真实错误透传（No Silent Fallback）
 */

interface EdgeRequestContext {
  request: Request;
}

const ALLOWED_BYOK_HOSTS = new Set<string>([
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

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 40;
const ipHits = new Map<string, { count: number; resetAt: number }>();

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-store',
};

function jsonResponse(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function validateByokUpstreamUrl(rawUrl: string): {
  ok: boolean;
  normalizedUrl?: string;
  reason?: string;
} {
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
      reason: '安全拦截（SSRF 防护）：禁止访问本地或内网地址。',
    };
  }

  if (!ALLOWED_BYOK_HOSTS.has(host)) {
    return {
      ok: false,
      reason: `域名 ${host} 不在公网 BYOK 白名单内。`,
    };
  }

  return {
    ok: true,
    normalizedUrl: parsed.toString().replace(/\/+$/, ''),
  };
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return false;
  }
  entry.count += 1;
  return true;
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(
  context: EdgeRequestContext,
): Promise<Response> {
  const { request } = context;
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('cf-connecting-ip') ||
    'unknown';

  if (!checkRateLimit(clientIp)) {
    return jsonResponse(429, {
      error: {
        code: 'proxy_rate_limited',
        message: '边缘代理触发保护限流（40 req/min），请稍后重试。',
      },
    });
  }

  let body: {
    baseUrl?: string;
    apiKey?: string;
    model?: string;
    messages?: Array<{ role: string; content: string }>;
    temperature?: number;
    max_tokens?: number;
    timeoutMs?: number;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse(400, {
      error: { code: 'invalid_json', message: '请求体不是合法 JSON。' },
    });
  }

  if (
    !body.baseUrl ||
    !body.apiKey ||
    !body.model ||
    !Array.isArray(body.messages)
  ) {
    return jsonResponse(400, {
      error: {
        code: 'missing_required_fields',
        message: '缺少 baseUrl、apiKey、model 或 messages 必填字段。',
      },
    });
  }

  const urlCheck = validateByokUpstreamUrl(body.baseUrl);
  if (!urlCheck.ok || !urlCheck.normalizedUrl) {
    return jsonResponse(403, {
      error: {
        code: 'upstream_host_forbidden',
        message: urlCheck.reason ?? '目标上游地址不允许访问。',
      },
    });
  }

  const endpoint = urlCheck.normalizedUrl.endsWith('/chat/completions')
    ? urlCheck.normalizedUrl
    : `${urlCheck.normalizedUrl}/chat/completions`;

  const timeoutMs = Math.min(
    25_000,
    Math.max(2_000, Number(body.timeoutMs) || 12_000),
  );
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstreamRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${body.apiKey}`,
      },
      body: JSON.stringify({
        model: body.model,
        messages: body.messages,
        temperature: body.temperature ?? 0.2,
        max_tokens: body.max_tokens ?? 1024,
        stream: false,
      }),
      signal: controller.signal,
    });

    const text = await upstreamRes.text();
    return new Response(text, {
      status: upstreamRes.status,
      headers: {
        'Content-Type':
          upstreamRes.headers.get('content-type') ||
          'application/json; charset=utf-8',
        ...CORS_HEADERS,
      },
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return jsonResponse(isAbort ? 504 : 502, {
      error: {
        code: isAbort ? 'upstream_timeout' : 'upstream_network_error',
        message: isAbort
          ? `上游模型响应超过 ${timeoutMs}ms 已触发超时熔断。`
          : '无法连接目标上游模型服务，请检查网络或厂商状态。',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}
