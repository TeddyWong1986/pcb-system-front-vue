<script setup lang="ts">
/**
 * T07 — Dashboard (views/dashboard/DashboardView.vue).
 * Each widget loads independently with its own Loading / Empty / Error state.
 * Range switch (7/30/90) re-queries overview + trend; other widgets load once and can be retried
 * individually. URL ?range= is synced. Prototype: pages-dashboard.js.
 */
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Inbox, RefreshCw } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import LineChart from '@/components/charts/LineChart.vue'
import BarList from '@/components/charts/BarList.vue'
import DonutChart from '@/components/charts/DonutChart.vue'
import FunnelChart from '@/components/charts/FunnelChart.vue'
import ActivityFeed from '@/components/dashboard/ActivityFeed.vue'
import type { ActivityItem as FeedItem } from '@/components/dashboard/ActivityFeed.vue'
import DashboardKpiRows from '@/components/dashboard/DashboardKpiRows.vue'
import FollowupPanel from '@/components/dashboard/FollowupPanel.vue'
import { useAsync } from '@/composables/useAsync'
import { useQuerySync } from '@/composables/useQuerySync'
import { fmtLongDate } from '@/utils/format'
import { dashboardApi } from '@/api/modules/dashboard'
import type { DonutItem } from '@/components/charts/options'
import type { FunnelRow } from '@/components/charts/options'

const { t, locale } = useI18n()
const router = useRouter()

// --- URL query sync ---
const { state } = useQuerySync({ range: '30' as string })
const RANGES = ['7', '30', '90'] as const
const validRange = computed(() => (RANGES.includes(state.range as (typeof RANGES)[number]) ? state.range : '30'))

// --- Independent widget async states ---
const ovAsync    = useAsync((days: number) => dashboardApi.getOverview({ days }))
const trendAsync = useAsync((days: number) => dashboardApi.getLeadsTrend({ days }))
const srcAsync   = useAsync(() => dashboardApi.getSourceStats())
const convAsync  = useAsync(() => dashboardApi.getConversion())
const fuAsync    = useAsync(() => dashboardApi.getFollowupStats())
const cntAsync   = useAsync(() => dashboardApi.getCountryStats())
const gradeAsync = useAsync(() => dashboardApi.getGradeStats())
const pendAsync  = useAsync(() => dashboardApi.getPendingReplies())
const actAsync   = useAsync(() => dashboardApi.getActivities())

function loadRanged(): void {
  void ovAsync.run(Number(validRange.value))
  void trendAsync.run(Number(validRange.value))
}

function loadAll(): void {
  loadRanged()
  void srcAsync.run()
  void convAsync.run()
  void fuAsync.run()
  void cntAsync.run()
  void gradeAsync.run()
  void pendAsync.run()
  void actAsync.run()
}

loadAll()
watch(() => validRange.value, loadRanged)

// --- Chart data mappers ---
const GRADE_COLORS: Record<string, string> = {
  A: '#2563EB', B: '#16A34A', C: '#D97706', D: '#DC2626', UNKNOWN: '#9CA3AF'
}

const gradeItems = computed<DonutItem[]>(() =>
  gradeAsync.data.value?.items.map((i) => ({
    key: i.grade,
    label: i.grade === 'UNKNOWN' ? 'Unknown' : `${i.grade} Grade`,
    count: i.count,
    color: GRADE_COLORS[i.grade] ?? '#9CA3AF',
    dashed: i.grade === 'UNKNOWN'
  })) ?? []
)

const countryItems = computed(() =>
  cntAsync.data.value?.items.map((i) => ({ key: i.countryCode, label: `${i.countryName} (${i.countryCode})`, count: i.count })) ?? []
)

const sourceItems = computed(() =>
  srcAsync.data.value?.items.map((i) => ({ key: i.source, label: i.label, count: i.count, color: i.source === 'OTHER' ? '#9CA3AF' : undefined })) ?? []
)

const funnelStages = computed(() =>
  convAsync.data.value?.stages.map((s) => ({ key: s.label.replace(/\s+/g, '_'), label: s.label, count: s.count })) ?? []
)

