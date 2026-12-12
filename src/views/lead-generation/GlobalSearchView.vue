<template>
  <div class="gs">
    <PageHeader :title="t('leadgen.search.title')" :subtitle="t('leadgen.search.subtitle')">
      <template #actions>
        <el-button @click="go('/lead-generation/history')">
          <Clock :size="14" aria-hidden="true" /> {{ t('menu.page.searchHistory') }}
        </el-button>
        <el-button @click="go('/lead-generation/tasks')">
          <List :size="14" aria-hidden="true" /> {{ t('menu.page.crawlTasks') }}
        </el-button>
      </template>
    </PageHeader>

    <!-- Search criteria -->
    <section class="card">
      <div class="card-head">
        <h3 class="card-title">{{ t('leadgen.criteria.title') }}</h3>
        <span class="muted small"><span class="req">*</span> {{ t('leadgen.criteria.requiredNote') }}</span>
      </div>
      <form class="crit" novalidate @submit.prevent="submit">
        <div class="field">
          <label for="crit-country">{{ t('leadgen.criteria.country') }} <span class="req">*</span></label>
          <el-select id="crit-country" v-model="form.country" :placeholder="t('leadgen.criteria.select')" :aria-label="t('leadgen.criteria.country')" filterable>
            <el-option v-for="c in COUNTRY_OPTIONS" :key="c.code" :label="`${c.name} (${c.code})`" :value="c.code" />
          </el-select>
          <p v-if="errors.country" class="field-err" role="alert">{{ errors.country }}</p>
        </div>
        <div class="field">
          <label for="crit-region">{{ t('leadgen.criteria.region') }}</label>
          <el-input id="crit-region" v-model="form.region" :maxlength="100" :placeholder="t('leadgen.criteria.regionPlaceholder')" />
        </div>
        <div class="field">
          <label for="crit-keyword">{{ t('leadgen.criteria.keyword') }} <span class="req">*</span></label>
          <el-input id="crit-keyword" v-model="form.keyword" :maxlength="200" :placeholder="t('leadgen.criteria.keywordPlaceholder')" />
          <p v-if="errors.keyword" class="field-err" role="alert">{{ errors.keyword }}</p>
        </div>
        <div class="field">
          <label for="crit-industry">{{ t('leadgen.criteria.industry') }}</label>
          <el-select id="crit-industry" v-model="form.industry" :placeholder="t('leadgen.criteria.any')" clearable :aria-label="t('leadgen.criteria.industry')">
            <el-option v-for="i in INDUSTRY_OPTIONS" :key="i" :label="i" :value="i" />
          </el-select>
        </div>
        <div class="field">
          <label for="crit-product">{{ t('leadgen.criteria.product') }}</label>
          <el-select id="crit-product" v-model="form.product" :placeholder="t('leadgen.criteria.any')" clearable :aria-label="t('leadgen.criteria.product')">
            <el-option v-for="p in PRODUCT_OPTIONS" :key="p" :label="p" :value="p" />
          </el-select>
        </div>
        <div class="field">
          <label for="crit-type">{{ t('leadgen.criteria.companyType') }}</label>
          <el-select id="crit-type" v-model="form.companyType" :placeholder="t('leadgen.criteria.any')" clearable :aria-label="t('leadgen.criteria.companyType')">
            <el-option v-for="c in COMPANY_TYPE_OPTIONS" :key="c" :label="c" :value="c" />
          </el-select>
        </div>
        <div class="field">
          <label for="crit-limit">{{ t('leadgen.criteria.limit') }} <span class="req">*</span></label>
          <el-input id="crit-limit" v-model="form.limit" type="number" :min="1" :max="500" :step="1" />
          <p v-if="errors.limit" class="field-err" role="alert">{{ errors.limit }}</p>
        </div>
        <div class="field">
          <span class="field-label">{{ t('leadgen.criteria.filters') }}</span>
          <div class="crit-checks">
            <el-checkbox v-model="form.websiteRequired">{{ t('leadgen.criteria.websiteRequired') }}</el-checkbox>
            <el-checkbox v-model="form.emailRequired">{{ t('leadgen.criteria.emailRequired') }}</el-checkbox>
          </div>
        </div>
        <div class="field crit-sources">
          <span class="field-label">
            {{ t('leadgen.criteria.source') }} <span class="req">*</span>
            <span class="muted small">— {{ t('leadgen.criteria.sourceNote') }}</span>
          </span>
          <LoadingState v-if="sourcesAsync.loading.value && !sourcesAsync.data.value" :lines="1" />
          <ErrorState v-else-if="sourcesAsync.error.value" :error="sourcesAsync.error.value" @retry="() => sourcesAsync.run()" />
          <SourceChips v-else-if="sourcesAsync.data.value" v-model="selectedSources" :sources="sourcesAsync.data.value" :error="errors.sources" />
          <p v-if="errors.sources" class="field-err" role="alert">{{ errors.sources }}</p>
        </div>
        <div class="crit-actions">
          <span class="muted small crit-demo-hint">
            <Info :size="13" aria-hidden="true" /> {{ t('leadgen.criteria.demoHint') }}
          </span>
          <span class="spacer" />
          <el-button type="button" @click="resetForm">
            <RefreshCw :size="14" aria-hidden="true" /> {{ t('common.ui.reset') }}
          </el-button>
          <el-button type="primary" native-type="submit" :loading="submitting">
            <Search :size="14" aria-hidden="true" /> {{ t('leadgen.search.button') }}
          </el-button>
        </div>
      </form>
    </section>

    <!-- Task status strip -->
    <template v-if="current">
      <LoadingState v-if="statusLoading && !statusData" :lines="4" class="card card-pad" />
      <ErrorState
        v-else-if="statusError"
        class="card card-pad"
        :error="statusError"
        @retry="() => showSearch(current)"
      />
      <SearchTaskStatus v-else-if="statusData" :data="statusData" @open-tasks="go(`/lead-generation/tasks?search=${statusData.search.id}`)" @details="openDetails" @logs="openLogs" @changed="onStatusChanged" />
    </template>

    <!-- Results -->
    <template v-if="statusLoading && current">
      <div class="card card-pad"><LoadingState :lines="4" /></div>
    </template>
    <template v-else-if="statusData">
      <!-- Tasks still running: collecting panel; the table loads when they finish (or on demand). -->
      <section v-if="!resultsShown" class="card">
        <div class="card-body collecting">
          <Clock :size="22" aria-hidden="true" />
          <h4>{{ t('leadgen.collecting.title') }}</h4>
          <p class="small muted">{{ t('leadgen.collecting.note', { stored: storedSoFar }) }}</p>
          <el-button size="small" @click="showPartialResults">{{ t('leadgen.collecting.showSoFar') }}</el-button>
        </div>
      </section>
      <SearchResultsCard v-else ref="resultsRef" :search="statusData.search" :any-failed="anyFailed" :partial="partial" />
    </template>
    <section v-else-if="!current" class="card">
      <div class="card-body collecting">
        <EmptyState
          :title="t('leadgen.results.idleTitle')"
          :description="t('leadgen.results.idleDesc')"
          :action-text="t('leadgen.results.idleAction')"
          @action="go('/lead-generation/history')"
        />
      </div>
    </section>

    <TaskDetailDrawer v-model="detailOpen" :task-id="detailId" @changed="onStatusChanged" @logs="openLogsById" />
    <TaskLogsDrawer v-model="logsOpen" :task-id="logsId" />
  </div>
