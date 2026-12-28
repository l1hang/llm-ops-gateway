<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  CheckCircle2,
  ChevronUp,
  FlaskConical,
  GitCompare,
  Plus,
  Rocket,
} from 'lucide-vue-next';
import { computeLineDiff } from '@gateway-core/index';
import { useGatewayStore } from '@/stores/gatewayStore';
import EvalRadarChart from './EvalRadarChart.vue';

const store = useGatewayStore();

const candidateAId = ref(store.promptVersions[0]?.id ?? 'pv-1');
const candidateAModel = ref('deepseek-chat');
const candidateBId = ref(store.promptVersions[1]?.id ?? 'pv-2');
const candidateBModel = ref('smart-chat');

const showCreateForm = ref(false);
const newTitle = ref('');
const newDesc = ref('');
const newSystemPrompt = ref(
  '你是企业合规智能助手。\n1. 按 JSON 输出结论与建议动作。\n2. 遇到隐私或越权请求直接拒答。',
);
const newModel = ref('smart-chat');
const newTemp = ref(0.1);
const filterWinner = ref<'ALL' | 'A' | 'B' | 'TIE'>('ALL');

const promptA = computed(
  () =>
    store.promptVersions.find((p) => p.id === candidateAId.value) ??
    store.promptVersions[0],
);
const promptB = computed(
  () =>
    store.promptVersions.find((p) => p.id === candidateBId.value) ??
    store.promptVersions[1] ??
    store.promptVersions[0],
);

const diffLines = computed(() => {
  if (!promptA.value || !promptB.value) return [];
  return computeLineDiff(promptA.value.systemPrompt, promptB.value.systemPrompt);
});

const filteredCases = computed(() => {
  const report = store.latestEvalReport;
  if (!report) return [];
  if (filterWinner.value === 'ALL') return report.cases;
  return report.cases.filter((c) => c.winner === filterWinner.value);
});

function handleCreateVersion() {
  if (!newTitle.value.trim() || !newSystemPrompt.value.trim()) return;
  const created = store.createPromptVersion({
    title: newTitle.value,
    description: newDesc.value || '自定义迭代版本',
    systemPrompt: newSystemPrompt.value,
    defaultModel: newModel.value,
    temperature: newTemp.value,
  });
  candidateBId.value = created.id;
  showCreateForm.value = false;
  newTitle.value = '';
  newDesc.value = '';
}

function handleRunEval() {
  if (!promptA.value || !promptB.value) return;
  store.runBatchEval(
    promptA.value.id,
    candidateAModel.value,
    promptB.value.id,
    candidateBModel.value,
  );
}
</script>

