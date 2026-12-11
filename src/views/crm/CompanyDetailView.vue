<template>
  <div class="cd">
    <LoadingState v-if="loading && !company" :rows="8" />
    <EmptyState
      v-else-if="notFound"
      :title="t('crm.detail.notFoundTitle')"
      :description="t('crm.detail.notFoundDesc', { id: route.params.id })"
      :action-text="t('crm.detail.backToList')"
      @action="backToList"
    />
    <ErrorState v-else-if="error" :error="error" @retry="reload" />

    <template v-else-if="company">
      <CompanyDetailHeader
        :company="company"
        @edit="openEdit"
        @add-contact="openContact"
        @change-status="askStatus"
        @archive="archiveOpen = true"
        @restore="restore"
        @open-merged="openCompany"
      />

      <CompanyInfoCard :company="company" />

      <section class="card tabs">
        <el-tabs v-model="tab">
          <el-tab-pane v-for="tb in TABS" :key="tb.key" :label="t(tb.labelKey)" :name="tb.key" lazy>
            <component
              :is="tb.component"
              v-if="tab === tb.key"
              :key="`${tb.key}-${rev}-${company.id}`"
              :company="company"
              @changed="onTabChanged"
              @open-tab="setTab"
              @add-contact="openContact"
            />
          </el-tab-pane>
        </el-tabs>
      </section>

      <CompanyFormDialog v-model="formOpen" :company="company" @saved="afterSave" @stale="afterStale" />
      <ContactFormDialog
        v-model="contactOpen"
        :company-id="company.id"
        :company-name="company.companyName"
        :contact="null"
        @saved="afterContact"
      />
      <StatusChangeDialog
        v-model="statusOpen"
        :company-id="company.id"
        :company-name="company.companyName"
        :from="company.leadStatus"
        :to="pendingStatus"
        :open-followups="company.openFollowups"
        :version="company.version"
        @changed="afterStatus"
      />
      <ArchiveCompanyDialog v-model="archiveOpen" :company="company" @archived="afterArchive" />
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * Company Detail (T10; prototype `PCB_VIEWS.companyDetail`).
 *
 * - One request for the record; the header, info card and every tab read that same snapshot, so the
 *   version shown in the header is the one an edit sends back (optimistic lock).
 * - The active tab lives in `?tab=` (deep links / back / forward); each tab is a separate async
 *   component, so its data is only loaded when the tab is opened.
 * - REPLIED cannot be chosen (set by real replies only); LOST / NURTURE / DO_NOT_CONTACT ask for a
 *   reason; Send Email stays disabled until the composer arrives (T12).
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import LoadingState from '@/components/common/LoadingState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import CompanyDetailHeader from '@/components/crm/CompanyDetailHeader.vue'
import CompanyInfoCard from '@/components/crm/CompanyInfoCard.vue'
import CompanyFormDialog from '@/components/crm/CompanyFormDialog.vue'
import ContactFormDialog from '@/components/crm/ContactFormDialog.vue'
import StatusChangeDialog from '@/components/crm/StatusChangeDialog.vue'
import ArchiveCompanyDialog from '@/components/crm/ArchiveCompanyDialog.vue'
import '@/components/crm/crm-tabs.css'
import { useAsync } from '@/composables/useAsync'
import { useQuerySync } from '@/composables/useQuerySync'
import { useConfirm } from '@/composables/useConfirm'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import type { CompanyDetail, CompanyUpdateResult, ContactRow, LeadStatus } from '@/types'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const confirm = useConfirm()

