import {
  evaluateCircuitBreaker,
  recordCircuitFailure,
  recordCircuitSuccess,
} from './circuitBreaker';
import { scanAndGuardMessages } from './pii';
import {
  calculateCostCny,
  estimateMessagesTokens,
  estimateTextTokens,
  maskVirtualKey,
} from './pricing';
import type {
  GatewayExecutionResult,
  GatewayRunMode,
  GatewayStateSnapshot,
  OpenAIChatRequest,
  OpenAIChatResponse,
  OpenAIErrorBody,
  RoutePolicy,
  TraceRecord,
  TraceSpan,
  UpstreamCallInput,
  UpstreamCallResult,
  UpstreamExecutor,
  UpstreamProvider,
  VirtualKeyConfig,
} from './types';

interface CacheEntry {
  content: string;
  providerId: string;
  providerModel: string;
  originalCostCny: number;
  createdAt: number;
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(16).slice(2, 8);
  const ts = Date.now().toString(16).slice(-4);
  return `${prefix}_${ts}${rand}`;
}

/**
 * 内置确定性沙盒上游仿真器（用于 SANDBOX DEMO 免登录全链路演练）
 * - 支持显式故障注入：RATE_LIMIT_429 / SERVER_ERROR_503 / TIMEOUT_504 / HIGH_LATENCY
 * - 严格按注入配置返回真实错误码，绝不静默伪造成功
 */
export const createSandboxUpstreamExecutor = (
  options: { fastMode?: boolean } = {},
): UpstreamExecutor => {
  const scale = options.fastMode ? 0.01 : 1;

  return async (input: UpstreamCallInput): Promise<UpstreamCallResult> => {
    const { provider, messages } = input;
    const fault = provider.faultInjection;

    const sleep = (ms: number) =>
      scale <= 0.02
        ? Promise.resolve()
        : new Promise<void>((resolve) => setTimeout(resolve, Math.round(ms * scale)));

    if (fault === 'RATE_LIMIT_429') {
      const latencyMs = 240;
      await sleep(latencyMs);
      return {
        ok: false,
        statusCode: 429,
        code: 'upstream_rate_limit',
        message: `[故障注入] 上游 ${provider.model} 返回 HTTP 429 Too Many Requests`,
        latencyMs,
        retryable: true,
      };
    }

    if (fault === 'SERVER_ERROR_503') {
      const latencyMs = 310;
      await sleep(latencyMs);
      return {
        ok: false,
        statusCode: 503,
        code: 'upstream_unavailable',
        message: `[故障注入] 上游 ${provider.model} 服务不可用 (HTTP 503)`,
        latencyMs,
        retryable: true,
      };
    }

    if (fault === 'TIMEOUT_504') {
      const latencyMs = Math.min(provider.timeoutMs, 1200);
      await sleep(latencyMs);
      return {
        ok: false,
        statusCode: 504,
        code: 'upstream_timeout',
        message: `[故障注入] 上游 ${provider.model} 首字响应超时 (${latencyMs}ms)`,
        latencyMs,
        retryable: true,
      };
    }

    const baseTtft = provider.id.includes('deepseek')
      ? 280
      : provider.id.includes('qwen')
        ? 340
        : 410;
    const ttftMs = fault === 'HIGH_LATENCY' ? baseTtft + 950 : baseTtft;
    const streamMs = fault === 'HIGH_LATENCY' ? 880 : 460;
    const totalMs = ttftMs + streamMs;

    await sleep(totalMs);

    const lastUserMsg =
      [...messages].reverse().find((m) => m.role === 'user')?.content ?? '（空输入）';
    const content = [
      `【${provider.vendor} · ${provider.model} 响应】`,
      `已通过 LLM Ops Gateway 统一协议完成安全校验与路由调度。`,
      `请求摘要：「${lastUserMsg.slice(0, 64)}${lastUserMsg.length > 64 ? '…' : ''}」`,
      `建议处理：已完成意图识别与合规检查，可直接接入下游业务工单流。`,
    ].join('\n');

    const promptTokens = estimateMessagesTokens(messages);
    const completionTokens = estimateTextTokens(content);

    return {
      ok: true,
      statusCode: 200,
      content,
      usage: {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: promptTokens + completionTokens,
        estimated: true,
      },
      ttftMs,
      totalMs,
    };
  };
};

