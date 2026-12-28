<script setup lang="ts">
import { ref } from 'vue';
import {
  Activity,
  Download,
  Flame,
  FlaskConical,
  KeyRound,
  ListTree,
  Moon,
  RotateCcw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Upload,
} from 'lucide-vue-next';
import type { GatewayRunMode } from '@gateway-core/index';
import { useGatewayStore, type ActiveTab } from '@/stores/gatewayStore';
import OverviewPanel from '@/components/OverviewPanel.vue';
import PlaygroundPanel from '@/components/PlaygroundPanel.vue';
import KeysAndRoutesPanel from '@/components/KeysAndRoutesPanel.vue';
import PromptEvalPanel from '@/components/PromptEvalPanel.vue';
import AuditLogPanel from '@/components/AuditLogPanel.vue';
import TraceWaterfallDrawer from '@/components/TraceWaterfallDrawer.vue';
import ModeConfigModal from '@/components/ModeConfigModal.vue';

const store = useGatewayStore();
const importInputRef = ref<HTMLInputElement | null>(null);
const toastMessage = ref<string | null>(null);
const modeModalOpen = ref(false);

function showToast(msg: string) {
  toastMessage.value = msg;
  setTimeout(() => {
    if (toastMessage.value === msg) toastMessage.value = null;
  }, 2800);
}

const navItems: Array<{
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: typeof Activity;
}> = [
  { id: 'overview', label: '观测总览', shortLabel: '总览', icon: Activity },
  { id: 'playground', label: '演练与故障注入', shortLabel: '演练', icon: Flame },
  { id: 'traces', label: 'Trace 瀑布流', shortLabel: 'Trace', icon: ListTree },
  { id: 'keys', label: '虚拟 Key 与路由', shortLabel: 'Key', icon: KeyRound },
  { id: 'prompts', label: 'Prompt A/B 评测', shortLabel: '评测', icon: FlaskConical },
  { id: 'audit', label: 'PII 安全审计', shortLabel: '审计', icon: ShieldAlert },
];

const modes: Array<{ id: GatewayRunMode; label: string; hint: string }> = [
  { id: 'sandbox', label: 'SANDBOX DEMO', hint: '同源沙盒免登录演练' },
  { id: 'byok', label: 'BYOK LIVE', hint: '通过 EdgeOne 无状态代理直连自有厂商 Key' },
  { id: 'local', label: 'LOCAL GATEWAY', hint: '连接本地 Hono 完整 HTTP 网关' },
];

function handleSelectMode(m: GatewayRunMode) {
  if (m === 'sandbox') {
    store.setRunMode('sandbox');
    showToast('已切换至 SANDBOX DEMO（浏览器同源沙盒模式）');
    return;
  }
  store.setRunMode(m);
  modeModalOpen.value = true;
}

