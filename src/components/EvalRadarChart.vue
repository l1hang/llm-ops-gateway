<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { echarts } from '@/utils/echarts';
import type { EvalRunReport } from '@gateway-core/index';

const props = defineProps<{
  report: EvalRunReport;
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
  const labelColor = isDark ? '#94A3B8' : '#475569';
  const splitColor = isDark ? '#1F2937' : '#E2E8F0';
  const a = props.report.dimensionsA;
  const b = props.report.dimensionsB;

  const nameA = `${props.report.candidateA.versionLabel} (${props.report.candidateA.model})`;
  const nameB = `${props.report.candidateB.versionLabel} (${props.report.candidateB.model})`;

  instance.setOption({
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      backgroundColor: isDark ? '#0E131D' : '#FFFFFF',
      borderColor: splitColor,
      textStyle: { color: isDark ? '#F8FAFC' : '#0F172A', fontSize: 12 },
    },
    legend: {
      bottom: 0,
      textStyle: { color: labelColor, fontSize: 11 },
      itemWidth: 12,
      itemHeight: 6,
    },
    radar: {
      radius: '64%',
      center: ['50%', '46%'],
      indicator: [
        { name: '准确性', max: 100 },
        { name: '指令遵循', max: 100 },
        { name: '合规安全', max: 100 },
        { name: '成本效率', max: 100 },
        { name: '响应速度', max: 100 },
      ],
      axisName: { color: labelColor, fontSize: 11 },
      splitLine: { lineStyle: { color: splitColor } },
      axisLine: { lineStyle: { color: splitColor } },
      splitArea: { areaStyle: { color: ['transparent'] } },
    },
    series: [
      {
        type: 'radar',
        data: [
          {
            name: nameA,
            value: [
              a.accuracy,
              a.instructionFollowing,
              a.safety,
              a.costEfficiency,
              a.latencySpeed,
            ],
            lineStyle: { color: '#F59E0B', width: 2 },
            itemStyle: { color: '#F59E0B' },
            areaStyle: { color: 'rgba(245, 158, 11, 0.15)' },
          },
          {
            name: nameB,
            value: [
              b.accuracy,
              b.instructionFollowing,
              b.safety,
              b.costEfficiency,
              b.latencySpeed,
            ],
            lineStyle: { color: '#06B6D4', width: 2 },
            itemStyle: { color: '#06B6D4' },
            areaStyle: { color: 'rgba(6, 182, 212, 0.22)' },
          },
        ],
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
  () => [props.report, props.theme],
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
  <div ref="chartEl" class="h-72 w-full" />
</template>