export interface GatewayEngineOptions {
  mode?: GatewayRunMode;
  executor?: UpstreamExecutor;
  nowFn?: () => number;
}

/**
 * 同核多端 AI 网关引擎
 * 浏览器沙盒、EdgeOne 无状态代理与本地 Hono 服务共享同一套核心治理逻辑
 */
export class GatewayEngine {
  private virtualKeys: VirtualKeyConfig[];
  private providers: UpstreamProvider[];
  private routes: RoutePolicy[];
  private traces: TraceRecord[];
  private rpmBuckets = new Map<string, number[]>();
  private responseCache = new Map<string, CacheEntry>();
  private mode: GatewayRunMode;
  private executor: UpstreamExecutor;
  private nowFn: () => number;

  constructor(snapshot: GatewayStateSnapshot, options: GatewayEngineOptions = {}) {
    this.virtualKeys = structuredClone(snapshot.virtualKeys);
    this.providers = structuredClone(snapshot.providers);
    this.routes = structuredClone(snapshot.routes);
    this.traces = structuredClone(snapshot.traces);
    this.mode = options.mode ?? 'sandbox';
    this.executor = options.executor ?? createSandboxUpstreamExecutor();
    this.nowFn = options.nowFn ?? (() => Date.now());
  }

  public setMode(mode: GatewayRunMode, executor?: UpstreamExecutor): void {
    this.mode = mode;
    if (executor) {
      this.executor = executor;
    }
  }

  public getSnapshot(): GatewayStateSnapshot {
    return {
      version: '1.0',
      virtualKeys: structuredClone(this.virtualKeys),
      providers: structuredClone(this.providers),
      routes: structuredClone(this.routes),
      traces: structuredClone(this.traces),
    };
  }

  public getVirtualKeys(): VirtualKeyConfig[] {
    return this.virtualKeys;
  }

  public getProviders(): UpstreamProvider[] {
    return this.providers;
  }

  public getRoutes(): RoutePolicy[] {
    return this.routes;
  }

  public getTraces(): TraceRecord[] {
    return this.traces;
  }

  public listModels(): Array<{ id: string; object: 'model'; owned_by: string }> {
    return this.routes.map((r) => ({
      id: r.alias,
      object: 'model' as const,
      owned_by: 'llm-ops-gateway',
    }));
  }

  public clearCache(): void {
    this.responseCache.clear();
  }

