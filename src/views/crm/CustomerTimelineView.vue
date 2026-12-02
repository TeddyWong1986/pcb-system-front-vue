<template>
  <div class="crm-timeline">
    <PageHeader :title="t('crm.customerTimeline.title')" :subtitle="t('crm.customerTimeline.subtitle')" />

    <section class="card picker">
      <div class="picker__row">
        <div class="picker__field">
          <label class="picker__label">{{ t('crm.customerTimeline.company') }}</label>
          <CompanySelector
            :model-value="companyId"
            :placeholder="t('crm.customerTimeline.selectCompany')"
            :label="t('crm.customerTimeline.selectCompany')"
            @select="onSelect"
          />
        </div>
        <div v-if="company" class="picker__cur">
          <StatusTag :value="String(company.id)" :label="company.companyName" tone="info" />
          <RouterLink class="link small" :to="`/crm/companies/${company.id}`">
            {{ t('crm.customerTimeline.openDetail') }} <ChevronRight :size="12" aria-hidden="true" />
          </RouterLink>
          <el-button link size="small" @click="clear">{{ t('crm.customerTimeline.clear') }}</el-button>
        </div>
      </div>
    </section>

    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="loadCompany" />

    <template v-else-if="notFound">
      <section class="card">
        <EmptyState
          :title="t('crm.customerTimeline.notFoundTitle')"
          :description="t('crm.customerTimeline.notFoundDesc', { id: companyId })"
          :action-text="t('crm.customerTimeline.chooseAnother')"
          @action="clear"
        />
      </section>
    </template>

    <template v-else-if="company">
      <section class="card">
        <div class="card__head">
          <h3 class="card__title">{{ t('crm.customerTimeline.stage') }}</h3>
          <div class="card__tags">
            <GradeTag :grade="company.leadGrade" />
            <StatusTag :value="company.leadStatus" :options="LEAD_STATUS_OPTIONS" />
            <StatusTag v-if="company.archived" value="ARCHIVED" :label="t('crm.contacts.archivedTag')" tone="neutral" />
          </div>
        </div>
        <CompanyStageBar :stage="company.stage" />
      </section>

      <section class="card">
        <div class="card__head">
          <h3 class="card__title">{{ t('crm.customerTimeline.timelineTitle') }}</h3>
          <span class="small muted">{{ t('crm.customerTimeline.timelineHint') }}</span>
        </div>
        <CompanyTimelineTab :company="company" />
      </section>
    </template>

    <section v-else class="card">
      <div class="card__head">
        <h3 class="card__title">{{ t('crm.customerTimeline.recentTitle') }}</h3>
      </div>
      <LoadingState v-if="recentLoading" :rows="3" />
      <ErrorState v-else-if="recentError" :error="recentError" @retry="loadRecent" />
      <EmptyState v-else-if="!recent.length" :title="t('crm.customerTimeline.recentEmpty')" />
      <div v-else class="recent">
        <button v-for="c in recent" :key="c.id" type="button" class="recent__item" @click="open(c.id)">
          <b>{{ c.companyName }}</b>
          <span class="recent__tags">
            <GradeTag :grade="c.leadGrade" />
            <StatusTag :value="c.leadStatus" :options="LEAD_STATUS_OPTIONS" />
          </span>
          <span class="small muted">{{ t('crm.customerTimeline.updated', { date: fmtDateTime(c.updatedAt) }) }}</span>
        </button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
/**
 * Customer Timeline (T11; prototype pages-crm.js `customerTimeline`).
 *
 * One customer at a time (`?company=`), with the stage bar and the full merged timeline (discovery,
 * CRM changes, emails, follow-ups, trade evidence, AI runs, sales). Without a selection it lists the
 * companies that changed most recently. The timeline itself is the shared T10 component, so it looks
 * and filters exactly like the company detail tab.
 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import CompanySelector from '@/components/common/CompanySelector.vue'
import CompanyStageBar from '@/components/crm/CompanyStageBar.vue'
import CompanyTimelineTab from '@/components/crm/CompanyTimelineTab.vue'
import { useQuerySync } from '@/composables/useQuerySync'
import { companiesApi } from '@/api/modules/companies'
import { toApiError, type ApiError } from '@/api/errors'
import { LEAD_STATUS_OPTIONS } from '@/utils/constants'
import { fmtDateTime } from '@/utils/format'
import type { CompanyDetail, CompanyListItem, CompanyRow } from '@/types'

const { t } = useI18n()
const { state } = useQuerySync({ company: '' })

const companyId = ref<number | null>(null)
const company = ref<CompanyDetail | null>(null)
const loading = ref(false)
const error = ref<ApiError | null>(null)
const notFound = ref(false)
const recent = ref<CompanyRow[]>([])
const recentLoading = ref(false)
const recentError = ref<ApiError | null>(null)

async function loadRecent(): Promise<void> {
  recentLoading.value = true
  recentError.value = null
  try {
    recent.value = (await companiesApi.list({ sort: 'updatedAt,desc', size: 8 })).records
  } catch (e: unknown) {
    recent.value = []
    recentError.value = toApiError(e)
  } finally {
    recentLoading.value = false
  }
}

async function loadCompany(): Promise<void> {
  const id = companyId.value
  if (id === null) {
    company.value = null
    notFound.value = false
    error.value = null
    loading.value = false
    return
  }
  loading.value = true
  error.value = null
  notFound.value = false
  try {
    company.value = await companiesApi.get(id)
  } catch (e: unknown) {
    company.value = null
    const err = toApiError(e)
    if (err.code === 404) notFound.value = true
    else error.value = err
  } finally {
    loading.value = false
  }
}

watch(
  () => state.company,
  (value) => {
    const id = value ? Number(value) : null
    companyId.value = id !== null && Number.isFinite(id) ? id : null
    void loadCompany()
    if (companyId.value === null) void loadRecent()
  },
  { immediate: true }
)

function onSelect(item: CompanyListItem | null): void {
  state.company = item ? String(item.id) : ''
}

function open(id: number): void {
  state.company = String(id)
}

function clear(): void {
  state.company = ''
}
</script>

<style scoped>
.crm-timeline {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  padding: 14px 16px;
  min-width: 0;
}
.picker__row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}
.picker__field {
  flex: 1;
  min-width: 240px;
  max-width: 480px;
}
.picker__label {
  display: block;
  margin-bottom: 4px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--pcb-text-secondary);
}
.picker__cur {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding-bottom: 2px;
}
.card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
.card__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-left: auto;
}
.recent {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.recent__item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 10px;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm, 6px);
  background: #fff;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.recent__item:hover {
  border-color: var(--pcb-primary);
}
.recent__item b {
  font-weight: 500;
  overflow-wrap: anywhere;
}
.recent__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--pcb-primary);
  text-decoration: none;
}
.link:hover {
  text-decoration: underline;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
@media (max-width: 1024px) {
  .recent {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .recent {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
