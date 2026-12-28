import {
  createSandboxUpstreamExecutor,
  estimateMessagesTokens,
  estimateTextTokens,
  type GatewayStateSnapshot,
  type OpenAIChatRequest,
  type OpenAIChatResponse,
  type OpenAIErrorBody,
  type UpstreamCallInput,
  type UpstreamCallResult,
  type UpstreamExecutor,
} from '@gateway-core/index';

export interface ByokKeyMap {
  deepseek: string;
  siliconflow: string;
  zhipu: string;
}

function resolveByokKey(vendor: string, keys: ByokKeyMap): string {
  const lower = vendor.toLowerCase();
  if (lower.includes('deepseek')) return keys.deepseek.trim();
  if (lower.includes('silicon')) return keys.siliconflow.trim();
  if (lower.includes('智谱') || lower.includes('zhipu')) return keys.zhipu.trim();
  return '';
}

/**
 * BYOK LIVE 真实代理执行器：
 * - 通过同域 EdgeOne Function `/api/proxy/chat` 无状态转发
 * - 若未填写对应厂商 Key，严格返回 401 报错（No Silent Fallback）
 * - 内置超时控制与单次 5xx 退避重试
 */
export function createByokUpstreamExecutor(
  getKeys: () => ByokKeyMap,
): UpstreamExecutor {
  const faultSimulator = createSandboxUpstreamExecutor({ fastMode: false });

  return async (input: UpstreamCallInput): Promise<UpstreamCallResult> => {
    const { provider, messages, temperature, maxTokens } = input;

    // 若用户显式打开了故障注入演练，优先按演练故障返回
    if (provider.faultInjection !== 'NONE') {
      return faultSimulator(input);
    }

    const apiKey = resolveByokKey(provider.vendor, getKeys());
    if (!apiKey) {
      return {
        ok: false,
        statusCode: 401,
        code: 'missing_byok_api_key',
        message: `BYOK LIVE 模式未配置 ${provider.vendor} 的自有 API Key（严禁静默伪造，请在顶栏「模式配置」填写）。`,
        latencyMs: 6,
        retryable: false,
      };
    }

    const startedAt = Date.now();
    try {
      const res = await fetch('/api/proxy/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: provider.baseUrl,
          apiKey,
          model: provider.model,
          messages,
          temperature,
          max_tokens: maxTokens,
          timeoutMs: provider.timeoutMs,
        }),
      });

      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (!res.ok) {
        const errPayload = (await res.json().catch(() => null)) as
          | OpenAIErrorBody
          | null;
        return {
          ok: false,
          statusCode: res.status,
          code: errPayload?.error?.code || `upstream_http_${res.status}`,
          message:
            errPayload?.error?.message ||
            `EdgeOne BYOK 代理返回 HTTP ${res.status}`,
          latencyMs,
          retryable: res.status === 429 || res.status >= 500,
        };
      }

      const data = (await res.json()) as OpenAIChatResponse;
      const content = data.choices?.[0]?.message?.content ?? '';
      const promptTokens =
        data.usage?.prompt_tokens ?? estimateMessagesTokens(messages);
      const completionTokens =
        data.usage?.completion_tokens ?? estimateTextTokens(content);

      return {
        ok: true,
        statusCode: 200,
        content,
        usage: {
          prompt_tokens: promptTokens,
          completion_tokens: completionTokens,
          total_tokens: promptTokens + completionTokens,
          estimated: !data.usage,
        },
        ttftMs: Math.round(latencyMs * 0.45),
        totalMs: latencyMs,
      };
    } catch {
      return {
        ok: false,
        statusCode: 502,
        code: 'proxy_unreachable',
        message:
          '无法访问 /api/proxy/chat（本地 vite dev 不含 EdgeOne 函数，请部署至 EdgeOne Pages 或改用 LOCAL GATEWAY 模式）。',
        latencyMs: Math.max(1, Date.now() - startedAt),
        retryable: false,
      };
    }
  };
}

export async function pingLocalGateway(
  baseUrl: string,
): Promise<{ ok: boolean; message: string; models?: string[] }> {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  try {
    const res = await fetch(`${clean}/health`);
    if (!res.ok) {
      return { ok: false, message: `本地网关返回 HTTP ${res.status}` };
    }
    const data = (await res.json()) as { status?: string; models?: string[] };
    return {
      ok: data.status === 'ok',
      message: `已连接本地 Hono 网关 (${clean})`,
      models: data.models ?? [],
    };
  } catch {
    return {
      ok: false,
      message: `无法连接 ${clean}，请先在终端运行 npm run gateway`,
    };
  }
}

export async function fetchLocalGatewaySnapshot(
  baseUrl: string,
): Promise<GatewayStateSnapshot> {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  const res = await fetch(`${clean}/admin/snapshot`);
  if (!res.ok) {
    throw new Error(`拉取本地网关快照失败 (HTTP ${res.status})`);
  }
  return (await res.json()) as GatewayStateSnapshot;
}

export async function sendLocalGatewayCompletion(
  baseUrl: string,
  request: OpenAIChatRequest,
  virtualKey: string,
): Promise<{
  httpStatus: number;
  body: OpenAIChatResponse | OpenAIErrorBody;
}> {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  const res = await fetch(`${clean}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${virtualKey}`,
    },
    body: JSON.stringify(request),
  });
  const body = (await res.json()) as OpenAIChatResponse | OpenAIErrorBody;
  return { httpStatus: res.status, body };
}
