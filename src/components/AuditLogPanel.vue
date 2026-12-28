<script setup lang="ts">
import { computed, ref } from 'vue';
import { Download, Eye, ShieldAlert, ShieldCheck } from 'lucide-vue-next';
import {
  escapeCsvCell,
  type PiiActionMode,
  type PiiFindingType,
} from '@gateway-core/index';
import { useGatewayStore } from '@/stores/gatewayStore';

const store = useGatewayStore();

const filterSeverity = ref<'ALL' | 'high' | 'medium'>('ALL');
const filterType = ref<'ALL' | PiiFindingType>('ALL');
const filterAction = ref<'ALL' | PiiActionMode>('ALL');
const isRunningDrill = ref(false);

interface AuditRow {
  rowId: string;
  traceId: string;
  timestamp: number;
  department: string;
  maskedKey: string;
  action: PiiActionMode;
  statusCode: number;
  type: PiiFindingType;
  label: string;
  severity: 'medium' | 'high';
  matchedMasked: string;
  replacement: string;
}

const allAuditRows = computed<AuditRow[]>(() => {
  const rows: AuditRow[] = [];
  for (const tr of store.snapshot.traces) {
    tr.piiFindings.forEach((f, idx) => {
      rows.push({
        rowId: `${tr.id}-${idx}`,
        traceId: tr.id,
        timestamp: tr.timestamp,
        department: tr.department,
        maskedKey: tr.maskedKey,
        action: tr.piiAction,
        statusCode: tr.statusCode,
        type: f.type,
        label: f.label,
        severity: f.severity,
        matchedMasked: f.matchedMasked,
        replacement: f.replacement,
      });
    });
  }
  return rows;
});

const filteredRows = computed(() =>
  allAuditRows.value.filter((row) => {
    if (filterSeverity.value !== 'ALL' && row.severity !== filterSeverity.value)
      return false;
    if (filterType.value !== 'ALL' && row.type !== filterType.value) return false;
    if (filterAction.value !== 'ALL' && row.action !== filterAction.value)
      return false;
    return true;
  }),
);

const highCount = computed(
  () => allAuditRows.value.filter((r) => r.severity === 'high').length,
);
const blockedCount = computed(
  () => allAuditRows.value.filter((r) => r.statusCode === 400).length,
);
const maskedCount = computed(
  () => allAuditRows.value.filter((r) => r.action === 'MASK').length,
);

async function handleRunDrill() {
  isRunningDrill.value = true;
  try {
    await store.runSecurityComplianceDrill();
  } finally {
    isRunningDrill.value = false;
  }
}