  public async handleChatCompletion(
    request: OpenAIChatRequest,
    authBearerKey?: string,
  ): Promise<GatewayExecutionResult> {
    const now = this.nowFn();
    const traceId = generateId('trc');
    const spans: TraceSpan[] = [];
    let cursorMs = 0;

    const addSpan = (
      span: Omit<TraceSpan, 'id' | 'startOffsetMs'>,
    ): TraceSpan => {
      const full: TraceSpan = {
        ...span,
        id: generateId('spn'),
        startOffsetMs: cursorMs,
      };
      cursorMs += span.durationMs;
      spans.push(full);
      return full;
    };

    const rawKey = (authBearerKey ?? request.virtualKey ?? '').trim();
    const lastUserRaw =
      [...(request.messages ?? [])].reverse().find((m) => m.role === 'user')
        ?.content ?? '';

    const buildErrorResult = (
      httpStatus: number,
      type: OpenAIErrorBody['error']['type'],
      code: string,
      message: string,
      vKey?: VirtualKeyConfig,
      extra?: Partial<TraceRecord>,
    ): GatewayExecutionResult => {
      const trace: TraceRecord = {
        id: traceId,
        timestamp: now,
        mode: this.mode,
        virtualKeyId: vKey?.id ?? 'unknown',
        department: vKey?.department ?? '未认证来源',
        maskedKey: rawKey ? maskVirtualKey(rawKey) : 'missing-key',
        requestedModel: request.model || 'unknown',
        statusCode: httpStatus,
        statusText: `${httpStatus} ${code}`,
        fallbackUsed: extra?.fallbackUsed ?? false,
        cacheHit: false,
        piiAction: vKey?.piiMode ?? 'OFF',
        piiFindings: extra?.piiFindings ?? [],
        promptPreviewMasked:
          extra?.promptPreviewMasked ?? lastUserRaw.slice(0, 80),
        responsePreview: message,
        ttftMs: 0,
        totalLatencyMs: Math.max(1, cursorMs),
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        costCny: 0,
        savedCostCny: 0,
        spans,
        errorCode: code,
        errorMessage: message,
      };
      this.traces.unshift(trace);
      if (this.traces.length > 200) this.traces.pop();

      const body: OpenAIErrorBody = {
        error: {
          message,
          type,
          code,
          trace_id: traceId,
        },
      };
      return { httpStatus, body, trace };
    };

    // 1. 虚拟 Key 鉴权与模型白名单校验
    const vKey = this.virtualKeys.find((k) => k.key === rawKey);
    if (!vKey) {
      addSpan({
        name: 'auth.verify',
        label: '虚拟 Key 鉴权',
        category: 'auth',
        durationMs: 4,
        status: 'error',
        detail: '未提供有效的虚拟 API Key',
        statusCode: 401,
      });
      return buildErrorResult(
        401,
        'authentication_error',
        'invalid_virtual_key',
        '无效的虚拟 API Key，请在控制台确认部门凭证。',
      );
    }

    if (!vKey.enabled) {
      addSpan({
        name: 'auth.verify',
        label: '虚拟 Key 鉴权',
        category: 'auth',
        durationMs: 4,
        status: 'error',
        detail: `虚拟 Key (${vKey.department}) 已被管理员冻结`,
        statusCode: 403,
      });
      return buildErrorResult(
        403,
        'permission_error',
        'virtual_key_disabled',
        `虚拟 API Key「${vKey.name}」已被冻结，无法发起请求。`,
        vKey,
      );
    }

    if (
      vKey.allowedModels.length > 0 &&
      !vKey.allowedModels.includes(request.model)
    ) {
      addSpan({
        name: 'auth.verify',
        label: '虚拟 Key 鉴权',
        category: 'auth',
        durationMs: 5,
        status: 'error',
        detail: `模型 ${request.model} 不在该租户白名单内`,
        statusCode: 403,
      });
      return buildErrorResult(
        403,
        'permission_error',
        'model_not_allowed',
        `租户「${vKey.department}」无权调用模型 ${request.model}。`,
        vKey,
      );
    }

    addSpan({
      name: 'auth.verify',
      label: '虚拟 Key 鉴权',
      category: 'auth',
      durationMs: 5,
      status: 'ok',
      detail: `已验证 ${vKey.department} (${maskVirtualKey(vKey.key)})`,
      statusCode: 200,
    });

    if (!Array.isArray(request.messages) || request.messages.length === 0) {
      return buildErrorResult(
        400,
        'invalid_request_error',
        'empty_messages',
        'messages 不能为空数组。',
        vKey,
      );
    }

    // 2. PII 敏感信息与 Prompt 注入扫描
    const piiResult = scanAndGuardMessages(request.messages, vKey.piiMode);
    const maskedLastUser =
      [...piiResult.sanitizedMessages]
        .reverse()
        .find((m) => m.role === 'user')?.content ?? '';

    if (piiResult.blocked) {
      addSpan({
        name: 'guard.pii_scan',
        label: 'PII / 注入安全拦截',
        category: 'security',
        durationMs: 8,
        status: 'error',
        detail: `BLOCK 硬阻断：命中 ${piiResult.findings.length} 项高风险内容`,
        statusCode: 400,
      });
      return buildErrorResult(
        400,
        'security_policy_error',
        'pii_policy_blocked',
        `请求触发租户安全策略（BLOCK），已拦截 ${piiResult.findings
          .map((f) => f.label)
          .join('、')}。`,
        vKey,
        {
          piiFindings: piiResult.findings,
          promptPreviewMasked: maskedLastUser.slice(0, 80),
        },
      );
    }

    addSpan({
      name: 'guard.pii_scan',
      label: 'PII / 注入安全扫描',
      category: 'security',
      durationMs: 7,
      status: piiResult.findings.length > 0 ? 'warn' : 'ok',
      detail:
        piiResult.findings.length > 0
          ? `${vKey.piiMode} 命中 ${piiResult.findings.length} 项：${piiResult.findings
              .map((f) => f.label)
              .join('、')}`
          : `策略 ${vKey.piiMode} · 未检出敏感信息`,
    });

    // 3. RPM 滑动窗口限流 & 日预算硬熔断
    const windowStart = now - 60_000;
    const recentHits = (this.rpmBuckets.get(vKey.id) ?? []).filter(
      (t) => t > windowStart,
    );
    if (recentHits.length >= vKey.rpmLimit) {
      addSpan({
        name: 'quota.check',
        label: '限流与预算校验',
        category: 'quota',
        durationMs: 4,
        status: 'error',
        detail: `触发 RPM 滑窗限流 (${recentHits.length}/${vKey.rpmLimit} req/min)`,
        statusCode: 429,
      });
      return buildErrorResult(
        429,
        'rate_limit_error',
        'rate_limit_exceeded',
        `租户「${vKey.department}」触发每分钟限流上限 (${vKey.rpmLimit} RPM)，请稍后重试。`,
        vKey,
        {
          piiFindings: piiResult.findings,
          promptPreviewMasked: maskedLastUser.slice(0, 80),
        },
      );
    }

    if (vKey.usedBudgetCny >= vKey.dailyBudgetCny) {
      addSpan({
        name: 'quota.check',
        label: '限流与预算校验',
        category: 'quota',
        durationMs: 4,
        status: 'error',
        detail: `日预算硬熔断：已用 ¥${vKey.usedBudgetCny.toFixed(2)} / ¥${vKey.dailyBudgetCny.toFixed(2)}`,
        statusCode: 429,
      });
      return buildErrorResult(
        429,
        'insufficient_quota',
        'budget_exceeded',
        `租户「${vKey.department}」今日预算已耗尽 (¥${vKey.usedBudgetCny.toFixed(2)} / ¥${vKey.dailyBudgetCny.toFixed(2)})，网关已执行硬熔断。`,
        vKey,
        {
          piiFindings: piiResult.findings,
          promptPreviewMasked: maskedLastUser.slice(0, 80),
        },
      );
    }

    recentHits.push(now);
    this.rpmBuckets.set(vKey.id, recentHits);

    const budgetRatio =
      vKey.dailyBudgetCny > 0 ? vKey.usedBudgetCny / vKey.dailyBudgetCny : 0;
    addSpan({
      name: 'quota.check',
      label: '限流与预算校验',
      category: 'quota',
      durationMs: 4,
      status: budgetRatio >= 0.8 ? 'warn' : 'ok',
      detail: `RPM ${recentHits.length}/${vKey.rpmLimit} · 已用预算 ${(budgetRatio * 100).toFixed(1)}%`,
    });

    // 4. 查找路由策略
    const route = this.routes.find((r) => r.alias === request.model);
    if (!route || route.providerChain.length === 0) {
      return buildErrorResult(
        404,
        'invalid_request_error',
        'route_not_found',
        `未找到逻辑模型「${request.model}」对应的路由策略。`,
        vKey,
        {
          piiFindings: piiResult.findings,
          promptPreviewMasked: maskedLastUser.slice(0, 80),
        },
      );
    }

    const temperature = request.temperature ?? 0.2;
    const maxTokens = Math.min(
      request.max_tokens ?? 1024,
      vKey.maxTokensPerRequest,
    );

    // 5. 精确缓存检索（仅 temperature === 0 且路由启用缓存）
    const cacheKey = `${request.model}::${JSON.stringify(piiResult.sanitizedMessages)}`;
    if (route.enableCache && temperature === 0) {
      const cached = this.responseCache.get(cacheKey);
      if (cached) {
        addSpan({
          name: 'cache.lookup',
          label: '响应缓存检索',
          category: 'cache',
          durationMs: 5,
          status: 'ok',
          detail: `CACHE HIT · 直接复用结果，节省 ¥${cached.originalCostCny.toFixed(4)}`,
        });

        const totalLatencyMs = cursorMs;
        const response: OpenAIChatResponse = {
          id: `chatcmpl-${traceId}`,
          object: 'chat.completion',
          created: Math.floor(now / 1000),
          model: request.model,
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: cached.content },
              finish_reason: 'stop',
            },
          ],
          usage: {
            prompt_tokens: 0,
            completion_tokens: 0,
            total_tokens: 0,
          },
          x_gateway: {
            traceId,
            providerId: cached.providerId,
            providerModel: cached.providerModel,
            fallbackUsed: false,
            cacheHit: true,
            costCny: 0,
            ttftMs: totalLatencyMs,
            totalLatencyMs,
          },
        };

