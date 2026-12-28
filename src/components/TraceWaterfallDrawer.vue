<script setup lang="ts">
import { computed } from 'vue';
import { X, ShieldAlert, AlertTriangle, CheckCircle2, Clock } from 'lucide-vue-next';
import type { TraceRecord, TraceSpan } from '@gateway-core/index';

const props = defineProps<{
  trace: TraceRecord | null;
}>();

const emit = defineEmits<{
  close: [];
}>();

const totalMs = computed(() => Math.max(1, props.trace?.totalLatencyMs ?? 1));

function barStyle(span: TraceSpan) {
  const leftPct = Math.min(96, (span.startOffsetMs / totalMs.value) * 100);
  const widthPct = Math.max(2.5, (span.durationMs / totalMs.value) * 100);
  return {
    left: `${leftPct}%`,
    width: `${Math.min(100 - leftPct, widthPct)}%`,
  };
}

function spanColorClass(span: TraceSpan): string {
  if (span.status === 'error') return 'bg-rose-500';
  if (span.status === 'warn') return 'bg-amber-500';
  if (span.status === 'skipped') return 'bg-slate-500/60';
  if (span.category === 'upstream') return 'bg-emerald-500';
  return 'bg-cyan-500';
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="trace"
      class="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
      @click.self="emit('close')"
    >
      <aside
        class="panel-card flex h-full w-full max-w-2xl flex-col overflow-hidden shadow-2xl safe-top safe-bottom"
      >
        <!-- Drawer Header -->
        <header
          class="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4"
        >
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono-num text-sm font-bold text-cyan-500">
                {{ trace.id }}
              </span>
              <span
                class="rounded px-2 py-0.5 font-mono-num text-[11px] font-semibold"
                :class="
                  trace.statusCode === 200
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-rose-500/15 text-rose-400'
                "
              >
                {{ trace.statusText }}
              </span>
              <span
                v-if="trace.fallbackUsed"
                class="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-400"
              >
                Fallback 容灾接管
              </span>
              <span
                v-if="trace.cacheHit"
                class="rounded bg-cyan-500/15 px-2 py-0.5 text-[11px] font-medium text-cyan-400"
              >
                Cache 命中
              </span>
            </div>
            <p class="mt-1.5 text-xs text-[var(--text-muted)]">
              {{ trace.department }} ({{ trace.maskedKey }}) · 逻辑路由
              <span class="font-mono-num text-[var(--text-secondary)]">{{
                trace.requestedModel
              }}</span>
              <template v-if="trace.resolvedModel">
                → 实际模型
                <span class="font-mono-num text-[var(--text-secondary)]">{{
                  trace.resolvedModel
                }}</span>
              </template>
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            aria-label="关闭瀑布流抽屉"
            @click="emit('close')"
          >
            <X class="h-5 w-5" />
          </button>
        </header>

        <!-- Body -->
        <div class="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <!-- Summary strip -->
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="subtle-box rounded-lg p-3">
              <div class="text-[11px] text-[var(--text-muted)]">总耗时</div>
              <div class="font-mono-num mt-1 text-base font-bold">
                {{ trace.totalLatencyMs }} ms
              </div>
            </div>
            <div class="subtle-box rounded-lg p-3">
              <div class="text-[11px] text-[var(--text-muted)]">TTFT 首字</div>
              <div class="font-mono-num mt-1 text-base font-bold text-cyan-500">
                {{ trace.ttftMs > 0 ? `${trace.ttftMs} ms` : '—' }}
              </div>
            </div>
            <div class="subtle-box rounded-lg p-3">
              <div class="text-[11px] text-[var(--text-muted)]">总 Tokens</div>
              <div class="font-mono-num mt-1 text-base font-bold">
                {{ trace.usage.total_tokens }}
              </div>
            </div>
            <div class="subtle-box rounded-lg p-3">
              <div class="text-[11px] text-[var(--text-muted)]">本次费用</div>
              <div class="font-mono-num mt-1 text-base font-bold text-emerald-500">
                ¥{{ trace.costCny.toFixed(5) }}
              </div>
            </div>
          </div>

          <!-- Waterfall Timeline -->
          <section>
            <div class="mb-2.5 flex items-center justify-between">
              <h3 class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Clock class="h-3.5 w-3.5 text-cyan-500" />
                全链路阶段耗时瀑布流（Waterfall）
              </h3>
              <span class="font-mono-num text-[11px] text-[var(--text-muted)]">
                0ms → {{ totalMs }}ms
              </span>
            </div>

            <div class="subtle-box divide-y divide-[var(--border-subtle)] rounded-xl">
              <div
                v-for="span in trace.spans"
                :key="span.id"
                class="space-y-1.5 px-3.5 py-2.5"
              >
                <div class="flex items-center justify-between gap-2 text-xs">
                  <div class="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      v-if="span.status === 'ok'"
                      class="h-3.5 w-3.5 shrink-0 text-emerald-500"
                    />
                    <AlertTriangle
                      v-else-if="span.status === 'warn'"
                      class="h-3.5 w-3.5 shrink-0 text-amber-500"
                    />
                    <ShieldAlert
                      v-else-if="span.status === 'error'"
                      class="h-3.5 w-3.5 shrink-0 text-rose-500"
                    />
                    <span
                      v-else
                      class="inline-block h-2 w-2 shrink-0 rounded-full bg-slate-500"
                    />
                    <span class="truncate font-mono-num font-medium">
                      {{ span.name }}
                    </span>
                    <span class="hidden truncate text-[var(--text-muted)] sm:inline">
                      {{ span.label }}
                    </span>
                  </div>
                  <span class="font-mono-num shrink-0 text-[11px] text-[var(--text-secondary)]">
                    +{{ span.startOffsetMs }}ms · <strong>{{ span.durationMs }}ms</strong>
                  </span>
                </div>

                <!-- Timeline Bar -->
                <div class="relative h-2.5 w-full overflow-hidden rounded bg-slate-500/15">
                  <div
                    class="absolute top-0 h-full rounded transition-all"
                    :class="spanColorClass(span)"
                    :style="barStyle(span)"
                  />
                </div>

                <p class="text-[11px] text-[var(--text-muted)]">
                  {{ span.detail }}
                </p>
              </div>
            </div>
          </section>

          <!-- PII Findings -->
          <section v-if="trace.piiFindings.length > 0">
            <h3 class="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-500">
              PII / 安全审计命中项（策略：{{ trace.piiAction }}）
            </h3>
            <div class="space-y-2">
              <div
                v-for="(item, idx) in trace.piiFindings"
                :key="idx"
                class="subtle-box flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs"
              >
                <div>
                  <span class="font-semibold text-amber-400">{{ item.label }}</span>
                  <span class="ml-2 font-mono-num text-[var(--text-muted)]">
                    {{ item.matchedMasked }}
                  </span>
                </div>
                <span class="rounded bg-emerald-500/15 px-2 py-0.5 font-mono-num text-[11px] text-emerald-400">
                  → {{ item.replacement }}
                </span>
              </div>
            </div>
          </section>

          <!-- Masked Prompt & Response Preview -->
          <section class="grid gap-3 sm:grid-cols-2">
            <div class="subtle-box rounded-xl p-3.5">
              <div class="text-[11px] font-semibold text-[var(--text-muted)]">
                脱敏后请求摘要
              </div>
              <p class="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text-secondary)]">
                {{ trace.promptPreviewMasked || '（无文本输入）' }}
              </p>
            </div>
            <div class="subtle-box rounded-xl p-3.5">
              <div class="text-[11px] font-semibold text-[var(--text-muted)]">
                网关返回摘要
              </div>
              <p class="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text-secondary)]">
                {{ trace.responsePreview }}
              </p>
            </div>
          </section>
        </div>
      </aside>
    </div>
  </Teleport>
</template>
