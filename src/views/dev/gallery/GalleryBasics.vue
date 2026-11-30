<template>
  <section class="pcb-card gsec" aria-labelledby="g-basics">
    <h2 id="g-basics" class="pcb-card-title">{{ t('common.gallery.basics') }}</h2>

    <h3 class="gsec__h">PageHeader · AppBreadcrumb</h3>
    <div class="gsec__box">
      <AppBreadcrumb path="/crm/companies/1042" title-key="menu.page.companyDetail" />
      <PageHeader :title="t('menu.page.companies')" :subtitle="t('common.gallery.sample')">
        <template #actions>
          <el-button>{{ t('common.ui.exportButton') }}</el-button>
          <el-button type="primary">{{ t('common.ui.search') }}</el-button>
        </template>
      </PageHeader>
    </div>

    <h3 class="gsec__h">StatCard</h3>
    <div class="gsec__cards">
      <StatCard :label="t('menu.page.companies')" :value="86" :delta="4.2" :icon="Building2" clickable @click="note(t('menu.page.companies'))" />
      <StatCard :label="t('menu.page.contacts')" :value="128" :delta="-3" :icon="Users" />
      <StatCard :label="t('menu.page.sentEmails')" :value="12" :delta="null" :hint="t('common.ui.statNoBaselineHint')" />
      <StatCard :label="t('menu.page.inbox')" :value="null" :sub="t('common.gallery.sample')" />
      <StatCard :label="t('menu.page.emailPerf')" :na="t('common.ui.errorNoFallback')" />
    </div>
    <p class="gsec__note" aria-live="polite">{{ lastClick }}</p>

    <h3 class="gsec__h">StatusTag · GradeTag · RawValue</h3>
    <div class="gsec__row">
      <StatusTag v-for="s in LEAD_STATUSES" :key="s" :value="s" :options="LEAD_STATUS_OPTIONS" />
    </div>
    <div class="gsec__row">
      <StatusTag v-for="s in SEND_JOB" :key="s" :value="s" :options="SEND_JOB_STATUS_OPTIONS" />
      <StatusTag value="PARTIAL_SUCCESS" />
      <StatusTag :value="null" />
    </div>
    <div class="gsec__row">
      <GradeTag v-for="g in GRADES" :key="String(g)" :grade="g" />
      <RawValue value="  [DEMO] Müller GmbH  " />
      <RawValue :value="null" />
      <span class="gsec__raw"><RawValue value="very long raw value that is cut with an ellipsis in table cells" inline /></span>
    </div>

    <h3 class="gsec__h">StatusBar</h3>
    <StatusBar v-model="status" :items="statusItems" />
    <p class="gsec__note">{{ t('common.gallery.selectedValue', { value: status || t('common.ui.all') }) }}</p>

    <h3 class="gsec__h">LoadingState · EmptyState · ErrorState</h3>
    <div class="gsec__states">
      <div class="gsec__box"><LoadingState :rows="3" /></div>
      <div class="gsec__box"><EmptyState :description="t('common.ui.emptyHint')" :action-text="t('common.ui.reset')" @action="note(t('common.ui.reset'))" /></div>
      <div class="gsec__box"><ErrorState :error="demoError" @retry="note(t('common.ui.retry'))" /></div>
    </div>

    <h3 class="gsec__h">AppTimeline</h3>
    <div class="gsec__states">
      <div class="gsec__box"><AppTimeline :items="timeline" /></div>
      <div class="gsec__box"><AppTimeline :items="[]" /></div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Building2, Users } from 'lucide-vue-next'
import { ApiError } from '@/api/errors'
import { LEAD_STATUSES, LEAD_STATUS_OPTIONS, SEND_JOB_STATUS_OPTIONS, valuesOf } from '@/utils/constants'
import type { LeadGrade } from '@/types'
import AppBreadcrumb from '@/components/common/AppBreadcrumb.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import RawValue from '@/components/common/RawValue.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatusBar from '@/components/common/StatusBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import type { StatusBarItem, TimelineItem } from '@/components/common/types'

const { t } = useI18n()
const SEND_JOB = valuesOf(SEND_JOB_STATUS_OPTIONS)
const GRADES: (LeadGrade | null)[] = ['A', 'B', 'C', 'D', 'UNKNOWN', null]
const demoError = new ApiError({ code: 503, message: 'Mock adapter: simulated 503 Service Unavailable' })

const lastClick = ref('')
function note(label: string): void {
  lastClick.value = t('common.gallery.clicked', { label })
}

const status = ref('')
const statusItems = computed<StatusBarItem[]>(() => [
  { value: '', label: t('common.ui.all'), count: 86 },
  { value: 'RAW', label: t('common.enums.processingStatus.RAW'), count: 12 },
  { value: 'NORMALIZED', label: t('common.enums.processingStatus.NORMALIZED'), count: 0 },
  { value: 'IN_REVIEW', label: t('common.enums.processingStatus.IN_REVIEW'), count: null }
])

const DAY = 86_400_000
const now = Date.now()
const timeline: TimelineItem[] = [
  { id: 1, text: '[DEMO] Sample Electronics 01 · company added', at: now - 3 * DAY, meta: 'Google' },
  { id: 2, text: '[DEMO] Email accepted by SMTP', at: now - 2 * DAY, tone: 'success' },
  { id: 3, text: '[DEMO] Reply received — pending manual handling', at: now - DAY, tone: 'warning' },
  { id: 4, text: '[DEMO] Email send failed', at: now - 3600e3, tone: 'danger' }
]
</script>

<style scoped src="./gallery.css"></style>
