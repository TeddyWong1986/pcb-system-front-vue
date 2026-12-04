<script setup lang="ts">
/**
 * T15 AI Reply Analysis (prototype pages-ai.js `pageReplyAnalysis`).
 * Pick an inbox reply or paste text →?rule-based intent analysis →?actions.
 * Unsubscribe is always confirmed by a human; the AI only suggests.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Inbox } from 'lucide-vue-next'
import AiToolNav from '@/components/ai/AiToolNav.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import { aiApi, type InboxAnalysisLike } from '@/api/modules/ai'
import { emailApi } from '@/api/modules/email'
import { toApiError } from '@/api/errors'
import { confirmDialog } from '@/composables/useConfirm'
import { useEmailComposer } from '@/composables/useEmailComposer'
import { fmtDateTime } from '@/utils/format'
import type { AiMeta, GenDraft, InboxMailDetail, InboxMessage } from '@/types'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const meta = ref<AiMeta | null>(null)
const metaState = ref<'loading' | 'ok' | 'error'>('loading')
const metaError = ref('')

const mode = ref<'inbox' | 'paste'>('inbox')
const inbox = ref<InboxMessage[]>([])
const inboxState = ref<'loading' | 'ok' | 'error'>('loading')
const inboxError = ref('')
const emailId = ref<number | null>(null)
const pastedText = ref('')

const preview = ref<InboxMailDetail | null>(null)
const previewLoading = ref(false)

const analysis = ref<(InboxAnalysisLike & { createdAt?: number; emailId?: number | null }) | null>(null)
const analyzing = ref(false)
const runError = ref('')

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

async function loadInbox(): Promise<void> {
  inboxState.value = 'loading'
  try {
    const page = await emailApi.listInbox({ direction: 'INBOUND', kind: 'REPLY', size: 50 })
    // Sent-history stub rows (no subject/body from the core seed) cannot be analyzed — skip them.
    page.records = page.records.filter((m) => !!m.subject || !!m.preview)
    inbox.value = page.records
    inboxState.value = 'ok'
  } catch (e: unknown) {
    inboxError.value = toApiError(e).message
    inboxState.value = 'error'
  }
}

function inboxLabel(e: InboxMessage): string {
  const parts = [`#${e.id}`, e.companyName || e.fromEmail, e.subject]
  if (!e.handled) parts.push(t('ai.reply.unhandled'))
  if (e.hasAnalysis) parts.push(t('ai.reply.analyzed'))
  return parts.join(' · ')
}

async function onPickEmail(id: number | null): Promise<void> {
  emailId.value = id
  preview.value = null
  analysis.value = null
  if (id === null) return
  previewLoading.value = true
  try {
    preview.value = await emailApi.getInboxMail(id)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    previewLoading.value = false
  }
}

const canRun = computed(() => (mode.value === 'inbox' ? emailId.value !== null : pastedText.value.trim().length >= 10))

async function doAnalyze(): Promise<void> {
  if (!canRun.value || analyzing.value) return
  analyzing.value = true
  runError.value = ''
  try {
    const payload =
      mode.value === 'inbox' ? { emailId: emailId.value ?? undefined } : { text: pastedText.value.trim() }
    analysis.value = await aiApi.analyzeReply(payload)
  } catch (e: unknown) {
    runError.value = toApiError(e).message
  } finally {
    analyzing.value = false
  }
}

const unsubscribeExplicit = computed(() => /^Explicit/.test(analysis.value?.unsubscribeIntent ?? ''))
const linked = computed(() => !!preview.value?.companyId)
const suppressed = computed(() => !!preview.value?.suppressed)
const replyDraftDisabled = computed(
  () =>
    !linked.value ||
    suppressed.value ||
    /^Unsubscribe|^Out of office/i.test(analysis.value?.intent ?? '') ||
    unsubscribeExplicit.value
)

const sentimentTone = computed(() =>
  analysis.value?.sentiment === 'Positive' ? 'success' : analysis.value?.sentiment === 'Negative' ? 'danger' : 'info'
)

async function openInbox(): Promise<void> {
  if (emailId.value) void router.push(`/email/inbox?id=${emailId.value}`)
}

async function draftReply(): Promise<void> {
  if (!preview.value || !analysis.value) return
  try {
    const background = analysis.value.recommendedResponse.replace(/\s*\[[^\]]*\]\s*$/, '')
    const g = await aiApi.generateEmail({
      companyId: preview.value.companyId ?? undefined,
      contactId: preview.value.contactId ?? undefined,
      emailType: 'Reply to Customer',
      tone: 'Professional',
      background
    })
    const { open } = useEmailComposer()
    open({
      companyId: preview.value.companyId ?? undefined,
      contactId: preview.value.contactId ?? undefined,
      replyToEmailId: preview.value.id,
      subject: /^re:/i.test(preview.value.subject) ? preview.value.subject : `Re: ${preview.value.subject}`,
      body: g.body,
      aiGenerated: true
    })
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

async function createRfq(): Promise<void> {
  if (emailId.value) void router.push(`/sales/rfq?fromEmail=${emailId.value}`)
}

async function confirmUnsubscribe(): Promise<void> {
  if (!preview.value) return
  const from = preview.value.fromEmail
  const yes = await confirmDialog({
    title: t('ai.reply.unsubTitle'),
    message: t('ai.reply.unsubMessage', { from, id: preview.value.id }),
    detail: t('ai.reply.unsubDetail'),
    danger: true,
    confirmText: t('ai.reply.unsubConfirm')
  })
  if (!yes) return
  try {
    const sup = await emailApi.createSuppression({
      type: 'EMAIL',
      value: from,
      reason: 'UNSUBSCRIBED',
      note: `Explicit request in message #${preview.value.id} (reviewed in Reply Analysis)`,
      emailId: preview.value.id
    })
    ElMessage.success(`${sup.value} ${t('ai.reply.unsubDone', { id: preview.value.id })}`)
    void onPickEmail(preview.value.id)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

const initEmail = computed(() => {
  const id = Number(route.query.email)
  return Number.isFinite(id) && id > 0 ? id : null
})
if (initEmail.value) {
  mode.value = 'inbox'
  void loadInbox().then(() => onPickEmail(initEmail.value))
} else {
  void loadInbox()
}
void loadMeta()
</script>

<template>
  <div class="ai-page">
    <header class="page__head">
      <div>
        <h1 class="page__title"><Inbox :size="18" aria-hidden="true" class="title-icon" />{{ t('ai.reply.title') }}</h1>
        <p class="page__sub">{{ t('ai.reply.subtitle') }}</p>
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

    <el-card class="ai-card" shadow="never">
      <template #header>{{ t('ai.reply.inputTitle') }}</template>
      <el-radio-group v-model="mode" class="mb12" @change="analysis = null">
        <el-radio-button value="inbox">{{ t('ai.reply.modeInbox') }}</el-radio-button>
        <el-radio-button value="paste">{{ t('ai.reply.modePaste') }}</el-radio-button>
      </el-radio-group>

      <template v-if="mode === 'inbox'">
        <p v-if="inboxState === 'loading'" class="muted">{{ t('ai.common.loading') }}</p>
        <ErrorState v-else-if="inboxState === 'error'" :message="inboxError" @retry="loadInbox" />
        <p v-else-if="!inbox.length" class="muted">{{ t('ai.reply.noInbox') }}</p>
        <template v-else>
          <el-select
            :model-value="emailId"
            :placeholder="t('ai.reply.pickPh')"
            :aria-label="t('ai.reply.pickPh')"
            class="w-full"
            clearable
            @update:model-value="(v: number | null) => onPickEmail(v)"
          >
            <el-option v-for="e in inbox" :key="e.id" :value="e.id" :label="inboxLabel(e)" />
          </el-select>
          <p v-if="!emailId" class="muted small mt8">{{ t('ai.reply.needPick') }}</p>
        </template>
      </template>

      <template v-else>
        <el-input
          v-model="pastedText"
          type="textarea"
          :rows="6"
          :placeholder="t('ai.reply.pastePh')"
          :aria-label="t('ai.reply.modePaste')"
        />
        <p class="muted small mt8">{{ t('ai.reply.pasteHint') }}</p>
      </template>

      <div v-if="previewLoading" class="muted mt8">{{ t('ai.common.loading') }}</div>
      <div v-else-if="preview" class="preview-box mt8">
        <p class="preview-subject"><strong>{{ preview.subject }}</strong></p>
        <p class="muted small">{{ preview.fromEmail }} · {{ fmtDateTime(preview.at) }}</p>
        <pre class="preview-body">{{ preview.body }}</pre>
      </div>

      <div class="btn-row mt12">
        <el-button
          type="primary"
          :loading="analyzing"
          :disabled="!canRun"
          :aria-label="t('ai.reply.analyzeBtn')"
          @click="doAnalyze"
        >{{ analyzing ? t('ai.common.running') : t('ai.reply.analyzeBtn') }}</el-button>
      </div>
    </el-card>

    <ErrorState v-if="runError" :message="runError" @retry="doAnalyze" />

    <el-card v-if="analysis" class="ai-card" shadow="never">
      <template #header>
        <div class="result-head">
          <span>{{ t('ai.reply.resultTitle') }}</span>
          <span class="result-head__tags">
            <el-tag :type="sentimentTone" size="small">{{ analysis.sentiment }}</el-tag>
            <el-tag v-if="analysis.rfqDetected" type="success" size="small">{{ t('ai.reply.rfq') }}</el-tag>
          </span>
        </div>
      </template>

      <dl class="kv">
        <dt>{{ t('ai.reply.summary') }}</dt>
        <dd>{{ analysis.summary }}</dd>
        <dt>{{ t('ai.reply.intent') }}</dt>
        <dd><strong>{{ analysis.intent }}</strong></dd>
        <dt>{{ t('ai.reply.requirements') }}</dt>
        <dd>
          <el-tag v-for="(v, k) in analysis.productRequirements" :key="k" size="small" class="mr4">{{ k }}: {{ v }}</el-tag>
          <span v-if="!Object.keys(analysis.productRequirements).length" class="muted">{{ t('ai.common.none') }}</span>
        </dd>
        <dt>{{ t('ai.reply.recommended') }}</dt>
        <dd>{{ analysis.recommendedResponse }}</dd>
        <dt>{{ t('ai.reply.unsubscribe') }}</dt>
        <dd>
          <el-tag :type="unsubscribeExplicit ? 'danger' : 'info'" size="small">{{ analysis.unsubscribeIntent }}</el-tag>
        </dd>
        <dt>{{ t('ai.reply.evidence') }}</dt>
        <dd>
          <el-tag v-for="(ev, i) in analysis.evidence" :key="i" size="small" type="info" class="mr4">{{ ev }}</el-tag>
        </dd>
      </dl>

      <div class="btn-row">
        <el-button v-if="mode === 'inbox' && emailId" plain @click="openInbox">{{ t('ai.reply.openInbox') }}</el-button>
        <el-tooltip :disabled="!replyDraftDisabled" :content="t('ai.reply.draftDisabledTip')" placement="top">
          <span>
            <el-button
              type="primary"
              :disabled="replyDraftDisabled || mode !== 'inbox'"
              :title="replyDraftDisabled ? t('ai.reply.draftDisabledTip') : undefined"
              @click="draftReply"
            >{{ t('ai.reply.draftReply') }}</el-button>
          </span>
        </el-tooltip>
        <el-tooltip :disabled="linked" :content="t('ai.reply.rfqDisabledTip')" placement="top">
          <span>
            <el-button
              plain
              :disabled="!linked || mode !== 'inbox'"
              :title="!linked ? t('ai.reply.rfqDisabledTip') : undefined"
              @click="createRfq"
            >{{ t('ai.reply.createRfq') }}</el-button>
          </span>
        </el-tooltip>
        <el-button
          v-if="unsubscribeExplicit"
          type="danger"
          :disabled="suppressed"
          :title="suppressed ? t('ai.reply.alreadySuppressed') : undefined"
          @click="confirmUnsubscribe"
        >{{ suppressed ? t('ai.reply.alreadySuppressed') : t('ai.reply.unsubBtn') }}</el-button>
      </div>
      <p v-if="mode === 'paste'" class="muted small mt8">{{ t('ai.reply.pasteActionsHint') }}</p>
    </el-card>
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
.w-full {
  width: 100%;
}
.muted {
  color: var(--el-text-color-secondary);
}
.small {
  font-size: 12px;
}
.mt8 {
  margin-top: 8px;
}
.mt12 {
  margin-top: 12px;
}
.mb12 {
  margin-bottom: 12px;
}
.mr4 {
  margin-right: 4px;
}
.preview-box {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 10px;
}
.preview-subject {
  margin: 0 0 4px;
}
.preview-body {
  margin: 8px 0 0;
  white-space: pre-wrap;
  font-family: inherit;
  font-size: 13px;
  max-height: 220px;
  overflow: auto;
}
.kv {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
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
.btn-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.result-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.result-head__tags {
  display: flex;
  gap: 6px;
}
</style>
