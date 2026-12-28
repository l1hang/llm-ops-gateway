import type { CircuitBreakerState } from './types';

/**
 * 判断熔断器当前是否允许放行请求
 * - CLOSED: 放行
 * - OPEN: 若未过冷却期则拒绝；若已过冷却期则自动流转至 HALF_OPEN 放行探测
 * - HALF_OPEN: 放行探测
 */
export function evaluateCircuitBreaker(
  breaker: CircuitBreakerState,
  now: number,
): { allowed: boolean; transitionedToHalfOpen: boolean } {
  if (breaker.status === 'CLOSED') {
    return { allowed: true, transitionedToHalfOpen: false };
  }

  if (breaker.status === 'OPEN') {
    const openedAt = breaker.openedAt ?? 0;
    if (now - openedAt >= breaker.cooldownMs) {
      breaker.status = 'HALF_OPEN';
      return { allowed: true, transitionedToHalfOpen: true };
    }
    return { allowed: false, transitionedToHalfOpen: false };
  }

  return { allowed: true, transitionedToHalfOpen: false };
}

/**
 * 上游调用成功时重置熔断器为 CLOSED
 */
export function recordCircuitSuccess(breaker: CircuitBreakerState): void {
  breaker.status = 'CLOSED';
  breaker.consecutiveFailures = 0;
  breaker.openedAt = null;
  breaker.lastError = undefined;
}

/**
 * 上游调用失败时递增失败计数，达到阈值或处于 HALF_OPEN 探测失败时立即跳闸 OPEN
 */
export function recordCircuitFailure(
  breaker: CircuitBreakerState,
  now: number,
  errorText: string,
): { trippedToOpen: boolean } {
  breaker.consecutiveFailures += 1;
  breaker.lastError = errorText;

  if (
    breaker.status === 'HALF_OPEN' ||
    breaker.consecutiveFailures >= breaker.failureThreshold
  ) {
    breaker.status = 'OPEN';
    breaker.openedAt = now;
    return { trippedToOpen: true };
  }

  return { trippedToOpen: false };
}
