import type { ChatMessage, TokenUsage, UpstreamProvider } from './types';

/**
 * 确定性中英文混合 Token 估算器（零外部 WASM 依赖，保证浏览器/边缘端毫秒级可用）
 * - 中文字符约 1.35 Token / 字
 * - ASCII 英文/数字约 0.28 Token / 字符
 */
export function estimateTextTokens(text: string): number {
  if (!text) return 0;
  let cjkCount = 0;
  let otherCount = 0;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0x4e00 && code <= 0x9fff) {
      cjkCount += 1;
    } else {
      otherCount += 1;
    }
  }
  return Math.max(1, Math.ceil(cjkCount * 1.35 + otherCount * 0.28));
}

export function estimateMessagesTokens(messages: ChatMessage[]): number {
  let total = 6;
  for (const m of messages) {
    total += 4 + estimateTextTokens(m.content);
  }
  return total;
}

/**
 * 按上游单价精确核算人民币费用（保留 6 位小数）
 */
export function calculateCostCny(
  usage: TokenUsage,
  provider: Pick<UpstreamProvider, 'inputPricePer1kCny' | 'outputPricePer1kCny'>,
): number {
  const inputCost = (usage.prompt_tokens / 1000) * provider.inputPricePer1kCny;
  const outputCost = (usage.completion_tokens / 1000) * provider.outputPricePer1kCny;
  return Number((inputCost + outputCost).toFixed(6));
}

export function maskVirtualKey(key: string): string {
  if (key.length <= 12) return `${key.slice(0, 4)}***`;
  return `${key.slice(0, 9)}...${key.slice(-4)}`;
}
