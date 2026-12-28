<script setup lang="ts">
import { ref } from 'vue';
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  RotateCcw,
  Route,
  Trash2,
} from 'lucide-vue-next';
import { maskVirtualKey, type PiiActionMode } from '@gateway-core/index';
import { useGatewayStore } from '@/stores/gatewayStore';

const store = useGatewayStore();

const newDept = ref('');
const newName = ref('');
const newBudget = ref(30);
const newRpm = ref(20);
const newPiiMode = ref<PiiActionMode>('MASK');
const justCreatedKey = ref<string | null>(null);
const copiedKeyId = ref<string | null>(null);

function handleCreateKey() {
  if (!newDept.value.trim()) return;
  const created = store.createVirtualKey({
    department: newDept.value,
    name: newName.value || `${newDept.value}默认通道`,
    dailyBudgetCny: newBudget.value,
    rpmLimit: newRpm.value,
    piiMode: newPiiMode.value,
  });
  justCreatedKey.value = created.key;
  newDept.value = '';
  newName.value = '';
}

function copyFullKey(keyText: string, id: string) {
  navigator.clipboard?.writeText(keyText);
  copiedKeyId.value = id;
  setTimeout(() => {
    if (copiedKeyId.value === id) copiedKeyId.value = null;
  }, 2000);
}
</script>

