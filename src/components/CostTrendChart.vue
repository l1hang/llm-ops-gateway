<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { echarts } from '@/utils/echarts';
import type { VirtualKeyConfig } from '@gateway-core/index';

const props = defineProps<{
  virtualKeys: VirtualKeyConfig[];
  theme: 'dark' | 'light';
}>();

const chartEl = ref<HTMLDivElement | null>(null);
let instance: echarts.ECharts | null = null;

function renderChart() {
  if (!chartEl.value) return;
  if (!instance) {
    instance = echarts.init(chartEl.value);
  }

  const isDark = props.theme === 'dark';
  const textColor = isDark ? '#94A3B8' : '#475569';
  const splitLineColor = isDark ? '#1E293B' : '#E2E8F0';
  const labels = props.virtualKeys.map((k) => k.department);
  const used = props.virtualKeys.map((k) => Number(k.usedBudgetCny.toFixed(2)));
  const remain = props.virtualKeys.map((k) =>
    Number(Math.max(0, k.dailyBudgetCny - k.usedBudgetCny).toFixed(2)),
  );

  instance.setOption({
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: isDark ? '#0E131D' : '#FFFFFF',
      borderColor: isDark ? '#1F2937' : '#CBD5E1',
      textStyle: { color: isDark ? '#F8FAFC' : '#0F172A', fontSize: 12 },
    },
    legend: {
      bottom: 0,
      textStyle: { color: textColor, fontSize: 11 },
      itemWidth: 10,
      itemHeight: 6,
    },
    grid: { top: 36, left: 12, right: 16, bottom: 38, containLabel: true },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: splitLineColor } },
      axisLabel: {
        color: textColor,
        fontSize: 11,
        interval: 0,
        rotate: labels.length >= 5 ? 18 : 0,
      },
    },
    yAxis: {
      type: 'value',
      name: 'CNY (¥)',
      nameGap: 14,
      nameTextStyle: { color: textColor, fontSize: 11, padding: [0, 0, 0, 8] },
      splitLine: { lineStyle: { color: splitLineColor, type: 'dashed' } },
      axisLabel: { color: textColor, fontSize: 11 },
    },
    series: [
      {
        name: '今日已消耗',
        type: 'bar',
        stack: 'budget',
        barWidth: 28,
        color: '#06B6D4',
        itemStyle: {
          color: (params: { dataIndex: number }) => {
            const vk = props.virtualKeys[params.dataIndex];
            if (!vk) return '#06B6D4';
            const ratio = vk.usedBudgetCny / Math.max(0.01, vk.dailyBudgetCny);
            if (ratio >= 1) return '#F43F5E';
            if (ratio >= 0.8) return '#F59E0B';
            return '#06B6D4';
          },
          borderRadius: [0, 0, 4, 4],
        },
        data: used,
      },
      {
        name: '剩余日预算',
        type: 'bar',
        stack: 'budget',
        barWidth: 28,
        itemStyle: {
          color: isDark ? '#1E293B' : '#E2E8F0',
          borderRadius: [4, 4, 0, 0],
        },
        data: remain,
      },
    ],
  });
}

function handleResize() {
  instance?.resize();
}

onMounted(() => {
  renderChart();
  window.addEventListener('resize', handleResize);
});

watch(
  () => [props.virtualKeys, props.theme],
  () => renderChart(),
  { deep: true },
);

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  instance?.dispose();
  instance = null;
});
</script>

<template>
  <div ref="chartEl" class="h-56 w-full" />
</template>
