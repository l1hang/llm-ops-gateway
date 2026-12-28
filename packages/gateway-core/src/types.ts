// OpenAI 兼容统一网关与可观测核心类型定义（纯 TS，零运行环境绑定）

export type GatewayRunMode = 'sandbox' | 'byok' | 'local';

export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface OpenAIChatRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
  /** 可选：演练控制台透传，标准 HTTP 调用从 Authorization Bearer 解析 */
  virtualKey?: string;
}

export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated?: boolean;
}

export interface OpenAIChatResponse {
  id: string;
  object: 'chat.completion';
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: 'assistant';
      content: string;
    };
    finish_reason: 'stop' | 'length';
  }>;
  usage: TokenUsage;
  /** 网关扩展观测元数据（兼容客户端可安全忽略） */
  x_gateway?: {
    traceId: string;
    providerId: string;
    providerModel: string;
    fallbackUsed: boolean;
    cacheHit: boolean;
    costCny: number;
    ttftMs: number;
    totalLatencyMs: number;
  };
}

export interface OpenAIErrorBody {
  error: {
    message: string;
    type:
      | 'authentication_error'
      | 'permission_error'
      | 'rate_limit_error'
      | 'insufficient_quota'
      | 'security_policy_error'
      | 'upstream_error'
      | 'invalid_request_error';
    code: string;
    trace_id?: string;
  };
}

export type PiiActionMode = 'OFF' | 'AUDIT_ONLY' | 'MASK' | 'BLOCK';

export type PiiFindingType =
  | 'PHONE'
  | 'ID_CARD'
  | 'EMAIL'
  | 'BANK_CARD'
  | 'API_KEY'
  | 'PROMPT_INJECTION';

export interface PiiFinding {
  type: PiiFindingType;
  label: string;
  matchedMasked: string;
  replacement: string;
  severity: 'medium' | 'high';
}

export interface VirtualKeyConfig {
  id: string;
  name: string;
  department: string;
  /** 完整虚拟 Key（演示环境使用脱敏占位符 sk-gw-demo-xxxx） */
  key: string;
  enabled: boolean;
  allowedModels: string[];
  dailyBudgetCny: number;
  usedBudgetCny: number;
  rpmLimit: number;
  maxTokensPerRequest: number;
  piiMode: PiiActionMode;
  createdAt: string;
}

export type CircuitStatus = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerState {
  status: CircuitStatus;
  consecutiveFailures: number;
  failureThreshold: number;
  cooldownMs: number;
  openedAt: number | null;
  lastError?: string;
}

export type FaultInjectionType =
  | 'NONE'
  | 'RATE_LIMIT_429'
  | 'SERVER_ERROR_503'
  | 'TIMEOUT_504'
  | 'HIGH_LATENCY';

export interface UpstreamProvider {
  id: string;
  name: string;
  vendor: string;
  adapter: 'openai-compatible' | 'anthropic';
  baseUrl: string;
  model: string;
  /** 输入单价：元 / 1K Tokens */
  inputPricePer1kCny: number;
  /** 输出单价：元 / 1K Tokens */
  outputPricePer1kCny: number;
  timeoutMs: number;
  enabled: boolean;
  faultInjection: FaultInjectionType;
  circuitBreaker: CircuitBreakerState;
}

export interface RoutePolicy {
  /** 业务侧请求的逻辑模型别名，如 smart-chat / deepseek-chat */
  alias: string;
  description: string;
  /** 按优先级排序的上游 Provider ID 列表 */
  providerChain: string[];
  enableCache: boolean;
}

export type SpanStatus = 'ok' | 'warn' | 'error' | 'skipped';

export interface TraceSpan {
  id: string;
  name: string;
  label: string;
  category: 'auth' | 'security' | 'quota' | 'cache' | 'upstream' | 'billing';
  startOffsetMs: number;
  durationMs: number;
  status: SpanStatus;
  detail: string;
  ttftMs?: number;
  statusCode?: number;
}

export interface TraceRecord {
  id: string;
  timestamp: number;
  mode: GatewayRunMode;
  virtualKeyId: string;
  department: string;
  maskedKey: string;
  requestedModel: string;
  resolvedProviderId?: string;
  resolvedModel?: string;
  statusCode: number;
  statusText: string;
  fallbackUsed: boolean;
  cacheHit: boolean;
  piiAction: PiiActionMode;
  piiFindings: PiiFinding[];
  promptPreviewMasked: string;
  responsePreview: string;
  ttftMs: number;
  totalLatencyMs: number;
  usage: TokenUsage;
  costCny: number;
  savedCostCny: number;
  spans: TraceSpan[];
  errorCode?: string;
  errorMessage?: string;
}

export interface UpstreamCallInput {
  provider: UpstreamProvider;
  messages: ChatMessage[];
  temperature: number;
  maxTokens: number;
  now: number;
}

export interface UpstreamCallSuccess {
  ok: true;
  content: string;
  usage: TokenUsage;
  ttftMs: number;
  totalMs: number;
  statusCode: 200;
}

export interface UpstreamCallFailure {
  ok: false;
  statusCode: number;
  code: string;
  message: string;
  latencyMs: number;
  retryable: boolean;
}

export type UpstreamCallResult = UpstreamCallSuccess | UpstreamCallFailure;

export type UpstreamExecutor = (
  input: UpstreamCallInput,
) => Promise<UpstreamCallResult>;

export interface GatewayExecutionResult {
  httpStatus: number;
  body: OpenAIChatResponse | OpenAIErrorBody;
  trace: TraceRecord;
}

export interface GatewayStateSnapshot {
  version: string;
  virtualKeys: VirtualKeyConfig[];
  providers: UpstreamProvider[];
  routes: RoutePolicy[];
  traces: TraceRecord[];
}
