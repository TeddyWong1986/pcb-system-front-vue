<script setup lang="ts">
/**
 * T15 AI Email Generator (prototype pages-ai.js `pageEmailGenerator`).
 * AI drafts only —?the composer is the only place that can send; [placeholders] must be replaced.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Mail } from 'lucide-vue-next'
import AiToolNav from '@/components/ai/AiToolNav.vue'
import CompanySelector from '@/components/common/CompanySelector.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { aiApi } from '@/api/modules/ai'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import { confirmDialog } from '@/composables/useConfirm'
import { useEmailComposer } from '@/composables/useEmailComposer'
import type { AiMeta, CompanyAnalysis, ContactRow, GenDraft } from '@/types'

const { t } = useI18n()
const route = useRoute()

const meta = ref<AiMeta | null>(null)
const metaState = ref<'loading' | 'ok' | 'error'>('loading')
const metaError = ref('')

const company = ref<{ id: number; companyName: string; leadGrade: string | null; leadStatus: string } | null>(null)
const contacts = ref<ContactRow[]>([])
const contactsState = ref<'loading' | 'ok' | 'error'>('loading')
const contactsError = ref('')
const contactId = ref<string>('')

const emailType = ref('First Outreach')
const tone = ref('Professional')
const product = ref('')
const background = ref('')
const MAX_BG = 2000

const draft = ref<GenDraft | null>(null)
const generating = ref(false)
const runError = ref('')
const copied = ref(false)

const providerOff = computed(() => metaState.value === 'ok' && meta.value?.settings.provider === 'NONE')

async function loadMeta(): Promise<void> {
  metaState.value = 'loading'
  try {
    meta.value = await aiApi.getMeta()
    metaState.value = 'ok'
  } catch (e: unknown) {
    metaError.value = toApiError(e).message
    metaState.value = 'error'
  }
}

async function loadContacts(companyId: number): Promise<void> {
  contactsState.value = 'loading'
  contactsError.value = ''
  try {
    const page = await companiesApi.listContacts(companyId)
    contacts.value = page.records
    const firstOk = page.records.find((c) => c.contactability.state === 'OK')
    contactId.value = firstOk?.id ?? page.records[0]?.id ?? ''
    contactsState.value = 'ok'
  } catch (e: unknown) {
    contactsError.value = toApiError(e).message
    contactsState.value = 'error'
  }
}

async function onPick(c: unknown): Promise<void> {
  const picked = c as { id: number } | null
  company.value = null
  contacts.value = []
  draft.value = null
  if (!picked) return
  try {
    const detail = await companiesApi.get(picked.id)
    company.value = detail as unknown as { id: number; companyName: string; leadGrade: string | null; leadStatus: string }
    void loadContacts(detail.id)
    const history = await companiesApi.listAnalyses(detail.id)
    const angle = history.records[0]?.result.outreachAngle
    if (angle && !background.value) background.value = angle
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

async function doGenerate(): Promise<void> {
  if (!company.value || generating.value) return
  generating.value = true
  runError.value = ''
  try {
    draft.value = await aiApi.generateEmail({
      companyId: company.value.id,
      contactId: contactId.value || undefined,
      emailType: emailType.value,
      tone: tone.value,
      product: product.value || undefined,
      background: background.value || undefined
    })
    copied.value = false
  } catch (e: unknown) {
    runError.value = toApiError(e).message
  } finally {
    generating.value = false
  }
}

const selectedContact = computed(() => contacts.value.find((c) => c.id === contactId.value) ?? null)

function contactLabel(c: ContactRow): string {
  const parts = [c.fullName, c.jobTitle, c.contactability.label].filter(Boolean)
  return parts.join(' · ')
}

async function copyDraft(): Promise<void> {
  if (!draft.value) return
  const text = `${draft.value.subject}\n\n${draft.value.body}`
  try {
    await navigator.clipboard.writeText(text)
    copied.value = true
    ElMessage.success(t('ai.email.copied'))
  } catch {
    ElMessage.warning(t('ai.email.copyFallback'))
  }
}

async function openComposer(): Promise<void> {
  if (!draft.value || !company.value) return
  if (/\[(Insert|Prices|Answer)/.test(draft.value.body)) {
    const yes = await confirmDialog({
      title: t('ai.email.placeholdersTitle'),
      message: t('ai.email.placeholdersMessage'),
      danger: false
    })
    if (!yes) return
  }
  const { open } = useEmailComposer()
  open({
    companyId: company.value.id,
    contactId: contactId.value || undefined,
    subject: draft.value.subject,
    body: draft.value.body,
    aiGenerated: true,
    lockCompany: true
  })
}

const initCompany = computed(() => {
  const id = Number(route.query.company)
  return Number.isFinite(id) && id > 0 ? id : undefined
})
if (initCompany.value) void onPick({ id: initCompany.value })
void loadMeta()
</script>

<template>
  <div class="ai-page">
    <header class="page__head">
      <div>
        <h1 class="page__title"><Mail :size="18" aria-hidden="true" class="title-icon" />{{ t('ai.email.title') }}</h1>
        <p class="page__sub">{{ t('ai.email.subtitle') }}</p>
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
        <template #header>{{ t('ai.email.formTitle') }}</template>
        <el-form label-position="top" @submit.prevent>
          <el-form-item :label="t('ai.common.company')" required>
            <CompanySelector :model-value="company?.id ?? undefined" :initial-id="initCompany" @select="onPick" />
            <div v-if="company" class="picked-row">
              <StatusTag :value="company.leadStatus" />
              <GradeTag :grade="(company.leadGrade || null) as 'A' | 'B' | 'C' | 'D' | null" />
              <span class="muted">{{ company.companyName }}</span>
            </div>
          </el-form-item>

          <el-form-item :label="t('ai.email.contact')">
            <p v-if="contactsState === 'loading'" class="muted">{{ t('ai.common.loading') }}</p>
            <ErrorState v-else-if="contactsState === 'error'" :message="contactsError" @retry="company && loadContacts(company.id)" />
            <el-select
              v-else
              v-model="contactId"
              :placeholder="t('ai.email.contactPh')"
              :aria-label="t('ai.email.contact')"
              clearable
              class="w-full"
            >
              <el-option v-for="c in contacts" :key="c.id" :value="c.id" :label="contactLabel(c)" />
            </el-select>
            <p v-if="selectedContact" class="muted small">
              {{ selectedContact.email ?? t('ai.email.noEmail') }} · {{ selectedContact.emailStatus ?? '' }}
            </p>
          </el-form-item>

          <el-form-item :label="t('ai.email.product')">
            <el-input v-model="product" :placeholder="t('ai.email.productPh')" maxlength="120" />
          </el-form-item>

          <el-form-item :label="t('ai.email.type')">
            <el-select v-model="emailType" :aria-label="t('ai.email.type')" class="w-full">
              <el-option v-for="tp in meta?.emailTypes ?? []" :key="tp" :value="tp" :label="tp" />
            </el-select>
          </el-form-item>

          <el-form-item :label="t('ai.email.tone')">
            <el-radio-group v-model="tone">
              <el-radio-button v-for="tn in meta?.tones ?? []" :key="tn" :value="tn">{{ tn }}</el-radio-button>
            </el-radio-group>
          </el-form-item>

          <el-form-item :label="t('ai.email.background')">
            <el-input
              v-model="background"
              type="textarea"
              :rows="5"
              maxlength="2000"
              show-word-limit
              :placeholder="t('ai.email.backgroundPh')"
            />
          </el-form-item>

          <p class="muted small">{{ t('ai.common.sharedFields', { fields: 'companyName, countryName, companyType, products, description, contactName, jobTitle, tradeRecords(HS code, goods, value, dates)' }) }}</p>

          <el-button
            type="primary"
            :loading="generating"
            :disabled="!company"
            :aria-label="t('ai.email.generateBtn')"
            @click="doGenerate"
          >{{ generating ? t('ai.email.writing') : t('ai.email.generateBtn') }}</el-button>
        </el-form>
      </el-card>

      <div class="ai-result">
        <ErrorState v-if="runError" :message="runError" @retry="doGenerate" />

        <el-card v-if="draft" class="ai-card" shadow="never">
          <template #header>
            <div class="result-head">
              <span>{{ t('ai.email.draftTitle') }} · {{ draft.id }}</span>
              <el-tag type="info" size="small">{{ t('ai.email.notApproved') }}</el-tag>
            </div>
          </template>

          <el-alert
            v-if="draft.warnings.length"
            type="warning"
            :closable="false"
            show-icon
            :title="t('ai.email.warnings')"
            class="mb12"
          >
            <ul class="warn-list">
              <li v-for="(w, i) in draft.warnings" :key="i">{{ w }}</li>
            </ul>
          </el-alert>

          <div class="draft-cols">
            <div class="draft-col">
              <el-form label-position="top">
                <el-form-item :label="t('ai.email.subject')">
                  <el-input v-model="draft.subject" :aria-label="t('ai.email.subject')" />
                </el-form-item>
                <el-form-item :label="t('ai.email.body')">
                  <el-input v-model="draft.body" type="textarea" :rows="16" :aria-label="t('ai.email.body')" />
                </el-form-item>
              </el-form>
            </div>
            <div class="draft-col">
              <h3 class="sub-title">{{ t('ai.email.chinese') }}</h3>
              <div class="zh-box" lang="zh-CN">{{ draft.chineseExplanation }}</div>
              <h3 class="sub-title">{{ t('ai.email.evidence') }}</h3>
              <ul class="ev-list">
                <li v-for="(ev, i) in draft.personalizationEvidence" :key="i">
                  <el-tag size="small" type="info" class="mr4">{{ ev.source }}</el-tag>
                  <span>{{ ev.text }}</span>
                </li>
              </ul>
              <p class="muted small runline">{{ t('ai.common.runLine', { run: draft.runId, model: meta?.settings.model ?? '', prompt: meta?.settings.promptVersion ?? '' }) }}</p>
            </div>
          </div>

          <div class="btn-row">
            <el-button plain @click="copyDraft">{{ copied ? t('ai.email.copied') : t('ai.email.copy') }}</el-button>
            <el-button plain :loading="generating" @click="doGenerate">{{ t('ai.email.regenerate') }}</el-button>
            <el-button type="primary" @click="openComposer">{{ t('ai.email.openComposer') }}</el-button>
          </div>
        </el-card>

        <p v-else-if="!runError && !generating" class="muted empty-hint">{{ t('ai.email.empty') }}</p>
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
.ai-grid {
  display: grid;
  grid-template-columns: minmax(320px, 420px) minmax(0, 1fr);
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
.w-full {
  width: 100%;
}
.muted {
  color: var(--el-text-color-secondary);
}
.small {
  font-size: 12px;
}
.mb12 {
  margin-bottom: 12px;
}
.mr4 {
  margin-right: 4px;
}
.warn-list {
  margin: 4px 0 0;
  padding-left: 18px;
}
.draft-cols {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  gap: 16px;
}
.sub-title {
  margin: 0 0 8px;
  font-size: 14px;
}
.zh-box {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 10px;
  font-size: 13px;
  white-space: pre-wrap;
  background: var(--el-fill-color-lighter);
}
.ev-list {
  margin: 0;
  padding-left: 0;
  list-style: none;
  font-size: 13px;
}
.ev-list li {
  margin-bottom: 6px;
}
.runline {
  border-top: 1px dashed var(--el-border-color-lighter);
  padding-top: 8px;
  margin-top: 12px;
}
.btn-row {
  display: flex;
  gap: 8px;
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
  .ai-grid,
  .draft-cols {
    grid-template-columns: 1fr;
  }
}
</style>
