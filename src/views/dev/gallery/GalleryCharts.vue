<template>
  <section class="pcb-card gsec" aria-labelledby="g-charts">
    <h2 id="g-charts" class="pcb-card-title">{{ t('common.gallery.charts') }}</h2>

    <h3 class="gsec__h">LineChart</h3>
    <LineChart :points="trend" :label="t('common.gallery.sample')" />
    <LineChart :points="zeroTrend" :label="t('common.gallery.sample')" :empty-text="t('common.ui.noData')" />

    <h3 class="gsec__h">BarList</h3>
    <div class="gsec__states">
      <BarList :items="countries" :total="86" :max="7" :label="t('common.gallery.country')" @select="note($event.label)" />
      <BarList :items="countries" :total="0" :label="t('common.gallery.country')" :clickable="false" />
    </div>

    <h3 class="gsec__h">DonutChart</h3>
    <div class="gsec__states">
      <DonutChart :items="grades" :total="86" :label="t('common.gallery.grade')" @select="note($event.label)" />
      <DonutChart :items="grades.map((g) => ({ ...g, count: 0 }))" :total="0" :label="t('common.gallery.grade')" />
    </div>

    <h3 class="gsec__h">FunnelChart</h3>
    <div class="gsec__states">
      <FunnelChart :stages="funnel" :label="t('common.gallery.sample')" @select="note($event.label)" />
      <FunnelChart :stages="funnelGap" :label="t('common.gallery.sample')" />
    </div>

    <h3 class="gsec__h">ColumnChart</h3>
    <ColumnChart :buckets="buckets" :series="series" :label="t('common.gallery.sample')" />
    <p class="gsec__note" aria-live="polite">{{ lastClick }}</p>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { GRADE_COLORS } from '@/utils/constants'
import BarList from '@/components/charts/BarList.vue'
import ColumnChart from '@/components/charts/ColumnChart.vue'
import DonutChart from '@/components/charts/DonutChart.vue'
import FunnelChart from '@/components/charts/FunnelChart.vue'
import LineChart from '@/components/charts/LineChart.vue'
import type { BarItem, ColumnBucket, ColumnSeries, DonutItem, FunnelStageInput, TrendPoint } from '@/components/charts/options'

const { t } = useI18n()
const lastClick = ref('')
function note(label: string): void {
  lastClick.value = t('common.gallery.clicked', { label })
}

const DAY = 86_400_000
const start = new Date(2026, 9, 27).getTime()
const trend: TrendPoint[] = Array.from({ length: 30 }, (_, i) => ({
  date: new Date(start + i * DAY).toISOString(),
  count: [0, 1, 0, 2, 3, 1, 0, 0, 4, 2][i % 10]
}))
const zeroTrend: TrendPoint[] = trend.map((p) => ({ ...p, count: 0 }))

const countries: BarItem[] = [
  ['DE', 'Germany', 18], ['GB', 'United Kingdom', 15], ['FR', 'France', 14], ['US', 'United States', 13],
  ['IT', 'Italy', 6], ['NL', 'Netherlands', 6], ['SE', 'Sweden', 5], ['CZ', 'Czechia', 4], ['ES', 'Spain', 3], ['PL', 'Poland', 2]
].map(([key, name, count]) => ({ key: String(key), label: `${name} (${key})`, count: Number(count) }))

const grades: DonutItem[] = [
  { key: 'A', label: 'A Grade', count: 9, color: GRADE_COLORS.A },
  { key: 'B', label: 'B Grade', count: 13, color: GRADE_COLORS.B },
  { key: 'C', label: 'C Grade', count: 23, color: GRADE_COLORS.C },
  { key: 'D', label: 'D Grade', count: 18, color: GRADE_COLORS.D },
  { key: 'UNKNOWN', label: 'Unknown', count: 23, color: GRADE_COLORS.UNKNOWN, dashed: true }
]

const funnel: FunnelStageInput[] = [
  ['New Lead', 86], ['Contacted', 63], ['Replied', 50], ['Qualified', 36], ['RFQ', 31], ['Quotation', 22], ['Sample', 21], ['Won', 2]
].map(([label, count]) => ({ key: String(label), label: String(label), count: Number(count) }))
const funnelGap: FunnelStageInput[] = [
  { key: 'a', label: 'New Lead', count: 10 },
  { key: 'b', label: 'Contacted', count: 0 },
  { key: 'c', label: 'Replied', count: 0 }
]

const series: ColumnSeries[] = [
  { key: 'sent', label: 'Sent', color: '#2563EB' },
  { key: 'replied', label: 'Replied', color: '#16A34A' }
]
const buckets: ColumnBucket[] = ['W44', 'W45', 'W46', 'W47', 'W48'].map((label, i) => ({
  label,
  values: { sent: [12, 18, 9, 21, 14][i], replied: i === 2 ? null : [2, 4, 1, 5, 3][i] }
}))
</script>

<style scoped src="./gallery.css"></style>