</template>

<script setup lang="ts">
/**
 * Global Search (T08; prototype pages-leadgen.js `globalSearch`): criteria form with capability
 * chips, async search tasks (one task per selected source, TBD-03), polling while tasks run and
 * the results table with the idempotent import. URL: ?search= restores a search, ?rerun= pre-fills
 * the criteria from a previous search. Demo triggers: "zero" → 0 results, "fail" → timeout.
 */
import { computed, onActivated, onDeactivated, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Clock, Info, List, RefreshCw, Search } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import SourceChips from '@/components/leadgen/SourceChips.vue'
import SearchTaskStatus from '@/components/leadgen/SearchTaskStatus.vue'
import SearchResultsCard from '@/components/leadgen/SearchResultsCard.vue'
import TaskDetailDrawer from '@/components/leadgen/TaskDetailDrawer.vue'
import TaskLogsDrawer from '@/components/leadgen/TaskLogsDrawer.vue'
import { useQuerySync } from '@/composables/useQuerySync'
import { usePolling } from '@/composables/usePolling'
import { useAsync } from '@/composables/useAsync'
import { leadgenApi } from '@/api/modules/leadgen'
import { toApiError, type ApiError } from '@/api/errors'
import { errMsg, idem, isRunning } from '@/components/leadgen/helpers'
import { COMPANY_TYPE_OPTIONS, COUNTRY_OPTIONS, INDUSTRY_OPTIONS, PRODUCT_OPTIONS } from '@/utils/constants'
import type { CrawlTaskView, SearchWithTasks } from '@/types'