<template>
  <div class="space-y-5">
    <!-- Create Virtual Key -->
    <section class="panel-card rounded-xl p-4">
      <h2 class="flex items-center gap-1.5 text-sm font-semibold">
        <KeyRound class="h-4 w-4 text-cyan-500" />
        签发部门虚拟 API Key（支持预算硬熔断与独立 PII 策略）
      </h2>

      <div class="mt-3 grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
        <label class="block text-xs">
          <span class="text-[11px] text-[var(--text-muted)]">部门名称 *</span>
          <input
            v-model="newDept"
            type="text"
            placeholder="如：数据平台组"
            class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs outline-none focus:border-cyan-500"
          />
        </label>
        <label class="block text-xs">
          <span class="text-[11px] text-[var(--text-muted)]">通道备注（可选）</span>
          <input
            v-model="newName"
            type="text"
            placeholder="默认业务通道"
            class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs outline-none focus:border-cyan-500"
          />
        </label>
        <label class="block text-xs">
          <span class="text-[11px] text-[var(--text-muted)]">每日预算上限 (¥)</span>
          <input
            v-model.number="newBudget"
            type="number"
            min="1"
            class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-num text-xs outline-none focus:border-cyan-500"
          />
        </label>
        <label class="block text-xs">
          <span class="text-[11px] text-[var(--text-muted)]">限流阈值 (RPM/分)</span>
          <input
            v-model.number="newRpm"
            type="number"
            min="1"
            class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-num text-xs outline-none focus:border-cyan-500"
          />
        </label>
        <label class="block text-xs">
          <span class="text-[11px] text-[var(--text-muted)]">PII 合规策略</span>
          <select
            v-model="newPiiMode"
            class="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2 text-xs outline-none focus:border-cyan-500"
          >
            <option value="MASK">自动脱敏 (MASK)</option>
            <option value="BLOCK">硬阻断 (BLOCK)</option>
            <option value="AUDIT_ONLY">仅审计 (AUDIT)</option>
            <option value="OFF">关闭 (OFF)</option>
          </select>
        </label>
        <button
          type="button"
          class="inline-flex h-[34px] items-center justify-center gap-1 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          @click="handleCreateKey"
        >
          <Plus class="h-3.5 w-3.5" />
          签发虚拟 Key
        </button>
      </div>

      <div
        v-if="justCreatedKey"
        class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400"
      >
        <div>
          已签发新虚拟 Key：
          <code class="font-mono-num font-bold">{{ justCreatedKey }}</code>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold hover:bg-emerald-500/25"
          @click="copyFullKey(justCreatedKey, 'just-created')"
        >
          <Check v-if="copiedKeyId === 'just-created'" class="h-3 w-3" />
          <Copy v-else class="h-3 w-3" />
          {{ copiedKeyId === 'just-created' ? '已复制完整 Key' : '复制 Key' }}
        </button>
      </div>
    </section>

    <!-- Virtual Keys List -->
    <section class="panel-card overflow-hidden rounded-xl">
      <div class="border-b border-[var(--border-subtle)] px-4 py-3">
        <h2 class="text-sm font-semibold">多租户虚拟 Key 与每日预算台账</h2>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[780px] text-left text-xs">
          <thead class="subtle-box text-[11px] text-[var(--text-muted)]">
            <tr>
              <th class="px-4 py-2.5">部门 / 通道</th>
              <th class="px-4 py-2.5">虚拟 Key</th>
              <th class="px-4 py-2.5">已用 / 日预算 (¥)</th>
              <th class="px-4 py-2.5">RPM</th>
              <th class="px-4 py-2.5">PII 策略</th>
              <th class="px-4 py-2.5">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border-subtle)]">
            <tr v-for="vk in store.snapshot.virtualKeys" :key="vk.id">
              <td class="px-4 py-3">
                <div class="whitespace-nowrap font-semibold">{{ vk.department }}</div>
                <div class="text-[11px] text-[var(--text-muted)]">{{ vk.name }}</div>
              </td>
              <td class="px-4 py-3 font-mono-num text-[var(--text-secondary)]">
                <div class="flex items-center gap-1.5">
                  <span>{{ maskVirtualKey(vk.key) }}</span>
                  <button
                    type="button"
                    class="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-cyan-400"
                    title="复制完整虚拟 Key"
                    @click="copyFullKey(vk.key, vk.id)"
                  >
                    <Check v-if="copiedKeyId === vk.id" class="h-3.5 w-3.5 text-emerald-400" />
                    <Copy v-else class="h-3.5 w-3.5" />
                  </button>
                </div>
              </td>
              <td class="px-4 py-3 font-mono-num">
                <span
                  :class="
                    vk.usedBudgetCny >= vk.dailyBudgetCny
                      ? 'font-bold text-rose-400'
                      : 'text-[var(--text-primary)]'
                  "
                >
                  ¥{{ vk.usedBudgetCny.toFixed(2) }}
                </span>
                <span class="text-[var(--text-muted)]">
                  / ¥{{ vk.dailyBudgetCny }}
                </span>
              </td>
              <td class="px-4 py-3 font-mono-num">{{ vk.rpmLimit }}/min</td>
              <td class="px-4 py-3">
                <select
                  :value="vk.piiMode"
                  class="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px]"
                  @change="
                    store.updateVirtualKey(vk.id, {
                      piiMode: ($event.target as HTMLSelectElement)
                        .value as PiiActionMode,
                    })
                  "
                >
                  <option value="MASK">MASK</option>
                  <option value="BLOCK">BLOCK</option>
                  <option value="AUDIT_ONLY">AUDIT_ONLY</option>
                  <option value="OFF">OFF</option>
                </select>
              </td>
              <td class="px-4 py-3">
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    class="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] hover:border-cyan-500"
                    @click="store.updateVirtualKey(vk.id, { enabled: !vk.enabled })"
                  >
                    {{ vk.enabled ? '冻结' : '启用' }}
                  </button>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] hover:border-emerald-500"
                    @click="store.updateVirtualKey(vk.id, { usedBudgetCny: 0 })"
                  >
                    <RotateCcw class="h-3 w-3" />
                    清零
                  </button>
                  <button
                    v-if="store.snapshot.virtualKeys.length > 1"
                    type="button"
                    class="rounded border border-[var(--border-subtle)] p-1 text-[var(--text-muted)] hover:border-rose-500/60 hover:text-rose-400"
                    title="吊销并删除此虚拟 Key"
                    @click="store.deleteVirtualKey(vk.id)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Route Chains -->
    <section class="panel-card rounded-xl p-4">
      <h2 class="flex items-center gap-1.5 text-sm font-semibold">
        <Route class="h-4 w-4 text-cyan-500" />
        逻辑模型路由与主备 Fallback 容灾链
      </h2>
      <div class="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div
          v-for="rt in store.snapshot.routes"
          :key="rt.alias"
          class="subtle-box rounded-lg p-3.5"
        >
          <div class="flex items-center justify-between">
            <span class="font-mono-num text-xs font-bold text-cyan-400">
              {{ rt.alias }}
            </span>
            <span class="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">
              {{ rt.enableCache ? '缓存开启' : '缓存关闭' }}
            </span>
          </div>
          <p class="mt-1 text-[11px] text-[var(--text-muted)]">
            {{ rt.description }}
          </p>
          <div class="mt-3 flex flex-wrap items-center gap-1.5 font-mono-num text-[10.5px]">
            <template v-for="(pid, idx) in rt.providerChain" :key="pid">
              <span class="rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5">
                {{
                  store.snapshot.providers.find((p) => p.id === pid)?.model ?? pid
                }}
              </span>
              <span v-if="idx < rt.providerChain.length - 1" class="text-[var(--text-muted)]">
                →
              </span>
            </template>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