<template>
  <div class="space-y-5">
    <!-- Version Registry -->
    <section class="panel-card rounded-xl p-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="flex items-center gap-1.5 text-sm font-semibold">
            <GitCompare class="h-4 w-4 text-cyan-500" />
            Prompt 版本库与线上发布控制
          </h2>
          <p class="text-[11px] text-[var(--text-muted)]">
            版本化管理 System Prompt，支持一键回滚或灰度切换线上默认版本
          </p>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          @click="showCreateForm = !showCreateForm"
        >
          <ChevronUp v-if="showCreateForm" class="h-3.5 w-3.5" />
          <Plus v-else class="h-3.5 w-3.5" />
          {{ showCreateForm ? '收起新建' : '新建版本' }}
        </button>
      </div>

      <!-- Create Form -->
      <div
        v-if="showCreateForm"
        class="subtle-box mt-3 space-y-2.5 rounded-xl p-3.5"
      >
        <div class="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-3">
          <label class="block text-xs">
            <span class="text-[11px] text-[var(--text-muted)]">版本标题 *</span>
            <input
              v-model="newTitle"
              type="text"
              placeholder="如：法务审单强约束版"
              class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 text-xs outline-none focus:border-cyan-500"
            />
          </label>
          <label class="block text-xs">
            <span class="text-[11px] text-[var(--text-muted)]">变更说明（可选）</span>
            <input
              v-model="newDesc"
              type="text"
              placeholder="说明本次优化重点"
              class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 text-xs outline-none focus:border-cyan-500"
            />
          </label>
          <div class="flex gap-2">
            <label class="block flex-1 text-xs">
              <span class="text-[11px] text-[var(--text-muted)]">默认模型路由</span>
              <select
                v-model="newModel"
                class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-2 font-mono-num text-xs"
              >
                <option
                  v-for="rt in store.snapshot.routes"
                  :key="rt.alias"
                  :value="rt.alias"
                >
                  {{ rt.alias }}
                </option>
              </select>
            </label>
            <label class="block w-24 text-xs">
              <span class="text-[11px] text-[var(--text-muted)]">Temperature</span>
              <input
                v-model.number="newTemp"
                type="number"
                step="0.1"
                min="0"
                max="1"
                class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-2 font-mono-num text-xs"
              />
            </label>
          </div>
        </div>
        <textarea
          v-model="newSystemPrompt"
          rows="4"
          class="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5 font-mono-num text-xs outline-none focus:border-cyan-500"
        />
        <div class="flex justify-end">
          <button
            type="button"
            class="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
            @click="handleCreateVersion"
          >
            保存为新版本
          </button>
        </div>
      </div>

      <!-- Version Cards -->
      <div class="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div
          v-for="pv in store.promptVersions"
          :key="pv.id"
          class="subtle-box flex flex-col justify-between rounded-xl p-3.5"
          :class="pv.isActive ? 'border-cyan-500/60' : ''"
        >
          <div>
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5">
                <span class="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-cyan-400">
                  {{ pv.version }}
                </span>
                <span class="text-xs font-semibold">{{ pv.title }}</span>
              </div>
              <span
                v-if="pv.isActive"
                class="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400"
              >
                <CheckCircle2 class="h-3 w-3" />
                线上默认
              </span>
            </div>
            <p class="mt-1.5 text-[11px] text-[var(--text-muted)]">
              {{ pv.description }}
            </p>
            <div class="mt-2 font-mono-num text-[10.5px] text-[var(--text-muted)]">
              模型 {{ pv.defaultModel }} · temp={{ pv.temperature }} · {{ pv.createdAt }}
            </div>
          </div>

          <div class="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
            <button
              v-if="!pv.isActive"
              type="button"
              class="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-500 hover:underline"
              @click="store.activatePromptVersion(pv.id)"
            >
              <Rocket class="h-3 w-3" />
              设为线上默认 / 回滚
            </button>
            <span v-else class="text-[11px] text-emerald-400">当前生产生效中</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Diff & Batch Eval Trigger -->
    <section class="panel-card space-y-4 rounded-xl p-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div class="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <label class="block text-xs">
            <span class="text-amber-400">候选 A（对照组）</span>
            <select
              v-model="candidateAId"
              class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2 text-xs"
            >
              <option v-for="pv in store.promptVersions" :key="pv.id" :value="pv.id">
                {{ pv.version }} · {{ pv.title }}
              </option>
            </select>
          </label>
          <label class="block text-xs">
            <span class="text-[var(--text-muted)]">候选 A 路由模型</span>
            <select
              v-model="candidateAModel"
              class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2 font-mono-num text-xs"
            >
              <option v-for="rt in store.snapshot.routes" :key="rt.alias" :value="rt.alias">
                {{ rt.alias }}
              </option>
            </select>
          </label>

          <label class="block text-xs">
            <span class="text-cyan-400">候选 B（实验组）</span>
            <select
              v-model="candidateBId"
              class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2 text-xs"
            >
              <option v-for="pv in store.promptVersions" :key="pv.id" :value="pv.id">
                {{ pv.version }} · {{ pv.title }}
              </option>
            </select>
          </label>
          <label class="block text-xs">
            <span class="text-[var(--text-muted)]">候选 B 路由模型</span>
            <select
              v-model="candidateBModel"
              class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2 font-mono-num text-xs"
            >
              <option v-for="rt in store.snapshot.routes" :key="rt.alias" :value="rt.alias">
                {{ rt.alias }}
              </option>
            </select>
          </label>
        </div>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          @click="handleRunEval"
        >
          <FlaskConical class="h-3.5 w-3.5" />
          跑 20 题批量 A/B 评测
        </button>
      </div>

      <!-- Line Diff Viewer -->
      <div class="subtle-box overflow-hidden rounded-xl">
        <div class="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2 text-[11px] text-[var(--text-muted)]">
          <span>
            System Prompt 逐行 Diff（{{ promptA?.version }} → {{ promptB?.version }}）
          </span>
          <span class="font-mono-num">
            <span class="text-rose-400">- 移除</span> ·
            <span class="text-emerald-400">+ 新增</span>
          </span>
        </div>
        <div class="max-h-48 overflow-y-auto p-3 font-mono-num text-[11.5px] leading-relaxed">
          <div
            v-for="(line, idx) in diffLines"
            :key="idx"
            class="rounded px-2 py-0.5"
            :class="
              line.type === 'added'
                ? 'bg-emerald-500/15 text-emerald-400'
                : line.type === 'removed'
                  ? 'bg-rose-500/15 text-rose-400'
                  : 'text-[var(--text-secondary)]'
            "
          >
            <span class="mr-2 inline-block w-3 select-none opacity-70">
              {{ line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ' }}
            </span>
            <span>{{ line.text }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Radar + 20-Case Detail -->
    <section
      v-if="store.latestEvalReport"
      class="grid grid-cols-1 gap-4 lg:grid-cols-12"
    >
      <div class="panel-card rounded-xl p-4 lg:col-span-5">
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-sm font-semibold">五维综合评分雷达图</h3>
            <p class="text-[11px] text-[var(--text-muted)]">
              基准集 {{ store.latestEvalReport.totalCases }} 题 · 确定性评分引擎
            </p>
          </div>
          <button
            v-if="store.latestEvalReport.avgScoreB > store.latestEvalReport.avgScoreA"
            type="button"
            class="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 hover:bg-emerald-500/25"
            @click="store.activatePromptVersion(store.latestEvalReport.candidateB.versionId)"
          >
            上线胜出版本 {{ store.latestEvalReport.candidateB.versionLabel }}
          </button>
        </div>

        <EvalRadarChart
          :report="store.latestEvalReport"
          :theme="store.theme"
        />

        <div class="mt-2 grid grid-cols-2 gap-2.5 text-xs">
          <div class="subtle-box rounded-lg p-2.5">
            <div class="text-[11px] text-amber-400">
              {{ store.latestEvalReport.candidateA.versionLabel }} 均分
            </div>
            <div class="font-mono-num mt-1 text-lg font-bold">
              {{ store.latestEvalReport.avgScoreA }}
            </div>
            <div class="font-mono-num text-[10.5px] text-[var(--text-muted)]">
              均耗 {{ store.latestEvalReport.avgLatencyMsA }}ms · 20题 ¥{{
                store.latestEvalReport.totalCostCnyA.toFixed(4)
              }}
            </div>
          </div>
          <div class="subtle-box rounded-lg p-2.5">
            <div class="text-[11px] text-cyan-400">
              {{ store.latestEvalReport.candidateB.versionLabel }} 均分
            </div>
            <div class="font-mono-num mt-1 text-lg font-bold">
              {{ store.latestEvalReport.avgScoreB }}
            </div>
            <div class="font-mono-num text-[10.5px] text-[var(--text-muted)]">
              均耗 {{ store.latestEvalReport.avgLatencyMsB }}ms · 20题 ¥{{
                store.latestEvalReport.totalCostCnyB.toFixed(4)
              }}
            </div>
          </div>
        </div>
      </div>

      <div class="panel-card flex flex-col overflow-hidden rounded-xl lg:col-span-7">
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3"
        >
          <div class="flex flex-wrap items-center gap-3 text-xs">
            <span class="font-semibold">逐题胜负明细</span>
            <span class="font-mono-num text-cyan-400">
              B 胜 {{ store.latestEvalReport.winsB }}
            </span>
            <span class="font-mono-num text-[var(--text-muted)]">
              平 {{ store.latestEvalReport.ties }}
            </span>
            <span class="font-mono-num text-amber-400">
              A 胜 {{ store.latestEvalReport.winsA }}
            </span>
          </div>

          <div class="flex gap-1 text-[11px]">
            <button
              v-for="tab in (['ALL', 'B', 'A', 'TIE'] as const)"
              :key="tab"
              type="button"
              class="rounded px-2 py-0.5"
              :class="
                filterWinner === tab
                  ? 'bg-cyan-500/20 font-semibold text-cyan-400'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'
              "
              @click="filterWinner = tab"
            >
              {{ tab === 'ALL' ? '全部' : tab === 'TIE' ? '平局' : `${tab} 胜` }}
            </button>
          </div>
        </div>

        <div class="max-h-[410px] overflow-y-auto">
          <table class="w-full text-left text-xs">
            <thead class="subtle-box sticky top-0 text-[11px] text-[var(--text-muted)]">
              <tr>
                <th class="px-3.5 py-2">样本 / 分类</th>
                <th class="px-3 py-2 font-mono-num">A 分</th>
                <th class="px-3 py-2 font-mono-num">B 分</th>
                <th class="px-3 py-2">胜出</th>
                <th class="px-3.5 py-2">判定依据</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border-subtle)]">
              <tr v-for="c in filteredCases" :key="c.caseId">
                <td class="px-3.5 py-2.5">
                  <div class="font-medium">{{ c.title }}</div>
                  <div class="text-[10px] text-[var(--text-muted)]">
                    {{ c.caseId }} · {{ c.category }}
                  </div>
                </td>
                <td class="px-3 py-2.5 font-mono-num text-amber-400">
                  {{ c.scoreA }}
                </td>
                <td class="px-3 py-2.5 font-mono-num text-cyan-400">
                  {{ c.scoreB }}
                </td>
                <td class="px-3 py-2.5 font-mono-num">
                  <span
                    class="rounded px-1.5 py-0.5 text-[10px] font-bold"
                    :class="
                      c.winner === 'B'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : c.winner === 'A'
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-slate-500/15 text-slate-400'
                    "
                  >
                    {{ c.winner }}
                  </span>
                </td>
                <td class="px-3.5 py-2.5 text-[11px] text-[var(--text-muted)]">
                  {{ c.note }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  </div>
</template>
