<script setup lang="ts">
import { ref, watch } from 'vue';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  RotateCcw,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-vue-next';
import { ALLOWED_BYOK_HOSTS } from '@gateway-core/index';
import { useGatewayStore } from '@/stores/gatewayStore';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
  exportSnapshot: [];
  importSnapshot: [];
  resetDemo: [];
}>();

const store = useGatewayStore();
const activePane = ref<'sandbox' | 'byok' | 'local'>(store.mode);
const localStatus = ref<{ ok: boolean; message: string } | null>(null);
const copiedTip = ref<string | null>(null);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      activePane.value = store.mode;
    }
  },
);

const allowedHostsList = Array.from(ALLOWED_BYOK_HOSTS);

const curlSnippet = `curl -X POST http://localhost:8787/v1/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer sk-gw-demo-cs01a8f2" \\
  -d '{"model":"smart-chat","messages":[{"role":"user","content":"你好，测试多模型网关"}]}'`;

async function handlePingLocal() {
  localStatus.value = await store.checkLocalGateway();
}

async function handleSyncLocal() {
  const res = await store.syncFromLocalGateway();
  localStatus.value = res;
}

function copyText(text: string, label: string) {
  navigator.clipboard?.writeText(text);
  copiedTip.value = label;
  setTimeout(() => {
    if (copiedTip.value === label) copiedTip.value = null;
  }, 2000);
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="props.open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      @click.self="emit('close')"
    >
      <div
        class="panel-card flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl shadow-2xl"
      >
        <header
          class="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5"
        >
          <div>
            <h2 class="text-sm font-bold">运行模式与接入配置</h2>
            <p class="text-[11px] text-[var(--text-muted)]">
              支持 SANDBOX 沙盒、BYOK 真实代理与本地 Hono 网关无缝切换
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭运行模式配置弹窗"
            class="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
            @click="emit('close')"
          >
            <X class="h-4 w-4" />
          </button>
        </header>

        <!-- 3-Mode Pane Switch -->
        <div class="grid grid-cols-3 border-b border-[var(--border-subtle)] text-[11.5px] font-semibold">
          <button
            type="button"
            class="flex items-center justify-center gap-1 py-2.5"
            :class="
              activePane === 'sandbox'
                ? 'border-b-2 border-cyan-500 text-cyan-400'
                : 'text-[var(--text-muted)]'
            "
            @click="activePane = 'sandbox'"
          >
            <ShieldCheck class="h-3.5 w-3.5" />
            SANDBOX 沙盒
          </button>
          <button
            type="button"
            class="flex items-center justify-center gap-1 py-2.5"
            :class="
              activePane === 'byok'
                ? 'border-b-2 border-cyan-500 text-cyan-400'
                : 'text-[var(--text-muted)]'
            "
            @click="activePane = 'byok'"
          >
            <KeyRound class="h-3.5 w-3.5" />
            BYOK LIVE
          </button>
          <button
            type="button"
            class="flex items-center justify-center gap-1 py-2.5"
            :class="
              activePane === 'local'
                ? 'border-b-2 border-cyan-500 text-cyan-400'
                : 'text-[var(--text-muted)]'
            "
            @click="activePane = 'local'"
          >
            <Server class="h-3.5 w-3.5" />
            LOCAL 网关
          </button>
        </div>

        <div class="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          <!-- Sandbox Pane (gives mobile full access to reset / export / import & switch back) -->
          <template v-if="activePane === 'sandbox'">
            <div class="subtle-box rounded-xl p-3.5 leading-relaxed">
              <div class="flex items-center gap-1.5 font-semibold text-emerald-400">
                <span class="h-2 w-2 rounded-full bg-emerald-500" />
                <span>浏览器同源沙盒模式（默认免登录）</span>
              </div>
              <p class="mt-1.5 text-[11.5px] text-[var(--text-muted)]">
                直接运行与后端一致的 <code class="font-mono-num">gateway-core</code> 核心引擎，所有虚拟 Key、预算扣减、熔断状态与 Trace 均保存在本机浏览器，零跨访客干扰。
              </p>
            </div>

            <div class="space-y-2">
              <div class="text-[11px] font-semibold text-[var(--text-muted)]">
                本机演示数据与配置快照管理
              </div>
              <div class="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  class="subtle-box inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs hover:border-cyan-500"
                  @click="emit('exportSnapshot')"
                >
                  <Download class="h-3.5 w-3.5" />
                  导出 JSON
                </button>
                <button
                  type="button"
                  class="subtle-box inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs hover:border-cyan-500"
                  @click="emit('importSnapshot')"
                >
                  <Upload class="h-3.5 w-3.5" />
                  导入 JSON
                </button>
                <button
                  type="button"
                  class="subtle-box inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs text-rose-400 hover:border-rose-500/60"
                  @click="emit('resetDemo')"
                >
                  <RotateCcw class="h-3.5 w-3.5" />
                  重置数据
                </button>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <a
                href="https://merit.l1hang.top/?from=llm-ops-gateway"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-400 hover:border-amber-500/50"
              >
                <span>🏮</span>
                <span>赛博功德殿 · 随缘赞赏</span>
              </a>
              <button
                type="button"
                class="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                @click="
                  store.setRunMode('sandbox');
                  emit('close');
                "
              >
                切换回 SANDBOX DEMO 模式
              </button>
            </div>
          </template>

          <!-- BYOK Pane -->
          <template v-else-if="activePane === 'byok'">
            <div
              class="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-[11.5px] text-amber-300"
            >
              <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div class="leading-relaxed">
                <strong>费用与安全提示：</strong>API Key 仅保存在当前浏览器会话内存中，经 EdgeOne 无状态代理透传且绝不落盘；请在对应厂商控制台设置余额预警并<strong>关闭“超额自动扣费”</strong>。
              </div>
            </div>

            <div class="space-y-2.5">
              <label class="block">
                <span class="text-[var(--text-muted)]">DeepSeek API Key（deepseek-chat）</span>
                <input
                  v-model="store.byokKeys.deepseek"
                  type="password"
                  autocomplete="off"
                  placeholder="sk-..."
                  class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-num text-xs outline-none focus:border-cyan-500"
                />
              </label>

              <label class="block">
                <span class="text-[var(--text-muted)]">SiliconFlow API Key（Qwen/Qwen2.5-72B-Instruct）</span>
                <input
                  v-model="store.byokKeys.siliconflow"
                  type="password"
                  autocomplete="off"
                  placeholder="sk-..."
                  class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-num text-xs outline-none focus:border-cyan-500"
                />
              </label>

              <label class="block">
                <span class="text-[var(--text-muted)]">智谱开放平台 API Key（glm-4-plus）</span>
                <input
                  v-model="store.byokKeys.zhipu"
                  type="password"
                  autocomplete="off"
                  placeholder="请输入自有 Key"
                  class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-num text-xs outline-none focus:border-cyan-500"
                />
              </label>
            </div>

            <div class="subtle-box rounded-lg p-3">
              <div class="text-[11px] font-semibold text-[var(--text-secondary)]">
                EdgeOne 边缘代理 SSRF 防护白名单
              </div>
              <div class="mt-1.5 flex flex-wrap gap-1.5 font-mono-num text-[10px] text-[var(--text-muted)]">
                <span
                  v-for="h in allowedHostsList"
                  :key="h"
                  class="rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1.5 py-0.5"
                >
                  {{ h }}
                </span>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                class="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 px-3 py-2 text-xs text-rose-400 hover:bg-rose-500/10"
                @click="store.clearByokKeys()"
              >
                <Trash2 class="h-3.5 w-3.5" />
                清除本机 Key
              </button>
              <button
                type="button"
                class="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                @click="
                  store.setRunMode('byok');
                  emit('close');
                "
              >
                启用 BYOK LIVE 模式
              </button>
            </div>
          </template>

          <!-- Local Gateway Pane -->
          <template v-else>
            <label class="block">
              <span class="text-[var(--text-muted)]">本地 Hono 网关地址（默认 http://localhost:8787）</span>
              <div class="mt-1 flex gap-2">
                <input
                  v-model="store.localGatewayUrl"
                  type="text"
                  class="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-num text-xs outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  class="subtle-box rounded-lg px-3 py-2 text-xs font-semibold hover:border-cyan-500"
                  @click="handlePingLocal"
                >
                  测试连接
                </button>
              </div>
            </label>

            <div
              v-if="localStatus"
              class="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"
              :class="
                localStatus.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-400'
              "
            >
              <CheckCircle2 v-if="localStatus.ok" class="h-4 w-4 shrink-0" />
              <AlertTriangle v-else class="h-4 w-4 shrink-0" />
              <span>{{ localStatus.message }}</span>
            </div>

            <div class="subtle-box space-y-2 rounded-xl p-3.5">
              <div class="flex items-center justify-between">
                <span class="font-semibold">本地网关 curl 直连示例（npm run gateway）</span>
                <button
                  type="button"
                  class="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:underline"
                  @click="copyText(curlSnippet, 'curl')"
                >
                  <Copy class="h-3 w-3" />
                  {{ copiedTip === 'curl' ? '已复制' : '复制 curl' }}
                </button>
              </div>
              <pre
                class="overflow-x-auto rounded bg-[var(--bg-panel)] p-2.5 font-mono-num text-[10.5px] leading-relaxed text-[var(--text-secondary)]"
              >{{ curlSnippet }}</pre>
            </div>

            <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                class="subtle-box rounded-lg px-3 py-2 text-xs hover:border-cyan-500"
                @click="handleSyncLocal"
              >
                拉取本地实时快照
              </button>
              <button
                type="button"
                class="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                @click="
                  store.setRunMode('local');
                  emit('close');
                "
              >
                切换到 LOCAL GATEWAY
              </button>
            </div>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>
