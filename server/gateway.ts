import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import { fileURLToPath } from 'node:url';
import {
  GatewayEngine,
  createInitialGatewaySnapshot,
  createSandboxUpstreamExecutor,
  type FaultInjectionType,
  type OpenAIChatRequest,
  type OpenAIChatResponse,
  type UpstreamCallInput,
  type UpstreamCallResult,
} from '../packages/gateway-core/src/index';

/**
 * 本地完整网关上游执行器：
 * - 若 provider 注入了故障，仍按故障注入演练逻辑执行
 * - 若设置了环境变量中的真实厂商 Key，发起真实 OpenAI 兼容 HTTP 请求
 * - 否则在本地沙盒演练模式下走同源沙盒执行器（显式标注，不静默造假）
 */
function createLocalNodeExecutor() {
  const sandboxFallback = createSandboxUpstreamExecutor({ fastMode: false });

  const resolveEnvKey = (vendor: string): string | undefined => {
    const v = vendor.toLowerCase();
    if (v.includes('deepseek')) return process.env.DEEPSEEK_API_KEY;
    if (v.includes('silicon')) return process.env.SILICONFLOW_API_KEY;
    return process.env.OPENAI_COMPAT_API_KEY;
  };

  return async (input: UpstreamCallInput): Promise<UpstreamCallResult> => {
    const { provider, messages, temperature, maxTokens } = input;
    if (provider.faultInjection !== 'NONE') {
      return sandboxFallback(input);
    }

    const apiKey = resolveEnvKey(provider.vendor);
    if (!apiKey) {
      if (process.env.GATEWAY_STRICT_LIVE === 'true') {
        return {
          ok: false,
          statusCode: 401,
          code: 'missing_upstream_api_key',
          message: `严格真实模式已开启，但环境变量未配置 ${provider.vendor} 的真实 API Key。`,
          latencyMs: 5,
          retryable: false,
        };
      }
      return sandboxFallback(input);
    }

    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), provider.timeoutMs);

    try {
      const endpoint = `${provider.baseUrl.replace(/\/+$/, '')}/chat/completions`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: provider.model,
          messages,
          temperature,
          max_tokens: maxTokens,
          stream: false,
        }),
        signal: controller.signal,
      });

      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          ok: false,
          statusCode: res.status,
          code: `upstream_http_${res.status}`,
          message: `上游 ${provider.model} 返回 HTTP ${res.status}: ${errText.slice(0, 160)}`,
          latencyMs,
          retryable: res.status === 429 || res.status >= 500,
        };
      }

      const data = (await res.json()) as OpenAIChatResponse;
      const content = data.choices?.[0]?.message?.content ?? '';
      return {
        ok: true,
        statusCode: 200,
        content,
        usage: data.usage ?? {
          prompt_tokens: 0,
          completion_tokens: 0,
          total_tokens: 0,
          estimated: true,
        },
        ttftMs: Math.round(latencyMs * 0.45),
        totalMs: latencyMs,
      };
    } catch (err) {
      const latencyMs = Math.max(1, Date.now() - startedAt);
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        statusCode: isAbort ? 504 : 502,
        code: isAbort ? 'upstream_timeout' : 'upstream_network_error',
        message: isAbort
          ? `上游 ${provider.model} 超时 (${provider.timeoutMs}ms)`
          : `连接上游 ${provider.model} 失败`,
        latencyMs,
        retryable: true,
      };
    } finally {
      clearTimeout(timer);
    }
  };
}