function handleExportSnapshot() {
  const blob = new Blob([store.exportSnapshotJson()], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `llm-ops-gateway-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('已导出当前网关配置与观测快照 JSON');
}

function handleImportFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const res = store.importSnapshotJson(String(reader.result ?? ''));
    showToast(res.message);
  };
  reader.readAsText(file);
  (event.target as HTMLInputElement).value = '';
}

function handleResetDemo() {
  store.resetDemoData();
  showToast('已重置为初始脱敏企业演练数据');
}
</script>

<template>
  <div class="flex min-h-[100dvh] flex-col md:flex-row">
    <!-- Desktop Sidebar -->
    <aside
      class="hidden w-56 shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-3 md:sticky md:top-0 md:flex md:h-[100dvh]"
    >
      <div>
        <div class="flex items-center gap-2.5 px-2 py-2">
          <div
            class="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/15 text-cyan-400"
          >
            <ShieldCheck class="h-4 w-4" />
          </div>
          <div>
            <div class="text-sm font-bold leading-tight">LLM Ops Gateway</div>
            <div class="font-mono-num text-[10px] text-[var(--text-muted)]">
              v0.1.0 · control-plane
            </div>
          </div>
        </div>

        <nav class="mt-5 space-y-1">
          <button
            v-for="item in navItems"
            :key="item.id"
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors"
            :class="
              store.activeTab === item.id
                ? 'bg-[var(--accent-soft)] text-cyan-500'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            "
            @click="store.activeTab = item.id"
          >
            <component :is="item.icon" class="h-4 w-4" />
            <span>{{ item.label }}</span>
          </button>
        </nav>
      </div>

      <!-- Sandbox Isolation & Snapshot Card -->
      <div class="panel-card rounded-xl p-3 text-xs">
        <div class="flex items-center gap-1.5 font-semibold">
          <span class="h-2 w-2 rounded-full bg-emerald-500" />
          <span>本机沙盒已隔离</span>
        </div>
        <p class="mt-1 text-[10.5px] leading-relaxed text-[var(--text-muted)]">
          演练数据仅保存在本机浏览器，零跨访客干扰。
        </p>
        <div class="mt-2.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            class="subtle-box inline-flex items-center justify-center gap-1 rounded-md py-1 text-[10.5px] hover:border-cyan-500"
            @click="handleExportSnapshot"
          >
            <Download class="h-3 w-3" />
            导出
          </button>
          <button
            type="button"
            class="subtle-box inline-flex items-center justify-center gap-1 rounded-md py-1 text-[10.5px] hover:border-cyan-500"
            @click="importInputRef?.click()"
          >
            <Upload class="h-3 w-3" />
            导入
          </button>
        </div>
        <button
          type="button"
          class="subtle-box mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded-md py-1 text-[10.5px] text-[var(--text-muted)] hover:border-rose-500/50 hover:text-rose-400"
          @click="handleResetDemo"
        >
          <RotateCcw class="h-3 w-3" />
          重置演示数据
        </button>
        <input
          ref="importInputRef"
          type="file"
          accept="application/json"
          class="hidden"
          @change="handleImportFile"
        />
        <a
          href="https://merit.l1hang.top/?from=llm-ops-gateway"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-2.5 flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 py-1.5 text-[11px] font-medium text-amber-400 transition-colors hover:border-amber-500/50 hover:bg-amber-500/15"
        >
          <span>🏮</span>
          <span>赛博功德殿 · 随缘赞赏</span>
        </a>
      </div>
    </aside>

    <!-- Main Column -->
    <div class="flex min-w-0 flex-1 flex-col">
      <!-- Topbar -->
      <header
        class="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/95 px-4 py-3 backdrop-blur safe-top"
      >
        <div class="flex items-center gap-2">
          <h1 class="text-sm font-bold sm:text-base">
            {{ navItems.find((n) => n.id === store.activeTab)?.label }}
          </h1>
          <span class="hidden font-mono-num text-[11px] text-[var(--text-muted)] sm:inline">
            gateway.l1hang.top · shared-core
          </span>
        </div>

        <div class="flex items-center gap-2">
          <!-- Mode Capsule -->
          <div class="subtle-box hidden items-center rounded-lg p-0.5 lg:flex">
            <button
              v-for="m in modes"
              :key="m.id"
              type="button"
              :title="m.hint"
              class="rounded-md px-2.5 py-1 font-mono-num text-[10.5px] font-semibold transition-colors"
              :class="
                store.mode === m.id
                  ? 'bg-cyan-500/20 text-cyan-400'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              "
              @click="handleSelectMode(m.id)"
            >
              {{ m.label }}
            </button>
          </div>

          <button
            type="button"
            class="subtle-box inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs hover:border-cyan-500"
            title="切换运行模式、配置 BYOK/本地网关或管理沙盒快照"
            @click="modeModalOpen = true"
          >
            <Settings2 class="h-3.5 w-3.5 text-cyan-500" />
            <span class="font-mono-num text-[10.5px] font-semibold uppercase text-cyan-400 lg:hidden">
              {{ store.mode }}
            </span>
            <span class="hidden lg:inline">接入配置</span>
          </button>

          <button
            type="button"
            class="subtle-box inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs hover:border-cyan-500"
            @click="store.toggleTheme"
          >
            <Sun v-if="store.theme === 'dark'" class="h-3.5 w-3.5 text-amber-400" />
            <Moon v-else class="h-3.5 w-3.5 text-sky-600" />
            <span class="hidden sm:inline">{{
              store.theme === 'dark' ? '浅色' : '极夜'
            }}</span>
          </button>
        </div>
      </header>

      <!-- Toast -->
      <div
        v-if="toastMessage"
        class="fixed right-4 top-16 z-50 rounded-lg border border-cyan-500/40 bg-[var(--bg-panel)] px-3.5 py-2 text-xs text-cyan-400 shadow-lg"
      >
        {{ toastMessage }}
      </div>

      <!-- Content -->
      <main class="flex-1 p-4 pb-20 md:p-5 md:pb-6">
        <OverviewPanel v-if="store.activeTab === 'overview'" />
        <PlaygroundPanel v-else-if="store.activeTab === 'playground'" />
        <KeysAndRoutesPanel v-else-if="store.activeTab === 'keys'" />
        <PromptEvalPanel v-else-if="store.activeTab === 'prompts'" />
        <AuditLogPanel v-else-if="store.activeTab === 'audit'" />

        <!-- Dedicated Traces Tab -->
        <section
          v-else-if="store.activeTab === 'traces'"
          class="panel-card overflow-hidden rounded-xl"
        >
          <div class="border-b border-[var(--border-subtle)] px-4 py-3">
            <h2 class="text-sm font-semibold">
              全量 Trace 观测台（共 {{ store.snapshot.traces.length }} 条）
            </h2>
            <p class="text-[11px] text-[var(--text-muted)]">
              点击任意记录展开毫秒级 Waterfall 耗时瀑布流
            </p>
          </div>
          <div class="divide-y divide-[var(--border-subtle)]">
            <button
              v-for="tr in store.snapshot.traces"
              :key="tr.id"
              type="button"
              class="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left text-xs hover:bg-[var(--accent-soft)]"
              @click="store.openTrace(tr.id)"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="font-mono-num font-bold text-cyan-500">{{
                    tr.id
                  }}</span>
                  <span class="whitespace-nowrap font-medium">{{ tr.department }}</span>
                  <span class="font-mono-num text-[11px] text-[var(--text-muted)]">
                    {{ tr.requestedModel }}
                    <template v-if="tr.resolvedModel">
                      → {{ tr.resolvedModel }}
                    </template>
                  </span>
                </div>
                <p class="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                  {{ tr.promptPreviewMasked }}
                </p>
              </div>
              <div class="flex items-center gap-3 font-mono-num">
                <span>{{ tr.totalLatencyMs }}ms</span>
                <span>¥{{ tr.costCny.toFixed(4) }}</span>
                <span
                  class="rounded px-2 py-0.5 text-[10px] font-semibold"
                  :class="
                    tr.statusCode === 200
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-rose-500/15 text-rose-400'
                  "
                >
                  {{ tr.statusText }}
                </span>
              </div>
            </button>
          </div>
        </section>
      </main>
    </div>

    <!-- Mobile Bottom Tabbar -->
    <nav
      class="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/95 backdrop-blur safe-bottom md:hidden"
    >
      <button
        v-for="item in navItems"
        :key="item.id"
        type="button"
        class="flex flex-col items-center gap-1 py-2 text-[10px]"
        :class="
          store.activeTab === item.id
            ? 'font-semibold text-cyan-500'
            : 'text-[var(--text-muted)]'
        "
        @click="store.activeTab = item.id"
      >
        <component :is="item.icon" class="h-4 w-4" />
        <span>{{ item.shortLabel }}</span>
      </button>
    </nav>

    <!-- Trace Waterfall Drawer -->
    <TraceWaterfallDrawer
      :trace="store.selectedTrace"
      @close="store.closeTrace"
    />

    <!-- Mode & BYOK / Local Gateway Config Modal -->
    <ModeConfigModal
      :open="modeModalOpen"
      @close="modeModalOpen = false"
      @export-snapshot="handleExportSnapshot"
      @import-snapshot="importInputRef?.click()"
      @reset-demo="handleResetDemo"
    />
  </div>
</template>