const trendSummary = computed(() => {
  const d = trendAsync.data.value
  if (!d || !d.total) return ''
  return t('dashboard.trendSummary', { total: d.total, days: d.days, avg: d.days > 0 ? (d.total / d.days).toFixed(1) : '0.0' })
})

// --- Navigation ---
function nav(path: string): void { void router.push(path) }
function onCountrySelect(row: { key: string }): void { nav(`/crm/companies?country=${row.key}`) }
function onSourceSelect(row: { key: string }): void { if (row.key !== 'OTHER') nav(`/crm/companies?source=${row.key}`) }
function onGradeSelect(row: { key: string }): void { nav(`/crm/companies?grade=${row.key}`) }
function onFunnelSelect(row: FunnelRow): void {
  const idx = funnelStages.value.findIndex((s) => s.key === row.key)
  nav(idx <= 3 ? '/crm/pipeline' : '/sales/opportunities')
}
function onActivityClick(item: FeedItem): void { void router.push(item.route) }

const todayDate = computed(() => fmtLongDate(new Date(), locale.value))
</script>

<template>
  <div class="dash">
    <PageHeader :title="t('dashboard.title')" :subtitle="`${t('dashboard.welcome')} · ${todayDate}`">
      <template #actions>
        <div class="range-seg" role="group" :aria-label="t('dashboard.range.label')">
          <button
            v-for="r in RANGES" :key="r" type="button"
            :class="['seg-btn', { 'seg-btn--on': validRange === r }]"
            :aria-pressed="validRange === r"
            @click="state.range = r"
          >{{ t(`dashboard.range.d${r}`) }}</button>
        </div>
        <button type="button" class="btn btn-sm" @click="loadAll" :aria-label="t('dashboard.refresh')">
          <RefreshCw :size="14" aria-hidden="true" /> {{ t('dashboard.refresh') }}
        </button>
      </template>
    </PageHeader>

    <!-- Pending replies alert (non-blocking: errors are silently swallowed in the handler) -->
    <div v-if="pendAsync.data.value && pendAsync.data.value.count > 0" class="dash-alert" role="alert">
      <Inbox :size="16" aria-hidden="true" />
      <span>
        <strong>{{ pendAsync.data.value.count }}</strong>
        {{ t('dashboard.pendingReplyAlert', { count: pendAsync.data.value.count }, pendAsync.data.value.count) }}
      </span>
      <button type="button" class="dash-alert__link" @click="nav('/email/inbox?handled=false')">
        {{ t('dashboard.pendingOpen') }}
      </button>
    </div>

    <!-- KPI rows (overview-dependent; both rows fail or succeed together) -->
    <div v-if="ovAsync.loading.value" class="card dash-loading"><LoadingState :lines="2" /></div>
    <div v-else-if="ovAsync.error.value" class="card dash-loading">
      <ErrorState :error="ovAsync.error.value" :on-retry="() => ovAsync.run(Number(validRange))" />
    </div>
    <!-- No companies at all: every counter would be 0 — say so instead of drawing 9 zero cards (prototype). -->
    <div v-else-if="ovAsync.data.value && !ovAsync.data.value.totalCompanies" class="card dash-loading">
      <EmptyState :title="t('dashboard.kpiEmpty')" :description="t('dashboard.trendEmptyDesc')" :action-text="t('dashboard.trendEmptyAction')" :on-action="() => nav('/lead-generation/search')" />
    </div>
    <DashboardKpiRows v-else-if="ovAsync.data.value" :data="ovAsync.data.value" @navigate="nav" />

    <!-- Row 3 — Trend + Countries -->
    <div class="g2">
      <section class="card">
        <div class="card-head"><h3 class="card-title">{{ t('dashboard.trendTitle') }}</h3><p class="card-sub">{{ t('dashboard.trendSub') }}</p></div>
        <div class="card-body">
          <LoadingState v-if="trendAsync.loading.value" :lines="4" />
          <ErrorState v-else-if="trendAsync.error.value" :error="trendAsync.error.value" :on-retry="() => trendAsync.run(Number(validRange))" />
          <EmptyState v-else-if="!trendAsync.data.value?.total" :title="t('dashboard.trendEmpty', { days: trendAsync.data.value?.days ?? validRange })" :description="t('dashboard.trendEmptyDesc')" :action-text="t('dashboard.trendEmptyAction')" :on-action="() => nav('/lead-generation/search')" />
          <template v-else>
            <p class="chart-summary">{{ trendSummary }}</p>
            <LineChart :points="trendAsync.data.value!.points" :label="t('dashboard.trendTitle')" />
          </template>
        </div>
      </section>
      <section class="card">
        <div class="card-head"><h3 class="card-title">{{ t('dashboard.countryTitle') }}</h3><p class="card-sub">{{ t('dashboard.countrySub') }}</p></div>
        <div class="card-body">
          <LoadingState v-if="cntAsync.loading.value" :lines="4" />
          <ErrorState v-else-if="cntAsync.error.value" :error="cntAsync.error.value" :on-retry="cntAsync.run" />
          <EmptyState v-else-if="!cntAsync.data.value?.total" :title="t('dashboard.countryEmpty')" />
          <BarList v-else :items="countryItems" :total="cntAsync.data.value!.total" :label="t('dashboard.countryTitle')" @select="onCountrySelect" />
        </div>
      </section>
    </div>

    <!-- Row 4 — Sources + Grades -->
    <div class="g2">
      <section class="card">
        <div class="card-head"><h3 class="card-title">{{ t('dashboard.sourceTitle') }}</h3><p class="card-sub">{{ t('dashboard.sourceSub') }}</p></div>
        <div class="card-body">
          <LoadingState v-if="srcAsync.loading.value" :lines="4" />
          <ErrorState v-else-if="srcAsync.error.value" :error="srcAsync.error.value" :on-retry="srcAsync.run" />
          <EmptyState v-else-if="!srcAsync.data.value?.total" :title="t('dashboard.sourceEmpty')" />
          <template v-else>
            <BarList :items="sourceItems" :total="srcAsync.data.value!.total" :label="t('dashboard.sourceTitle')" :is-row-clickable="(r) => r.key !== 'OTHER'" @select="onSourceSelect" />
            <p class="muted small">{{ t('dashboard.sourceAttr', { text: srcAsync.data.value!.attribution, link: t('dashboard.sourceLink') }) }}</p>
          </template>
        </div>
      </section>
      <section class="card">
        <div class="card-head"><h3 class="card-title">{{ t('dashboard.gradeTitle') }}</h3><p class="card-sub">{{ t('dashboard.gradeSub') }}</p></div>
        <div class="card-body">
          <LoadingState v-if="gradeAsync.loading.value" :lines="4" />
          <ErrorState v-else-if="gradeAsync.error.value" :error="gradeAsync.error.value" :on-retry="gradeAsync.run" />
          <EmptyState v-else-if="!gradeAsync.data.value?.total" :title="t('dashboard.gradeEmpty')" />
          <template v-else>
            <DonutChart :items="gradeItems" :total="gradeAsync.data.value!.total" :label="t('dashboard.gradeTitle')" @select="onGradeSelect" />
            <p class="muted small">{{ t('dashboard.gradeHint') }}</p>
          </template>
        </div>
      </section>
    </div>

    <!-- Row 5 — Activities + Follow-ups -->
    <div class="g2">
      <section class="card">
        <div class="card-head">
          <div class="card-head__row">
            <div><h3 class="card-title">{{ t('dashboard.activitiesTitle') }}</h3><p class="card-sub">{{ t('dashboard.activitiesSub') }}</p></div>
            <button type="button" class="btn btn-text btn-sm" @click="nav('/followup/history')">{{ t('dashboard.activitiesHistory') }}</button>
          </div>
        </div>
        <div class="card-body">
          <LoadingState v-if="actAsync.loading.value" :lines="4" />
          <ErrorState v-else-if="actAsync.error.value" :error="actAsync.error.value" :on-retry="actAsync.run" />
          <EmptyState v-else-if="!actAsync.data.value?.length" :title="t('dashboard.activitiesEmpty')" />
          <ActivityFeed v-else :items="actAsync.data.value!" @click="onActivityClick" />
        </div>
      </section>
      <section class="card">
        <div class="card-head">
          <div class="card-head__row">
            <div><h3 class="card-title">{{ t('dashboard.followupTitle') }}</h3><p class="card-sub">{{ t('dashboard.followupSub') }}</p></div>
            <button type="button" class="btn btn-text btn-sm" @click="nav('/followup/today')">{{ t('dashboard.followupCenter') }}</button>
          </div>
        </div>
        <div class="card-body">
          <LoadingState v-if="fuAsync.loading.value" :lines="3" />
          <ErrorState v-else-if="fuAsync.error.value" :error="fuAsync.error.value" :on-retry="fuAsync.run" />
          <FollowupPanel v-else-if="fuAsync.data.value" :data="fuAsync.data.value" @navigate="nav" />
        </div>
      </section>
    </div>

    <!-- Row 6 — Funnel -->
    <section class="card">
      <div class="card-head"><h3 class="card-title">{{ t('dashboard.funnelTitle') }}</h3><p class="card-sub">{{ t('dashboard.funnelSub') }}</p></div>
      <div class="card-body">
        <LoadingState v-if="convAsync.loading.value" :lines="2" />
        <ErrorState v-else-if="convAsync.error.value" :error="convAsync.error.value" :on-retry="convAsync.run" />
        <EmptyState v-else-if="!convAsync.data.value?.stages[0]?.count" :title="t('dashboard.funnelEmpty')" />
        <template v-else>
          <FunnelChart :stages="funnelStages" :label="t('dashboard.funnelTitle')" @select="onFunnelSelect" />
          <p class="muted small">{{ t('dashboard.funnelNote', { mapping: convAsync.data.value!.mapping, cohort: convAsync.data.value!.cohort, excluded: convAsync.data.value!.excluded }) }}</p>
        </template>
      </div>
    </section>
  </div>