const { t } = useI18n()
const router = useRouter()
function go(path: string): void {
  void router.push(path)
}

// --- URL state (?search= / ?rerun=) ---
const { state } = useQuerySync({ search: '', rerun: '' })

// --- sources + criteria ---
const sourcesAsync = useAsync(() => leadgenApi.listSources())
const selectedSources = ref<string[]>([])
const DEF = {
  country: 'DE',
  region: '',
  keyword: 'PCB Manufacturer',
  industry: 'Electronics Manufacturing',
  product: 'PCB / PCBA',
  companyType: 'PCB Manufacturer',
  limit: '100',
  websiteRequired: true,
  emailRequired: false
}
const form = reactive({ ...DEF, sources: [] as string[] })
const errors = reactive({ country: '', keyword: '', limit: '', sources: '' })
const submitting = ref(false)

function setForm(v: Partial<typeof DEF> & { sources?: string[] }): void {
  form.country = v.country ?? ''
  form.region = v.region ?? ''
  form.keyword = v.keyword ?? ''
  form.industry = v.industry ?? ''
  form.product = v.product ?? ''
  form.companyType = v.companyType ?? ''
  form.limit = v.limit ?? ''
  form.websiteRequired = !!v.websiteRequired
  form.emailRequired = !!v.emailRequired
  selectedSources.value = [...(v.sources ?? [])]
  errors.country = ''
  errors.keyword = ''
  errors.limit = ''
  errors.sources = ''
}
setForm(DEF)

function resetForm(): void {
  setForm(DEF)
  void ElMessage({ type: 'info', message: t('leadgen.criteria.resetToast') })
}

// Drop unusable sources from the selection (they cannot be selected anyway).
watch(
  () => sourcesAsync.data.value,
  (sources) => {
    if (!sources) return
    const usable = new Set(sources.filter((s) => s.usable).map((s) => s.id))
    selectedSources.value = selectedSources.value.filter((id) => usable.has(id))
  }
)

// --- search status + polling ---
const current = ref('')
const statusData = shallowRef<SearchWithTasks | null>(null)
const statusError = shallowRef<ApiError | null>(null)
const statusLoading = ref(false)
const lastTerminal = ref(false)
const resultsShown = ref(false)
const partial = ref(false)
const resultsRef = ref<InstanceType<typeof SearchResultsCard> | null>(null)

const poll = usePolling(
  async () => {
    if (!current.value) return false
    await loadStatus()
    if (statusError.value) return true // keep retrying; the strip shows the refresh error
    return statusData.value?.search.status === 'RUNNING'
  },
  { interval: 900, immediate: false }
)

const storedSoFar = computed(() => statusData.value?.tasks.reduce((sum, task) => sum + task.stored, 0) ?? 0)
const anyFailed = computed(() =>
  statusData.value?.tasks.some((task) => task.status === 'FAILED' || task.status === 'PARTIAL_SUCCESS') ?? false
)
async function loadStatus(): Promise<void> {
  statusLoading.value = true
  try {
    const data = await leadgenApi.getSearch(current.value)
    statusData.value = data
    statusError.value = null
    afterStatus()
  } catch (e) {
    statusError.value = toApiError(e)
  } finally {
    statusLoading.value = false
  }
}

function afterStatus(): void {
  const status = statusData.value?.search.status
  if (status === 'RUNNING') {
    lastTerminal.value = false
    poll.start() // no-op when already running
    return
  }
  if (!lastTerminal.value) {
    lastTerminal.value = true
    resultsShown.value = true
    partial.value = false
  }
  poll.stop()
}

async function showSearch(id: string): Promise<void> {
  poll.stop()
  current.value = id
  lastTerminal.value = false
  resultsShown.value = false
  partial.value = false
  statusData.value = null
  await loadStatus()
}

function showPartialResults(): void {
  partial.value = true
  resultsShown.value = true
}

function onStatusChanged(): void {
  if (current.value) void loadStatus()
}

// --- details / logs drawers ---
const detailOpen = ref(false)
const detailId = ref('')
const logsOpen = ref(false)
const logsId = ref('')
function openDetails(task: CrawlTaskView): void {
  detailId.value = task.id
  detailOpen.value = true
}
function openLogs(task: CrawlTaskView): void {
  openLogsById(task.id)
}
function openLogsById(id: string): void {
  logsId.value = id
  logsOpen.value = true
}