/** Tab keys are also the URL values (`?tab=trade-records`). */
const TABS = [
  { key: 'overview', labelKey: 'crm.enum.tab.overview', component: defineAsyncComponent(() => import('@/components/crm/CompanyOverviewTab.vue')) },
  { key: 'contacts', labelKey: 'crm.enum.tab.contacts', component: defineAsyncComponent(() => import('@/components/crm/CompanyContactsTab.vue')) },
  { key: 'trade-records', labelKey: 'crm.enum.tab.tradeRecords', component: defineAsyncComponent(() => import('@/components/crm/CompanyTradeTab.vue')) },
  { key: 'email-history', labelKey: 'crm.enum.tab.emailHistory', component: defineAsyncComponent(() => import('@/components/crm/CompanyEmailsTab.vue')) },
  { key: 'follow-up', labelKey: 'crm.enum.tab.followUp', component: defineAsyncComponent(() => import('@/components/crm/CompanyFollowupTab.vue')) },
  { key: 'data-sources', labelKey: 'crm.enum.tab.dataSources', component: defineAsyncComponent(() => import('@/components/crm/CompanySourcesTab.vue')) },
  { key: 'ai-analysis', labelKey: 'crm.enum.tab.aiAnalysis', component: defineAsyncComponent(() => import('@/components/crm/CompanyAiTab.vue')) },
  { key: 'activity-timeline', labelKey: 'crm.enum.tab.activityTimeline', component: defineAsyncComponent(() => import('@/components/crm/CompanyTimelineTab.vue')) }
]

const { state } = useQuerySync({ tab: 'overview' }, { history: 'push' })

const tab = computed<string>({
  get: () => (TABS.some((x) => x.key === state.tab) ? state.tab : 'overview'),
  set: (value) => {
    state.tab = value
  }
})

// 路由参数必须保持字符串：Snowflake ID（如 2131448903029665794）超出 JS 安全整数范围，
// 转 Number 会静默改写末位（Q-11 深链接测出来的真实缺陷），导致详情 404。
const id = computed(() => String(route.params.id))
const badId = computed(() => !/^\d+$/.test(id.value) || id.value === '0')

const { data: company, error, loading, run } = useAsync((companyId: string) => companiesApi.get(companyId))
const notFound = computed(() => badId.value || error.value?.code === 404)

/** Bumped after every write so the open tab remounts with fresh data. */
const rev = ref(0)

function reload(): void {
  if (badId.value) return
  void run(id.value)
}

watch(
  id,
  () => {
    rev.value++
    reload()
  },
  { immediate: true }
)

function setTab(key: string): void {
  state.tab = key
}
function backToList(): void {
  void router.push('/crm/companies')
}
function openCompany(companyId: number | string): void {
  void router.push(`/crm/companies/${companyId}`)
}

// ---------------------------------------------------------------- dialogs

const formOpen = ref(false)
const contactOpen = ref(false)
const statusOpen = ref(false)
const archiveOpen = ref(false)
const pendingStatus = ref<LeadStatus>('NEW')

function openEdit(): void {
  formOpen.value = true
}
function openContact(): void {
  contactOpen.value = true
}
function askStatus(status: LeadStatus): void {
  pendingStatus.value = status
  statusOpen.value = true
}

function onTabChanged(): void {
  rev.value++
  reload()
}

function afterSave(saved: CompanyDetail): void {
  formOpen.value = false
  rev.value++
  void run(String(saved.id))
}
function afterStale(): void {
  formOpen.value = false
  rev.value++
  reload()
}
function afterContact(_contact: ContactRow): void {
  contactOpen.value = false
  rev.value++
  reload()
}
function afterStatus(_result: CompanyUpdateResult): void {
  statusOpen.value = false
  rev.value++
  reload()
}
function afterArchive(): void {
  rev.value++
  reload()
}

async function restore(): Promise<void> {
  if (!company.value) return
  const okToRestore = await confirm({
    title: t('crm.companies.restoreTitle'),
    message: t('crm.companies.restoreMessage', { name: company.value.companyName }),
    detail: t('crm.companies.restoreDetail'),
    confirmText: t('crm.companies.restoreConfirm')
  })
  if (!okToRestore) return
  try {
    await companiesApi.restore(company.value.id)
    ElMessage.success(t('crm.companies.restored', { name: company.value.companyName }))
    rev.value++
    reload()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}
</script>

<style scoped>
.cd {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
/* Element Plus wraps icon + label in one <span>; space them inside it. */
.cd :deep(.el-button > span) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  padding: 8px 20px 20px;
  /* Flex item: let the tab tables scroll inside instead of widening the page. */
  min-width: 0;
}
.tabs :deep(.el-tabs__header) {
  margin-bottom: 16px;
}
.tabs :deep(.el-tabs__item) {
  height: 40px;
  font-size: 13.5px;
}
</style>