</template>

<style scoped>
.dash { display: flex; flex-direction: column; gap: 16px; padding: 24px; overflow-x: hidden; }
.g2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
.range-seg { display: flex; gap: 2px; }
.seg-btn { padding: 4px 10px; font-size: 13px; border: 1px solid var(--pcb-border); border-radius: var(--pcb-radius-sm); background: none; cursor: pointer; color: var(--pcb-text); }
.seg-btn--on { background: var(--pcb-primary); color: #fff; border-color: var(--pcb-primary); }
.seg-btn:focus-visible { outline: 2px solid var(--pcb-primary); outline-offset: 2px; }
.dash-alert { display: flex; align-items: center; gap: 8px; padding: 10px 16px; background: #fef3c7; border: 1px solid #fcd34d; border-radius: var(--pcb-radius); font-size: 14px; }
.dash-alert__link { margin-left: auto; font-size: 14px; font-weight: 500; color: var(--pcb-primary); background: none; border: none; cursor: pointer; text-decoration: underline; }
.dash-loading { padding: 24px; }
.card { background: var(--pcb-card-bg); border: 1px solid var(--pcb-border); border-radius: var(--pcb-radius); overflow: hidden; }
.card-head { padding: 16px 20px 0; }
.card-head__row { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.card-title { margin: 0 0 4px; font-size: 15px; font-weight: 600; }
.card-sub { margin: 0; font-size: 13px; color: var(--pcb-text-secondary); }
.card-body { padding: 12px 20px 20px; }
.chart-summary { margin: 0 0 8px; font-size: 14px; color: var(--pcb-text-secondary); }
.muted { color: var(--pcb-text-secondary); }
.small { font-size: 12px; }
@media (max-width: 1024px) { .g2 { grid-template-columns: 1fr; } }
@media (max-width: 390px) { .dash { padding: 16px; gap: 12px; } }
</style>
