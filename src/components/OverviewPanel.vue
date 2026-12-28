<script setup lang="ts">
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  GitBranch,
  RotateCcw,
  Wallet,
} from 'lucide-vue-next';
import { useGatewayStore } from '@/stores/gatewayStore';
import CostTrendChart from './CostTrendChart.vue';

const store = useGatewayStore();

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toTimeString().slice(0, 8);
}

function breakerBadgeClass(status: string): string {
  if (status === 'OPEN') return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
  if (status === 'HALF_OPEN')
    return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
  return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
}
</script>

<template>
  <div class="space-y-5">
    <!-- KPI Row -->
    <section class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      <div class="panel-card rounded-xl p-4">
        <div class="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>TTFT P95 首字延迟</span>
          <Activity class="h-4 w-4 text-cyan-500" />
        </div>
        <div class="font-mono-num mt-2.5 text-2xl font-bold">
          {{ store.metrics.ttftP95 }}
          <span class="text-xs font-normal text-[var(--text-muted)]">ms</span>
        </div>
        <div class="font-mono-num mt-2 inline-block rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-400">
          P50: {{ store.metrics.ttftP50 }}ms · 总请求 {{ store.metrics.totalRequests }}
        </div>
      </div>

      <div class="panel-card rounded-xl p-4">
        <div class="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>今日累计费用 / 总预算</span>
          <Wallet class="h-4 w-4 text-amber-500" />
        </div>
        <div class="font-mono-num mt-2.5 text-2xl font-bold">
          ¥{{ store.metrics.totalUsedBudget.toFixed(2) }}
          <span class="text-xs font-normal text-[var(--text-muted)]">
            / ¥{{ store.metrics.totalDailyBudget.toFixed(0) }}
          </span>
        </div>
        <div class="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20">
          <div
            class="h-full rounded-full transition-all"
            :class="
              store.metrics.budgetPercent >= 100
                ? 'bg-rose-500'
                : store.metrics.budgetPercent >= 80
                  ? 'bg-amber-500'
                  : 'bg-cyan-500'
            "
            :style="{ width: `${Math.min(100, store.metrics.budgetPercent)}%` }"
          />
        </div>
      </div>

      <div class="panel-card rounded-xl p-4">
        <div class="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>请求成功率 / 拦截数</span>
          <AlertOctagon class="h-4 w-4 text-emerald-500" />
        </div>
        <div class="font-mono-num mt-2.5 text-2xl font-bold text-emerald-400">
          {{ store.metrics.successRate.toFixed(1) }}%
        </div>
        <div class="font-mono-num mt-2 inline-block rounded bg-rose-500/10 px-2 py-0.5 text-[11px] text-rose-400">
          429 熔断: {{ store.metrics.budgetBlockedCount }} · PII 拦截:
          {{ store.metrics.piiBlockedCount }}
        </div>
      </div>

      <div class="panel-card rounded-xl p-4">
        <div class="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>Fallback 自动接管率</span>
          <GitBranch class="h-4 w-4 text-cyan-400" />
        </div>
        <div class="font-mono-num mt-2.5 text-2xl font-bold text-cyan-400">
          {{ store.metrics.fallbackRate.toFixed(1) }}%
        </div>
        <div class="font-mono-num mt-2 inline-block rounded bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-400">
          Cache Hit: {{ store.metrics.cacheHitRate.toFixed(1) }}% · 省 ¥{{
            store.metrics.savedCostCny.toFixed(4)
          }}
        </div>
      </div>
    </section>

    <!-- Chart + Circuit Breakers -->
    <section class="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div class="panel-card rounded-xl p-4 lg:col-span-7">
        <div class="mb-2 flex items-center justify-between">
          <div>
            <h2 class="text-sm font-semibold">各部门虚拟 Key 日预算燃尽分布</h2>
            <p class="text-[11px] text-[var(--text-muted)]">
              ≥80% 琥珀预警 · 100% 绯红触发 HTTP 429 budget_exceeded 硬熔断
            </p>
          </div>
          <button
            type="button"
            class="shrink-0 whitespace-nowrap text-xs text-cyan-500 hover:underline"
            @click="store.activeTab = 'keys'"
          >
            管理预算 →
          </button>
        </div>
        <CostTrendChart
          :virtual-keys="store.snapshot.virtualKeys"
          :theme="store.theme"
        />
      </div>

      <div class="panel-card rounded-xl p-4 lg:col-span-5">
        <div class="mb-3 flex items-center justify-between">
          <div>
            <h2 class="text-sm font-semibold">上游模型熔断器状态</h2>
            <p class="text-[11px] text-[var(--text-muted)]">
              CLOSED 合闸 · OPEN 跳闸冷却 · HALF_OPEN 探测
            </p>
          </div>
          <button
            type="button"
            class="shrink-0 whitespace-nowrap text-xs text-cyan-500 hover:underline"
            @click="store.activeTab = 'playground'"
          >
            去故障注入 →
          </button>
        </div>

        <div class="space-y-2.5">
          <div
            v-for="prov in store.snapshot.providers"
            :key="prov.id"
            class="subtle-box rounded-lg p-3"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="truncate font-mono-num text-xs font-semibold">
                  {{ prov.model }}
                </div>
                <div class="text-[11px] text-[var(--text-muted)]">
                  {{ prov.vendor }} · ¥{{ prov.inputPricePer1kCny }}/1K 入 · ¥{{
                    prov.outputPricePer1kCny
                  }}/1K 出
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <span
                  class="rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                  :class="breakerBadgeClass(prov.circuitBreaker.status)"
                >
                  {{ prov.circuitBreaker.status }}
                </span>
                <button
                  v-if="prov.circuitBreaker.status !== 'CLOSED'"
                  type="button"
                  class="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-panel)] hover:text-cyan-400"
                  title="手动复位熔断器"
                  @click="store.resetProviderBreaker(prov.id)"
                >
                  <RotateCcw class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div
              v-if="prov.faultInjection !== 'NONE'"
              class="mt-1.5 text-[11px] font-medium text-rose-400"
            >
              ⚡ 故障注入开启中：{{ prov.faultInjection }}
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Recent Traces Table -->
    <section class="panel-card overflow-hidden rounded-xl">
      <div
        class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3"
      >
        <div>
          <h2 class="text-sm font-semibold">实时全链路 Trace 列表</h2>
          <p class="text-[11px] text-[var(--text-muted)]">
            点击任意一行展开毫秒级 Waterfall 瀑布流与 PII 脱敏明细
          </p>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          @click="store.activeTab = 'playground'"
        >
          发起演练请求
          <ArrowRight class="h-3.5 w-3.5" />
        </button>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[740px] text-left text-xs">
          <thead class="subtle-box text-[11px] uppercase text-[var(--text-muted)]">
            <tr>
              <th class="px-4 py-2.5 font-medium">Trace ID / 时间</th>
              <th class="px-4 py-2.5 font-medium">部门 / 虚拟 Key</th>
              <th class="px-4 py-2.5 font-medium">路由结果</th>
              <th class="px-4 py-2.5 font-medium">PII 安全</th>
              <th class="px-4 py-2.5 font-medium">TTFT / 总耗时</th>
              <th class="px-4 py-2.5 font-medium">Token / 费用</th>
              <th class="px-4 py-2.5 font-medium">状态</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border-subtle)]">
            <tr
              v-for="tr in store.snapshot.traces.slice(0, 12)"
              :key="tr.id"
              class="cursor-pointer transition-colors hover:bg-[var(--accent-soft)]"
              @click="store.openTrace(tr.id)"
            >
              <td class="px-4 py-3 font-mono-num">
                <div class="font-semibold text-cyan-500">{{ tr.id }}</div>
                <div class="text-[10px] text-[var(--text-muted)]">
                  {{ formatTime(tr.timestamp) }}
                </div>
              </td>
              <td class="px-4 py-3">
                <div class="font-medium">{{ tr.department }}</div>
                <div class="font-mono-num text-[10px] text-[var(--text-muted)]">
                  {{ tr.maskedKey }}
                </div>
              </td>
              <td class="px-4 py-3 font-mono-num">
                <span v-if="tr.cacheHit" class="text-emerald-400">CACHE HIT</span>
                <span v-else-if="tr.fallbackUsed" class="text-amber-400">
                  fallback → {{ tr.resolvedModel }}
                </span>
                <span v-else-if="tr.resolvedModel">{{ tr.resolvedModel }}</span>
                <span v-else class="text-[var(--text-muted)]">— (前置拦截)</span>
              </td>
              <td class="px-4 py-3">
                <span
                  v-if="tr.piiFindings.length === 0"
                  class="text-emerald-400"
                >
                  PASS
                </span>
                <span
                  v-else-if="tr.statusCode === 400"
                  class="font-medium text-rose-400"
                >
                  BLOCK ({{ tr.piiFindings.length }})
                </span>
                <span v-else class="font-medium text-amber-400">
                  {{ tr.piiAction }} ({{ tr.piiFindings.length }})
                </span>
              </td>
              <td class="px-4 py-3 font-mono-num">
                {{ tr.ttftMs > 0 ? tr.ttftMs : '—' }} / {{ tr.totalLatencyMs }}ms
              </td>
              <td class="px-4 py-3 font-mono-num">
                {{ tr.usage.total_tokens }} · ¥{{ tr.costCny.toFixed(4) }}
              </td>
              <td class="px-4 py-3">
                <span
                  class="inline-block rounded px-2 py-0.5 font-mono-num text-[10px] font-semibold"
                  :class="
                    tr.statusCode === 200
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-rose-500/15 text-rose-400'
                  "
                >
                  {{ tr.statusText }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
