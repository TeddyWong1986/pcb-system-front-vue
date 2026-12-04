<script setup lang="ts">
/**
 * T15 AI Lead Scoring (prototype pages-ai.js `pageLeadScoring`).
 * 8 weighted factors — score + suggested grade; applying a grade is always an explicit action.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Gauge } from 'lucide-vue-next'
import AiToolNav from '@/components/ai/AiToolNav.vue'
import CompanySelector from '@/components/common/CompanySelector.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import { aiApi } from '@/api/modules/ai'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import { confirmDialog } from '@/composables/useConfirm'
import { fmtNumber } from '@/utils/format'
import type { AiMeta, CompanyAnalysis, ScoringConfig } from '@/types'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const config = ref<ScoringConfig | null>(null)
const meta = ref<AiMeta | null>(null)
const configState = ref<'loading' | 'ok' | 'error'>('loading')
const configError = ref('')

const company = ref<{ id: number; companyName: string; leadGrade: string | null } | null>(null)
const result = ref<CompanyAnalysis | null>(null)
const scoring = ref(false)
const runError = ref('')

async function loadConfig(): Promise<void> {
  configState.value = 'loading'
  try {
    const [cfg, m] = await Promise.all([aiApi.getScoringConfig(), aiApi.getMeta()])
    config.value = cfg
    meta.value = m
    configState.value = 'ok'
  } catch (e: unknown) {
    configError.value = toApiError(e).message
    configState.value = 'error'
  }
}

const providerOff = computed(() => configState.value === 'ok' && meta.value?.settings.provider === 'NONE')

async function onPick(c: unknown): Promise<void> {
  const picked = c as { id: number; companyName: string; leadGrade: string | null } | null
  company.value = picked
  result.value = null
  if (picked) void doScore()
}

async function doScore(): Promise<void> {
  if (!company.value || scoring.value) return
  scoring.value = true
  runError.value = ''
  try {
    result.value = await aiApi.scoreCompany(company.value.id, {})
  } catch (e: unknown) {
    runError.value = toApiError(e).message
  } finally {
    scoring.value = false
  }
}

async function applyGrade(): Promise<void> {
  if (!company.value || !result.value?.suggestedGrade) return
  const g = result.value.suggestedGrade
  const from = company.value.leadGrade || null
  const yes = await confirmDialog({
    title: t('ai.scoring.applyTitle'),
    message: t('ai.scoring.applyMessage', { from: from || t('ai.scoring.gradeUnknown'), g, id: result.value.id, score: result.value.score.total }),
    detail: t('ai.scoring.applyDetail'),
    danger: false
  })
  if (!yes) return
  try {
    await aiApi.applyGrade(company.value.id, result.value.id)
    company.value = { ...company.value, leadGrade: g }
    ElMessage.success(t('ai.scoring.applied', { from: from || t('ai.scoring.gradeUnknown'), g }))
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

const currentGrade = computed(() => (company.value?.leadGrade || null) as 'A' | 'B' | 'C' | 'D' | null)
const canApply = computed(
  () => !!result.value?.suggestedGrade && !!company.value && result.value.suggestedGrade !== company.value.leadGrade
)

const initCompany = computed(() => {
  const id = Number(route.query.company)
  return Number.isFinite(id) && id > 0 ? id : undefined
})
if (initCompany.value) {
  companiesApi.get(initCompany.value).then((d) => {
    company.value = d as unknown as { id: number; companyName: string; leadGrade: string | null }
    void doScore()
  })
}
void loadConfig()

function openAnalysis(): void {
  void router.push(`/ai/company-analysis?company=${company.value?.id ?? ''}`)
}
</script>

<template>
  <div class="ai-page">
    <header class="page__head">
      <div>
        <h1 class="page__title"><Gauge :size="18" aria-hidden="true" class="title-icon" />{{ t('ai.scoring.title') }}</h1>
        <p class="page__sub">{{ t('ai.scoring.subtitle') }}</p>
      </div>
    </header>

    <AiToolNav />

    <el-alert
      v-if="configState === 'loading'"
      type="info"
      :closable="false"
      show-icon
      :title="t('ai.common.loading')"
      class="page__alert"
    />
    <el-alert v-else-if="configState === 'error'" type="error" :closable="false" show-icon :title="configError" class="page__alert" />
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
      <div class="ai-side">
        <el-card class="ai-card" shadow="never">
          <template #header>{{ t('ai.scoring.model') }}</template>
          <p v-if="configState === 'loading'" class="muted">{{ t('ai.common.loading') }}</p>
          <ErrorState v-else-if="configState === 'error'" :message="configError" @retry="loadConfig" />
          <template v-else-if="config">
            <div v-for="w in config.weights" :key="w.key" class="w-row">
              <span class="w-label">{{ w.label }}</span>
              <div class="w-bar" aria-hidden="true">
                <div class="w-bar__fill" :style="{ width: `${w.weight * 5}%` }" />
              </div>
              <span class="w-weight">{{ w.weight }}</span>
            </div>
            <p class="muted small thresholds">
              {{ t('ai.scoring.thresholds', { a: config.thresholds.A, b: config.thresholds.B, c: config.thresholds.C, min: config.thresholds.minKnown }) }}
            </p>
            <p class="muted small">{{ config.note }}</p>
          </template>
        </el-card>

        <el-card class="ai-card" shadow="never">
          <template #header>{{ t('ai.scoring.formTitle') }}</template>
          <el-form label-position="top" @submit.prevent>
            <el-form-item :label="t('ai.common.company')" required>
              <CompanySelector :model-value="company?.id ?? undefined" :initial-id="initCompany" @select="onPick" />
            </el-form-item>
            <el-button
              type="primary"
              :loading="scoring"
              :disabled="!company"
              :aria-label="t('ai.scoring.scoreBtn')"
              @click="doScore"
            >{{ scoring ? t('ai.common.running') : t('ai.scoring.scoreBtn') }}</el-button>
          </el-form>
        </el-card>
      </div>

      <div class="ai-result">
        <ErrorState v-if="runError" :message="runError" @retry="doScore" />

        <el-card v-if="result" class="ai-card" shadow="never">
          <template #header>
            <div class="result-head">
              <span>{{ company?.companyName }} · {{ result.id }}</span>
              <GradeTag :grade="currentGrade" />
            </div>
          </template>

          <div class="score-block">
            <span class="score-big" :aria-label="t('ai.scoring.scoreLabel')">{{ result.score.total }}</span>
            <span class="score-den">/100</span>
            <el-tag
              :type="result.confidence === 'High' ? 'success' : result.confidence === 'Medium' ? 'info' : 'warning'"
              size="small"
              class="ml8"
            >{{ t('ai.common.confidence') }}: {{ result.confidence }}</el-tag>
            <el-tag v-if="result.suggestedGrade" type="success" size="small" class="ml8">
              {{ t('ai.common.suggestedGrade') }}: {{ result.suggestedGrade }}
            </el-tag>
            <el-tag v-else type="warning" size="small" class="ml8">{{ t('ai.scoring.noGrade') }}</el-tag>
          </div>
          <p class="muted small">
            {{ t('ai.scoring.knownWeight', { known: result.score.knownWeight }) }}
            {{ t('ai.scoring.unknownRule') }}
          </p>

          <el-table :data="result.score.breakdown" size="small" :aria-label="t('ai.scoring.breakdown')">
            <el-table-column prop="label" :label="t('ai.scoring.factor')" min-width="180" />
            <el-table-column prop="weight" :label="t('ai.scoring.weight')" width="80" />
            <el-table-column :label="t('ai.scoring.scoreCol')" width="140">
              <template #default="{ row }">
                <el-tag v-if="row.score === null" type="info" size="small">{{ t('ai.scoring.unknown') }}</el-tag>
                <span v-else>{{ row.score }}</span>
              </template>
            </el-table-column>
          </el-table>

          <h3 class="sub-title">{{ t('ai.scoring.reasoning') }}</h3>
          <ul class="reasoning">
            <li v-for="(r, i) in result.reasoning ?? []" :key="i">{{ r }}</li>
          </ul>

          <template v-if="result.result.missingInformation.length">
            <h3 class="sub-title">{{ t('ai.common.missing') }}</h3>
            <el-tag v-for="m in result.result.missingInformation" :key="m" type="warning" size="small" class="mr4">{{ m }}</el-tag>
          </template>

          <p class="muted small runline">{{ t('ai.common.runLine', { run: result.inputs?.run ?? '—', model: result.model, prompt: result.promptVersion }) }}</p>

          <div class="btn-row">
            <el-button
              v-if="canApply"
              type="primary"
              :aria-label="t('ai.scoring.applyBtn', { g: result.suggestedGrade })"
              @click="applyGrade"
            >{{ t('ai.scoring.applyBtn', { g: result.suggestedGrade }) }}</el-button>
            <span v-else-if="result.suggestedGrade && company" class="muted small">{{ t('ai.scoring.already', { g: company.leadGrade }) }}</span>
            <el-button plain @click="openAnalysis">{{ t('ai.scoring.fullAnalysis') }}</el-button>
          </div>
        </el-card>

        <p v-else-if="!runError && !scoring" class="muted empty-hint">{{ t('ai.scoring.empty') }}</p>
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
  grid-template-columns: minmax(0, 380px) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.ai-side {
  display: grid;
  gap: 16px;
}
.w-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
  min-width: 0;
}
.w-label {
  width: 150px;
  flex-shrink: 1;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.w-bar {
  flex: 1;
  min-width: 0;
  height: 6px;
  border-radius: 3px;
  background: var(--el-fill-color);
}
.w-bar__fill {
  height: 100%;
  border-radius: 3px;
  background: var(--el-color-primary);
}
.w-weight {
  width: 24px;
  text-align: right;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.thresholds {
  margin-top: 10px;
}
.muted {
  color: var(--el-text-color-secondary);
}
.small {
  font-size: 12px;
}
.ml8 {
  margin-left: 8px;
}
.mr4 {
  margin-right: 4px;
}
.score-block {
  display: flex;
  align-items: baseline;
  gap: 4px;
  margin: 8px 0;
}
.score-big {
  font-size: 40px;
  font-weight: 700;
  line-height: 1;
}
.score-den {
  color: var(--el-text-color-secondary);
}
.sub-title {
  margin: 16px 0 8px;
  font-size: 14px;
}
.reasoning {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.runline {
  border-top: 1px dashed var(--el-border-color-lighter);
  padding-top: 8px;
  margin-top: 12px;
}
.btn-row {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  margin-top: 12px;
}
.result-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.empty-hint {
  margin-top: 8px;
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