function downloadBlob(content: string, mime: string, filename: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportJson() {
  downloadBlob(
    JSON.stringify(filteredRows.value, null, 2),
    'application/json',
    `pii-audit-log-${new Date().toISOString().slice(0, 10)}.json`,
  );
}

function exportCsv() {
  const headers = [
    'TraceID',
    '时间',
    '部门',
    '脱敏Key',
    '风险类型',
    '风险等级',
    '脱敏命中片段',
    '替换占位符',
    '处置策略',
    'HTTP状态码',
  ];
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...filteredRows.value.map((r) =>
      [
        r.traceId,
        new Date(r.timestamp).toISOString(),
        r.department,
        r.maskedKey,
        r.label,
        r.severity.toUpperCase(),
        r.matchedMasked,
        r.replacement,
        r.action,
        r.statusCode,
      ]
        .map(escapeCsvCell)
        .join(','),
    ),
  ];
  // UTF-8 BOM 确保 Excel 打开中文无乱码
  downloadBlob(
    `\uFEFF${lines.join('\n')}`,
    'text/csv;charset=utf-8',
    `pii-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
  );
}
</script>

<template>
  <div class="space-y-5">
    <!-- Summary Strip -->
    <section class="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
      <div class="panel-card rounded-xl p-4">
        <div class="text-xs text-[var(--text-muted)]">累计合规检出项</div>
        <div class="font-mono-num mt-2 text-2xl font-bold">
          {{ allAuditRows.length }}
        </div>
        <div class="mt-1 text-[11px] text-rose-400">
          高危（身份证/银行卡/密钥/注入）：{{ highCount }}
        </div>
      </div>
      <div class="panel-card rounded-xl p-4">
        <div class="text-xs text-[var(--text-muted)]">已自动脱敏放行（MASK）</div>
        <div class="font-mono-num mt-2 text-2xl font-bold text-amber-400">
          {{ maskedCount }}
        </div>
        <div class="mt-1 text-[11px] text-[var(--text-muted)]">
          原始隐私均在网关内存剥离，未发往上游
        </div>
      </div>
      <div class="panel-card rounded-xl p-4">
        <div class="text-xs text-[var(--text-muted)]">已硬阻断拦截（BLOCK）</div>
        <div class="font-mono-num mt-2 text-2xl font-bold text-rose-400">
          {{ blockedCount }}
        </div>
        <div class="mt-1 text-[11px] text-[var(--text-muted)]">
          直接返回 HTTP 400 pii_policy_blocked
        </div>
      </div>
    </section>

    <!-- Controls & Table -->
    <section class="panel-card overflow-hidden rounded-xl">
      <div
        class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3"
      >
        <div class="flex flex-wrap items-center gap-2">
          <select
            v-model="filterSeverity"
            class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">全部风险等级</option>
            <option value="high">高危 (HIGH)</option>
            <option value="medium">中危 (MEDIUM)</option>
          </select>

          <select
            v-model="filterType"
            class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">全部规则类型</option>
            <option value="PHONE">手机号</option>
            <option value="ID_CARD">身份证号</option>
            <option value="EMAIL">电子邮箱</option>
            <option value="BANK_CARD">银行卡号</option>
            <option value="API_KEY">疑似 API 密钥</option>
            <option value="PROMPT_INJECTION">Prompt 注入</option>
          </select>

          <select
            v-model="filterAction"
            class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">全部处置动作</option>
            <option value="MASK">MASK（脱敏放行）</option>
            <option value="BLOCK">BLOCK（硬阻断）</option>
            <option value="AUDIT_ONLY">AUDIT_ONLY（仅审计）</option>
          </select>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            :disabled="isRunningDrill"
            class="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-400 hover:bg-amber-500/25 disabled:opacity-50"
            @click="handleRunDrill"
          >
            <ShieldAlert class="h-3.5 w-3.5" />
            {{ isRunningDrill ? '扫描中...' : '一键安全合规压测' }}
          </button>
          <button
            type="button"
            class="subtle-box inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs hover:border-cyan-500"
            @click="exportCsv"
          >
            <Download class="h-3.5 w-3.5" />
            导出 CSV
          </button>
          <button
            type="button"
            class="subtle-box inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs hover:border-cyan-500"
            @click="exportJson"
          >
            <Download class="h-3.5 w-3.5" />
            导出 JSON
          </button>
        </div>
      </div>

      <div
        v-if="filteredRows.length === 0"
        class="flex flex-col items-center justify-center py-14 text-center"
      >
        <ShieldCheck class="h-8 w-8 text-emerald-500" />
        <p class="mt-2 text-xs text-[var(--text-muted)]">
          当前筛选条件下暂无安全审计命中记录，可点击右上角「一键安全合规压测」立即生成脱敏演练样本。
        </p>
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full min-w-[780px] text-left text-xs">
          <thead class="subtle-box text-[11px] text-[var(--text-muted)]">
            <tr>
              <th class="px-4 py-2.5">Trace ID</th>
              <th class="px-4 py-2.5">部门 / 虚拟 Key</th>
              <th class="px-4 py-2.5">命中规则 / 等级</th>
              <th class="px-4 py-2.5">脱敏片段 → 替换</th>
              <th class="px-4 py-2.5">处置动作</th>
              <th class="px-4 py-2.5">溯源</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border-subtle)]">
            <tr v-for="row in filteredRows" :key="row.rowId">
              <td class="px-4 py-3 font-mono-num text-cyan-500">
                {{ row.traceId }}
              </td>
              <td class="px-4 py-3">
                <div class="font-medium">{{ row.department }}</div>
                <div class="font-mono-num text-[10px] text-[var(--text-muted)]">
                  {{ row.maskedKey }}
                </div>
              </td>
              <td class="px-4 py-3">
                <span class="font-semibold">{{ row.label }}</span>
                <span
                  class="ml-1.5 rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                  :class="
                    row.severity === 'high'
                      ? 'bg-rose-500/15 text-rose-400'
                      : 'bg-amber-500/15 text-amber-400'
                  "
                >
                  {{ row.severity.toUpperCase() }}
                </span>
              </td>
              <td class="px-4 py-3 font-mono-num text-[11px]">
                <span class="text-rose-400">{{ row.matchedMasked }}</span>
                <span class="mx-1.5 text-[var(--text-muted)]">→</span>
                <span class="text-emerald-400">{{ row.replacement }}</span>
              </td>
              <td class="px-4 py-3 font-mono-num">
                <span
                  class="rounded px-2 py-0.5 text-[10px] font-semibold"
                  :class="
                    row.statusCode === 400
                      ? 'bg-rose-500/15 text-rose-400'
                      : 'bg-amber-500/15 text-amber-400'
                  "
                >
                  {{ row.action }} ({{ row.statusCode }})
                </span>
              </td>
              <td class="px-4 py-3">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 text-cyan-500 hover:underline"
                  @click="store.openTrace(row.traceId)"
                >
                  <Eye class="h-3.5 w-3.5" />
                  瀑布流
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