// --- submit ---
async function submit(): Promise<void> {
  errors.country = form.country ? '' : t('leadgen.criteria.countryRequired')
  errors.keyword =
    form.keyword.trim().length >= 2 && form.keyword.trim().length <= 200 ? '' : t('leadgen.criteria.keywordInvalid')
  const limitNum = Number(form.limit)
  errors.limit =
    form.limit !== '' && Number.isInteger(limitNum) && limitNum >= 1 && limitNum <= 500
      ? ''
      : t('leadgen.criteria.limitInvalid')
  errors.sources = selectedSources.value.length ? '' : t('leadgen.criteria.sourceRequired')
  if (errors.country || errors.keyword || errors.limit || errors.sources) return

  submitting.value = true
  try {
    const data = await leadgenApi.createSearch({
      keyword: form.keyword.trim(),
      country: form.country,
      region: form.region.trim() || null,
      industry: form.industry || null,
      product: form.product || null,
      companyType: form.companyType || null,
      limit: limitNum,
      sources: selectedSources.value,
      filters: { websiteRequired: form.websiteRequired, emailRequired: form.emailRequired },
      idempotencyKey: idem()
    })
    void ElMessage.success(t('leadgen.search.acceptedToast', { id: data.search.id, tasks: data.tasks.length }))
    state.search = data.search.id
  } catch (e) {
    // J02: the API reports rejected sources in `details.fieldErrors[]` (D-M1-24). The prototype shape
    // was a bare array, which the mock still uses — accept both so neither breaks.
    const err = toApiError(e)
    const details: unknown = err.details
    const legacy = Array.isArray(details) ? details.map(String) : []
    const fieldErrors = err.fieldErrors.filter((item) => item.field === 'sources').map((item) => item.message)
    const messages = fieldErrors.length ? fieldErrors : legacy
    if (messages.length) {
      errors.sources = messages.join(' · ')
      void sourcesAsync.run()
    }
    void ElMessage.error(errMsg(e))
  } finally {
    submitting.value = false
  }
}

// --- URL integration ---
watch(
  () => state.search,
  (id) => {
    if (id && id !== current.value) void showSearch(id)
  },
  { immediate: true }
)

async function applyRerun(id: string): Promise<void> {
  try {
    const data = await leadgenApi.getSearch(id)
    const s = data.search
    setForm({
      country: s.countryCode,
      region: s.region ?? '',
      keyword: s.keyword,
      industry: s.industry ?? '',
      product: s.product ?? '',
      companyType: s.companyType ?? '',
      limit: String(s.limit),
      websiteRequired: s.filters.websiteRequired,
      emailRequired: s.filters.emailRequired,
      sources: s.sources
    })
    void ElMessage({ type: 'info', message: t('leadgen.search.rerunToast', { id: s.id }) })
  } catch (e) {
    void ElMessage.error(errMsg(e))
  }
  state.rerun = ''
}

onActivated(() => {
  void sourcesAsync.run()
  if (state.rerun) void applyRerun(state.rerun)
  if (!current.value) return
  // Coming back to the cached page: resume polling for running searches, refresh finished ones.
  if (!lastTerminal.value) poll.start()
  else if (resultsShown.value) resultsRef.value?.reload({ silent: true })
})

onDeactivated(() => poll.stop())
</script>

<style scoped>
.gs {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  overflow: hidden;
}
.card-pad {
  padding: 24px;
}
.card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 16px 20px 0;
}
.card-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 600;
}
.card-body {
  padding: 12px 20px 20px;
}
.crit {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px 16px;
  padding: 12px 20px 20px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.field label,
.field-label {
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
}
.field-err {
  margin: 0;
  font-size: 12px;
  color: var(--pcb-danger);
}
.crit-checks {
  display: flex;
  gap: 12px;
  min-height: 32px;
  align-items: center;
  flex-wrap: wrap;
}
.crit-sources {
  grid-column: 1 / -1;
}
.crit-actions {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.crit-demo-hint {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}
.spacer {
  flex: 1;
}
.req {
  color: var(--pcb-danger);
}
.collecting {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 24px 0;
  color: var(--pcb-text-secondary);
}
.collecting h4 {
  margin: 0;
  font-size: 14px;
  color: var(--pcb-text);
}
.muted {
  color: var(--pcb-text-secondary);
}
.small {
  font-size: 12px;
}
@media (max-width: 1100px) {
  .crit {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 760px) {
  .crit {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