export function createGatewayApp(options: { fastMode?: boolean } = {}) {
  const app = new Hono();
  const engine = new GatewayEngine(createInitialGatewaySnapshot(), {
    mode: 'local',
    executor: options.fastMode
      ? createSandboxUpstreamExecutor({ fastMode: true })
      : createLocalNodeExecutor(),
  });

  app.use('*', cors());

  app.get('/health', (c) =>
    c.json({
      status: 'ok',
      service: 'llm-ops-gateway',
      mode: 'local',
      models: engine.listModels().map((m) => m.id),
      timestamp: Date.now(),
    }),
  );

  // OpenAI 兼容模型列表
  app.get('/v1/models', (c) =>
    c.json({
      object: 'list',
      data: engine.listModels(),
    }),
  );

  // OpenAI 兼容对话补全（支持非流式 JSON 与 stream: true SSE 透传）
  app.post('/v1/chat/completions', async (c) => {
    const authHeader = c.req.header('authorization') ?? '';
    const bearerKey = authHeader.replace(/^Bearer\s+/i, '').trim();

    let payload: OpenAIChatRequest;
    try {
      payload = (await c.req.json()) as OpenAIChatRequest;
    } catch {
      return c.json(
        {
          error: {
            message: '请求体不是合法的 JSON。',
            type: 'invalid_request_error',
            code: 'invalid_json',
          },
        },
        400,
      );
    }

    const result = await engine.handleChatCompletion(payload, bearerKey);

    if (result.httpStatus !== 200 || !payload.stream) {
      return c.json(result.body, result.httpStatus as 200);
    }

    // 标准 OpenAI SSE 流式分片输出
    const chatRes = result.body as OpenAIChatResponse;
    const fullText = chatRes.choices[0]?.message?.content ?? '';
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      start(controller) {
        const chunkSize = 18;
        for (let i = 0; i < fullText.length; i += chunkSize) {
          const piece = fullText.slice(i, i + chunkSize);
          const frame = {
            id: chatRes.id,
            object: 'chat.completion.chunk',
            created: chatRes.created,
            model: chatRes.model,
            choices: [
              {
                index: 0,
                delta: i === 0 ? { role: 'assistant', content: piece } : { content: piece },
                finish_reason: null,
              },
            ],
          };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(frame)}\n\n`));
        }

        const endFrame = {
          id: chatRes.id,
          object: 'chat.completion.chunk',
          created: chatRes.created,
          model: chatRes.model,
          choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
          usage: chatRes.usage,
        };
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(endFrame)}\n\n`));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  });

  // 管理控制台同步端点
  app.get('/admin/snapshot', (c) => c.json(engine.getSnapshot()));

  app.patch('/admin/providers/:id/fault', async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json().catch(() => ({}))) as {
      fault?: FaultInjectionType;
    };
    const prov = engine.getProviders().find((p) => p.id === id);
    if (!prov || !body.fault) {
      return c.json({ error: 'provider_or_fault_invalid' }, 400);
    }
    prov.faultInjection = body.fault;
    return c.json({ ok: true, provider: prov });
  });

  app.post('/admin/reset', (c) => {
    const fresh = createInitialGatewaySnapshot();
    const freshEngine = new GatewayEngine(fresh, {
      mode: 'local',
      executor: createLocalNodeExecutor(),
    });
    engine.getVirtualKeys().splice(0, engine.getVirtualKeys().length, ...freshEngine.getVirtualKeys());
    engine.getProviders().splice(0, engine.getProviders().length, ...freshEngine.getProviders());
    engine.getTraces().splice(0, engine.getTraces().length, ...freshEngine.getTraces());
    engine.clearCache();
    return c.json({ ok: true, snapshot: engine.getSnapshot() });
  });

  return { app, engine };
}

const isMainEntry =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isMainEntry) {
  const port = Number(process.env.GATEWAY_PORT || 8787);
  const { app } = createGatewayApp();
  console.log(
    `[LLM Ops Gateway] 本地 Hono 统一网关已启动：http://localhost:${port}`,
  );
  console.log(
    `  • OpenAI 兼容接口：POST http://localhost:${port}/v1/chat/completions`,
  );
  console.log(`  • 健康检查：       GET  http://localhost:${port}/health`);
  serve({ fetch: app.fetch, port });
}