        const trace: TraceRecord = {
          id: traceId,
          timestamp: now,
          mode: this.mode,
          virtualKeyId: vKey.id,
          department: vKey.department,
          maskedKey: maskVirtualKey(vKey.key),
          requestedModel: request.model,
          resolvedProviderId: cached.providerId,
          resolvedModel: cached.providerModel,
          statusCode: 200,
          statusText: '200 CACHE HIT',
          fallbackUsed: false,
          cacheHit: true,
          piiAction: vKey.piiMode,
          piiFindings: piiResult.findings,
          promptPreviewMasked: maskedLastUser.slice(0, 80),
          responsePreview: cached.content,
          ttftMs: totalLatencyMs,
          totalLatencyMs,
          usage: response.usage,
          costCny: 0,
          savedCostCny: cached.originalCostCny,
          spans,
        };
        this.traces.unshift(trace);
        if (this.traces.length > 200) this.traces.pop();

        return { httpStatus: 200, body: response, trace };
      }

      addSpan({
        name: 'cache.lookup',
        label: '响应缓存检索',
        category: 'cache',
        durationMs: 4,
        status: 'skipped',
        detail: 'CACHE MISS · 继续路由至上游模型',
      });
    } else {
      addSpan({
        name: 'cache.lookup',
        label: '响应缓存检索',
        category: 'cache',
        durationMs: 2,
        status: 'skipped',
        detail:
          temperature === 0
            ? '当前路由已关闭缓存'
            : `temperature=${temperature} 跳过精确缓存`,
      });
    }

    // 6. 多模型路由与 Fallback 容灾链（含熔断器状态机）
    let attemptIndex = 0;
    let lastFailure: { statusCode: number; code: string; message: string } | null =
      null;

    for (const providerId of route.providerChain) {
      const provider = this.providers.find((p) => p.id === providerId);
      if (!provider || !provider.enabled) {
        continue;
      }

      const breakerCheck = evaluateCircuitBreaker(provider.circuitBreaker, now);
      if (!breakerCheck.allowed) {
        addSpan({
          name: `upstream.${provider.model}`,
          label: `跳过熔断节点 ${provider.model}`,
          category: 'upstream',
          durationMs: 2,
          status: 'skipped',
          detail: `熔断器 OPEN 冷却中，直接 Fallback 至下一备用上游`,
          statusCode: 503,
        });
        lastFailure = {
          statusCode: 503,
          code: 'circuit_breaker_open',
          message: `上游 ${provider.model} 处于熔断开启状态`,
        };
        attemptIndex += 1;
        continue;
      }

      const callResult = await this.executor({
        provider,
        messages: piiResult.sanitizedMessages,
        temperature,
        maxTokens,
        now,
      });

      if (callResult.ok) {
        recordCircuitSuccess(provider.circuitBreaker);
        const fallbackUsed = attemptIndex > 0;
        const costCny = calculateCostCny(callResult.usage, provider);

        addSpan({
          name: `upstream.${provider.model}`,
          label: `${fallbackUsed ? 'Fallback 接管' : '上游推理'} · ${provider.model}`,
          category: 'upstream',
          durationMs: callResult.totalMs,
          ttftMs: callResult.ttftMs,
          status: 'ok',
          statusCode: 200,
          detail: `${provider.vendor} · TTFT ${callResult.ttftMs}ms · Tokens ${callResult.usage.total_tokens}`,
        });

        // 7. 扣费落账
        vKey.usedBudgetCny = Number((vKey.usedBudgetCny + costCny).toFixed(6));
        addSpan({
          name: 'billing.commit',
          label: 'Token 核算与扣费',
          category: 'billing',
          durationMs: 3,
          status: 'ok',
          detail: `本次 ¥${costCny.toFixed(6)} · 累计 ¥${vKey.usedBudgetCny.toFixed(4)} / ¥${vKey.dailyBudgetCny}`,
        });

        if (route.enableCache && temperature === 0) {
          this.responseCache.set(cacheKey, {
            content: callResult.content,
            providerId: provider.id,
            providerModel: provider.model,
            originalCostCny: costCny,
            createdAt: now,
          });
        }

        const totalLatencyMs = cursorMs;
        const response: OpenAIChatResponse = {
          id: `chatcmpl-${traceId}`,
          object: 'chat.completion',
          created: Math.floor(now / 1000),
          model: request.model,
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: callResult.content },
              finish_reason: 'stop',
            },
          ],
          usage: callResult.usage,
          x_gateway: {
            traceId,
            providerId: provider.id,
            providerModel: provider.model,
            fallbackUsed,
            cacheHit: false,
            costCny,
            ttftMs: callResult.ttftMs,
            totalLatencyMs,
          },
        };

        const trace: TraceRecord = {
          id: traceId,
          timestamp: now,
          mode: this.mode,
          virtualKeyId: vKey.id,
          department: vKey.department,
          maskedKey: maskVirtualKey(vKey.key),
          requestedModel: request.model,
          resolvedProviderId: provider.id,
          resolvedModel: provider.model,
          statusCode: 200,
          statusText: fallbackUsed ? '200 FALLBACK OK' : '200 OK',
          fallbackUsed,
          cacheHit: false,
          piiAction: vKey.piiMode,
          piiFindings: piiResult.findings,
          promptPreviewMasked: maskedLastUser.slice(0, 80),
          responsePreview: callResult.content,
          ttftMs: callResult.ttftMs,
          totalLatencyMs,
          usage: callResult.usage,
          costCny,
          savedCostCny: 0,
          spans,
        };
        this.traces.unshift(trace);
        if (this.traces.length > 200) this.traces.pop();

        return { httpStatus: 200, body: response, trace };
      }

      // 上游调用失败：记录熔断计数并继续 Fallback（绝不静默伪造）
      const trip = recordCircuitFailure(
        provider.circuitBreaker,
        now,
        `${callResult.statusCode} ${callResult.code}`,
      );
      addSpan({
        name: `upstream.${provider.model}`,
        label: `上游失败 · ${provider.model}`,
        category: 'upstream',
        durationMs: callResult.latencyMs,
        status: 'error',
        statusCode: callResult.statusCode,
        detail: `${callResult.message}${trip.trippedToOpen ? '（已触发熔断 OPEN）' : ''}`,
      });

      lastFailure = {
        statusCode: callResult.statusCode,
        code: callResult.code,
        message: callResult.message,
      };
      attemptIndex += 1;
    }

    // 全部上游均失败：严格遵守 No Silent Fallback，如实返回错误
    const finalStatus = lastFailure?.statusCode ?? 502;
    return buildErrorResult(
      finalStatus,
      'upstream_error',
      lastFailure?.code ?? 'all_upstreams_failed',
      `路由「${request.model}」下所有上游模型均调用失败（拒绝静默伪造）：${
        lastFailure?.message ?? '无可用上游节点'
      }`,
      vKey,
      {
        fallbackUsed: attemptIndex > 1,
        piiFindings: piiResult.findings,
        promptPreviewMasked: maskedLastUser.slice(0, 80),
      },
    );
  }
}
