import { describe, expect, it } from 'vitest';
import { validateByokUpstreamUrl } from '@gateway-core/index';
import { createGatewayApp } from '../server/gateway';

describe('Phase 3 — EdgeOne SSRF 防护与 Hono OpenAI 兼容网关集成测试', () => {
  it('1. BYOK 边缘代理 SSRF 防护：放行白名单 HTTPS 厂商，硬拦截内网/元数据/非法域', () => {
    expect(validateByokUpstreamUrl('https://api.deepseek.com/v1').ok).toBe(true);
    expect(validateByokUpstreamUrl('https://api.siliconflow.cn/v1/').normalizedUrl).toBe(
      'https://api.siliconflow.cn/v1',
    );

    expect(validateByokUpstreamUrl('http://api.deepseek.com/v1').ok).toBe(false);
    expect(validateByokUpstreamUrl('https://127.0.0.1:11434/v1').ok).toBe(false);
    expect(validateByokUpstreamUrl('https://169.254.169.254/latest/meta-data').ok).toBe(
      false,
    );
    expect(validateByokUpstreamUrl('https://evil.example.org/v1').ok).toBe(false);
  });

  it('2. Hono 网关 GET /health 与 GET /v1/models 返回 OpenAI 兼容模型列表', async () => {
    const { app } = createGatewayApp({ fastMode: true });

    const healthRes = await app.request('/health');
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { status: string; models: string[] };
    expect(healthJson.status).toBe('ok');
    expect(healthJson.models).toContain('smart-chat');

    const modelsRes = await app.request('/v1/models');
    expect(modelsRes.status).toBe(200);
    const modelsJson = (await modelsRes.json()) as {
      object: string;
      data: Array<{ id: string }>;
    };
    expect(modelsJson.object).toBe('list');
    expect(modelsJson.data.some((m) => m.id === 'smart-chat')).toBe(true);
  });

  it('3. Hono 网关 POST /v1/chat/completions 支持非流式 JSON 与标准 401 鉴权拦截', async () => {
    const { app } = createGatewayApp({ fastMode: true });

    const unauth = await app.request('/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'smart-chat',
        messages: [{ role: 'user', content: 'hi' }],
      }),
    });
    expect(unauth.status).toBe(401);

    const okRes = await app.request('/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer sk-gw-demo-cs01a8f2',
      },
      body: JSON.stringify({
        model: 'smart-chat',
        messages: [{ role: 'user', content: '测试 Hono 统一网关' }],
      }),
    });
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as {
      object: string;
      choices: Array<{ message: { content: string } }>;
    };
    expect(body.object).toBe('chat.completion');
    expect(body.choices[0].message.content).toContain('LLM Ops Gateway');
  });

  it('4. Hono 网关 stream: true 返回标准 OpenAI SSE 分片与 [DONE] 终止帧', async () => {
    const { app } = createGatewayApp({ fastMode: true });

    const res = await app.request('/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer sk-gw-demo-cs01a8f2',
      },
      body: JSON.stringify({
        model: 'smart-chat',
        stream: true,
        messages: [{ role: 'user', content: '测试流式 SSE 输出' }],
      }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const text = await res.text();
    expect(text).toContain('chat.completion.chunk');
    expect(text).toContain('data: [DONE]');
  });

  it('5. Hono 网关可通过 /admin/providers/:id/fault 注入故障并验证 Fallback 切换', async () => {
    const { app } = createGatewayApp({ fastMode: true });

    const patchRes = await app.request('/admin/providers/prov-deepseek/fault', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fault: 'RATE_LIMIT_429' }),
    });
    expect(patchRes.status).toBe(200);

    const chatRes = await app.request('/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer sk-gw-demo-cs01a8f2',
      },
      body: JSON.stringify({
        model: 'smart-chat',
        messages: [{ role: 'user', content: '触发主模型 429 容灾测试' }],
      }),
    });
    expect(chatRes.status).toBe(200);
    const json = (await chatRes.json()) as {
      x_gateway?: { fallbackUsed: boolean; providerId: string };
    };
    expect(json.x_gateway?.fallbackUsed).toBe(true);
    expect(json.x_gateway?.providerId).toBe('prov-qwen');
  });
});
