<script setup lang="ts">
/**
 * T15 AI Company Analysis (prototype pages-ai.js `pageCompanyAnalysis`).
 * Per-run description/products edits —the company record itself is never changed.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { FileSearch } from 'lucide-vue-next'
import AiToolNav from '@/components/ai/AiToolNav.vue'
import CompanySelector from '@/components/common/CompanySelector.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { aiApi } from '@/api/modules/ai'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import { fmtDateTime, fmtNumber } from '@/utils/format'
import type { CompanyAnalysis, CompanyDetail } from '@/types'

const { t } = useI18n()
const route = useRoute()

const company = ref<CompanyDetail | null>(null)
const products = ref('')
const description = ref('')
const includeTrades = ref(true)

const trades = ref<{ total: number; pcb: number } | null>(null)
const tradesLoading = ref(false)
const tradesError = ref('')

const meta = ref<AiMetaLite | null>(null)
const metaState = ref<'loading' | 'ok' | 'error'>('loading')
const metaError = ref('')

interface AiMetaLite {
  settings: { provider: string; model: string; promptVersion: string; runsToday: number; maxDailyRuns: number }
}

const result = ref<CompanyAnalysis | null>(null)
const analyzing = ref(false)
const runError = ref('')

const history = ref<CompanyAnalysis[]>([])
const historyState = ref<'loading' | 'ok' | 'error'>('loading')
const historyError = ref('')
const viewAnalysis = ref<CompanyAnalysis | null>(null)

const confidenceTone = computed(() =>
  result.value?.confidence === 'High' ? 'success' : result.value?.confidence === 'Medium' ? 'info' : 'warning'
)
const providerOff = computed(() => metaState.value === 'ok' && meta.value?.settings.provider === 'NONE')

async function loadMeta(): Promise<void> {
  metaState.value = 'loading'
  try {
    meta.value = (await aiApi.getMeta()) as unknown as AiMetaLite
    metaState.value = 'ok'
  } catch (e: unknown) {
    metaError.value = toApiError(e).message
    metaState.value = 'error'
  }
}

async function loadTrades(companyId: number): Promise<void> {
  tradesLoading.value = true
  tradesError.value = ''
  try {
    const page = await companiesApi.listTradeRecords(companyId, { page: 1, size: 200 })
    const records = page.records
    trades.value = { total: records.length, pcb: records.filter((r) => r.pcbRelevance === 'PCB_HS').length }
  } catch (e: unknown) {
    tradesError.value = toApiError(e).message
  } finally {
    tradesLoading.value = false
  }
}

async function loadHistory(companyId: number): Promise<void> {
  historyState.value = 'loading'
  try {
    const page = await companiesApi.listAnalyses(companyId)
    history.value = page.records
    historyState.value = 'ok'
  } catch (e: unknown) {
    historyError.value = toApiError(e).message
    historyState.value = 'error'
  }
}

async function onPick(c: unknown): Promise<void> {
  const picked = c as { id: number } | null
  company.value = null
  trades.value = null
  result.value = null
  viewAnalysis.value = null
  if (!picked) return
  try {
    const detail = await companiesApi.get(picked.id)
    company.value = detail
    products.value = detail.products ?? ''
    description.value = detail.description ?? ''
    void loadTrades(detail.id)
    void loadHistory(detail.id)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

function runType(type: 'analyze' | 'score'): void {
  void doRun(type)
}

async function doRun(kind: 'analyze' | 'score'): Promise<void> {
  if (!company.value || analyzing.value) return
  analyzing.value = true
  runError.value = ''
  try {
    const payload = {
      description: description.value || undefined,
      products: products.value || undefined,
      includeTrades: includeTrades.value
    }
    const res =
      kind === 'analyze'
        ? await aiApi.analyzeCompany(company.value.id, payload)
        : await aiApi.scoreCompany(company.value.id, payload)
    result.value = res
    void loadHistory(company.value.id)
  } catch (e: unknown) {
    runError.value = toApiError(e).message
  } finally {
    analyzing.value = false
  }
}

async function view(id: string): Promise<void> {
  try {
    viewAnalysis.value = await aiApi.getAnalysis(id)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

const initCompany = computed(() => {
  const id = Number(route.query.company)
  return Number.isFinite(id) && id > 0 ? id : undefined
})
if (initCompany.value) void onPick({ id: initCompany.value })
void loadMeta()

const sharedFields = computed(() =>
  company.value
    ? ['companyName', 'countryName', 'companyType', 'products', 'description', includeTrades.value ? 'tradeRecords(HS code, goods, value, dates)' : '']
        .filter(Boolean)
        .join(', ')
    : ''
)
</script>

<template>
  <div class="ai-page">
    <header class="page__head">
      <div>
        <h1 class="page__title"><FileSearch :size="18" aria-hidden="true" class="title-icon" />{{ t('ai.company.title') }}</h1>
        <p class="page__sub">{{ t('ai.company.subtitle') }}</p>
      </div>
    </header>

    <AiToolNav />

    <el-alert
      v-if="metaState === 'loading'"
      type="info"
      :closable="false"
      show-icon
      :title="t('ai.common.loading')"
      class="page__alert"
    />
    <el-alert v-else-if="metaState === 'error'" type="error" :closable="false" show-icon :title="metaError" class="page__alert" />
    <el-alert v-else-if="providerOff" type="warning" :closable="false" show-icon :title="t('ai.settings.notConfigured')" class="page__alert" />
    <el-alert v-else type="info" :closable="false" class="page__alert">
      <template #title>
        {{ t('ai.settings.provider') }}: <strong>{{ meta?.settings.provider }}</strong>
        · {{ t('ai.settings.model') }}: <strong>{{ meta?.settings.model }}</strong>
        · {{ t('ai.settings.runsToday') }}: {{ meta?.settings.runsToday }}/{{ meta?.settings.maxDailyRuns }}
        · <RouterLink to="/settings/ai" class="link">{{ t('ai.settings.openSettings') }}</RouterLink>
      </template>
    </el-alert>

    <div class="ai-grid">
      <el-card class="ai-card" shadow="never">
        <template #header>{{ t('ai.company.title') }}</template>
        <el-form label-position="top" @submit.prevent>
          <el-form-item :label="t('ai.common.company')" required>
            <CompanySelector :model-value="company?.id ?? undefined" :initial-id="initCompany" @select="onPick" />
            <div v-if="company" class="picked-row">
              <StatusTag :value="company.leadStatus" />
              <GradeTag :grade="company.leadGrade" />
              <span class="muted">{{ company.companyName }}</span>
            </div>
          </el-form-item>

          <template v-if="company">
            <el-alert type="info" :closable="false" :title="t('ai.company.note')" class="mb12" />
            <el-form-item :label="t('ai.company.website')">
              <el-input :model-value="company.website" readonly aria-readonly="true" />
            </el-form-item>
            <el-form-item :label="t('ai.company.products')">
              <el-input v-model="products" type="textarea" :rows="2" maxlength="300" :placeholder="t('ai.company.productsPh')" />
            </el-form-item>
            <el-form-item :label="t('ai.company.description')">
              <el-input v-model="description" type="textarea" :rows="5" maxlength="2000" :placeholder="t('ai.company.descriptionPh')" />
            </el-form-item>
            <el-form-item>
              <el-checkbox v-model="includeTrades">{{ t('ai.company.includeTrades') }}</el-checkbox>
              <div class="muted small">
                <template v-if="tradesLoading">{{ t('ai.common.loading') }}</template>
                <template v-else-if="tradesError">{{ tradesError }}</template>
                <template v-else>{{ t('ai.company.includeTradesSub', { total: trades?.total ?? 0, n: trades?.pcb ?? 0 }) }}</template>
              </div>
            </el-form-item>
            <p class="muted small">{{ t('ai.common.sharedFields', { fields: sharedFields }) }}</p>
            <el-button
              type="primary"
              :loading="analyzing"
              :aria-label="t('ai.common.analyze')"
              @click="runType('analyze')"
            >{{ analyzing ? t('ai.common.running') : t('ai.common.analyze') }}</el-button>
          </template>
          <p v-else class="muted">{{ t('ai.company.needCompany') }}</p>
        </el-form>
      </el-card>

      <div class="ai-result">
        <ErrorState v-if="runError" :message="runError" @retry="doRun('analyze')" />

        <el-card v-if="result" class="ai-card" shadow="never">
          <template #header>
            <div class="result-head">
              <span>{{ t('ai.company.result') }} · {{ result.id }}</span>
              <span class="result-head__tags">
                <el-tag :type="confidenceTone" size="small">{{ t('ai.common.confidence') }}: {{ result.confidence }}</el-tag>
                <el-tag v-if="result.suggestedGrade" size="small" type="success">{{ t('ai.common.suggestedGrade') }}: {{ result.suggestedGrade }}</el-tag>
              </span>
            </div>
          </template>

          <p class="muted small">{{ t('ai.company.inputs') }}: {{ result.inputs?.run ?? t('ai.company.inputsNone') }}</p>
          <dl class="kv">
            <dt>{{ t('ai.company.overview') }}</dt>
            <dd>{{ result.result.businessOverview }}</dd>
            <dt>{{ t('ai.company.pcb') }}</dt>
            <dd>{{ result.result.pcbRelevance }}</dd>
            <dt>{{ t('ai.company.pcba') }}</dt>
            <dd>{{ result.result.pcbaRelevance }}</dd>
            <dt>{{ t('ai.company.potential') }}</dt>
            <dd><el-tag v-for="p in result.result.potentialProducts" :key="p" size="small" class="mr4">{{ p }}</el-tag></dd>
            <dt>{{ t('ai.company.evidence') }}</dt>
            <dd>
              <template v-if="result.result.purchasingEvidence.length">
                <div v-for="ev in result.result.purchasingEvidence" :key="ev.id" class="ev-line">
                  <RouterLink v-if="ev.kind === 'TRADE'" :to="`/crm/trade-records?id=${ev.id}`" class="link">{{ ev.id }}</RouterLink>
                  <span v-else class="muted">{{ ev.id }}</span>
                  <span>{{ ev.text }}</span>
                </div>
              </template>
              <span v-else class="muted">{{ t('ai.company.noEvidence') }}</span>
            </dd>
            <dt>{{ t('ai.company.angle') }}</dt>
            <dd>{{ result.result.outreachAngle }}</dd>
            <dt>{{ t('ai.common.missing') }}</dt>
            <dd>
              <el-tag v-for="m in result.result.missingInformation" :key="m" type="warning" size="small" class="mr4">{{ m }}</el-tag>
              <span v-if="!result.result.missingInformation.length">{{ t('ai.common.none') }}</span>
            </dd>
          </dl>

          <p class="muted small runline">{{ t('ai.common.runLine', { run: result.inputs?.run ?? '—', model: result.model, prompt: result.promptVersion }) }}</p>

          <div class="btn-row">
            <RouterLink :to="`/ai/lead-scoring?company=${company?.id ?? ''}`">
              <el-button type="primary" plain>{{ t('ai.company.scoreBtn') }}</el-button>
            </RouterLink>
            <RouterLink :to="`/ai/email-generator?company=${company?.id ?? ''}`">
              <el-button plain>{{ t('ai.company.emailBtn') }}</el-button>
            </RouterLink>
            <RouterLink v-if="company" :to="`/crm/companies/${company.id}`">
              <el-button text>{{ t('ai.common.openCompany') }}</el-button>
            </RouterLink>
          </div>
        </el-card>

        <el-card class="ai-card" shadow="never">
          <template #header>{{ t('ai.common.history') }}</template>
          <p v-if="historyState === 'loading'" class="muted">{{ t('ai.common.loading') }}</p>
          <ErrorState v-else-if="historyState === 'error'" :message="historyError" @retry="company && loadHistory(company.id)" />
          <p v-else-if="!history.length" class="muted">{{ t('ai.common.historyEmpty') }}</p>
          <el-table v-else :data="history" size="small" :aria-label="t('ai.common.history')">
            <el-table-column prop="id" label="ID" width="100" />
            <el-table-column :label="t('ai.common.type')" width="140">
              <template #default="{ row }">{{ String(row.type).replace(/_/g, ' ').toLowerCase() }}</template>
            </el-table-column>
            <el-table-column :label="t('ai.common.time')" width="150">
              <template #default="{ row }">{{ fmtDateTime(row.createdAt) }}</template>
            </el-table-column>
            <el-table-column :label="t('ai.common.scoreLabel')" width="80">
              <template #default="{ row }">{{ fmtNumber(row.score?.total) }}</template>
            </el-table-column>
            <el-table-column :label="t('ai.common.view')">
              <template #default="{ row }">
                <el-button link type="primary" size="small" @click="view(row.id)">{{ t('ai.common.view') }}</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </div>
    </div>
  </div>
</template>

<style scoped>
:deep(.el-select) {
  max-width: 100%;
}
:deep(.el-table) {
  max-width: 100%;
}
.title-icon {
  vertical-align: -3px;
  margin-right: 6px;
}
.ai-grid > * {
  min-width: 0;
}
.ai-grid {
  display: grid;
  grid-template-columns: minmax(0, 420px) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.picked-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 6px;
  flex-wrap: wrap;
}
.mb12 {
  margin-bottom: 12px;
}
.mr4 {
  margin-right: 4px;
}
.muted {
  color: var(--el-text-color-secondary);
}
.small {
  font-size: 12px;
}
.kv {
  display: grid;
  grid-template-columns: 140px minmax(0, 1fr);
  gap: 8px 12px;
  margin: 12px 0;
  font-size: 13px;
}
.kv dt {
  color: var(--el-text-color-secondary);
}
.kv dd {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
}
.ev-line {
  display: flex;
  gap: 8px;
}
.runline {
  border-top: 1px dashed var(--el-border-color-lighter);
  padding-top: 8px;
}
.btn-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.result-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
@media (max-width: 900px) {
  .ai-grid > * {
  min-width: 0;
}
.ai-grid {
    grid-template-columns: 1fr;
  }
}
</style>
