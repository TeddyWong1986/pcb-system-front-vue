<template>
  <el-dialog
    :model-value="open"
    :title="draftId ? t('email.wizard.editTitle', { id: draftId }) : t('email.wizard.title')"
    width="min(1040px, calc(100vw - 24px))"
    top="4vh"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="close"
  >
    <el-steps :active="step" finish-status="success" simple class="wizard__steps">
      <el-step :title="t('email.wizard.step1')" />
      <el-step :title="t('email.wizard.step2')" />
      <el-step :title="t('email.wizard.step3')" />
      <el-step :title="t('email.wizard.step4')" />
    </el-steps>
    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="init" />
    <div v-else class="wizard__body">
      <CampaignTargetPicker v-if="step === 0" v-model="selected" :companies="companies" :loading="loadingCompanies" />

      <div v-else-if="step === 1" class="wizard__stack">
        <p class="wizard__hint">{{ t('email.wizard.accountHint') }}</p>
        <div class="wizard__account">
          <span>{{ t('email.wizard.account') }}</span>
          <el-select v-model="accountId" :placeholder="t('email.wizard.selectAccount')" class="wizard__select">
            <el-option
              v-for="a in accounts"
              :key="a.id"
              :label="`${a.emailAddress} · ${a.smtpStatus}`"
              :value="a.id"
              :disabled="!a.enabled || a.smtpStatus !== 'CONNECTED'"
            />
          </el-select>
        </div>
        <p v-if="limitInfo" class="wizard__hint">{{ limitInfo }}</p>
        <p class="wizard__hint">{{ t('email.wizard.recipientsInfo', { n: recipientCount, total: selected.length }) }}</p>
        <el-table :data="selectedCompanies" height="340" size="small">
          <el-table-column prop="companyName" :label="t('email.wizard.colCompany')" min-width="220" show-overflow-tooltip />
          <el-table-column :label="t('email.wizard.colRecipient')" min-width="340">
            <template #default="{ row }">
              <el-select
                :model-value="recipient[row.id] ?? ''"
                class="wizard__recipient"
                @update:model-value="(v: string) => (recipient[row.id] = v || null)"
              >
                <el-option :label="t('email.wizard.skipCompany')" value="" />
                <el-option
                  v-for="c in contactOptions(row.id)"
                  :key="c.id"
                  :value="c.id"
                  :label="`${c.fullName} · ${c.email ?? '—'}${c.emailStatus && c.emailStatus !== 'VALID' ? ' · ' + c.emailStatus : ''}`"
                  :disabled="c.contactability.state === 'BLOCKED' || c.contactability.state === 'NO_EMAIL' || c.contactability.state === 'ARCHIVED'"
                />
              </el-select>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <CampaignPreviewStep
        v-else-if="step === 2"
        :template-id="templateId"
        :templates="templates"
        :preview="preview"
        :index="previewIndex"
        :total="recipientList.length"
        :loading="previewing"
        @update:template-id="(v) => (templateId = v)"
        @prev="movePreview(-1)"
        @next="movePreview(1)"
      />

      <CampaignConfirmStep
        v-else
        v-model:name="name"
        v-model:start-mode="startMode"
        v-model:start-at="startAt"
        v-model:approved="approved"
        :check="check"
        :checking="checking"
        :recipients="recipientCount"
      />
    </div>
    <template #footer>
      <el-button @click="close(false)">{{ t('email.wizard.cancel') }}</el-button>
      <el-button v-if="step > 0" @click="step--">{{ t('email.wizard.back') }}</el-button>
      <el-button :loading="saving" @click="save(false)">{{ t('email.wizard.saveDraft') }}</el-button>
      <el-button v-if="step < 3" type="primary" :disabled="!canNext" @click="next">{{ t('email.wizard.next') }}</el-button>
      <el-button v-else type="primary" :loading="saving" :disabled="!approved" @click="save(true)">
        {{ t('email.wizard.approveStart') }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, ElMessageBox } from 'element-plus'
import CampaignTargetPicker from './CampaignTargetPicker.vue'
import CampaignPreviewStep from './CampaignPreviewStep.vue'
import CampaignConfirmStep from './CampaignConfirmStep.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import { emailApi } from '@/api/modules/email'
import { companiesApi } from '@/api/modules/companies'
import { toApiError, type ApiError } from '@/api/errors'
import type {
  CampaignCheckResult,
  CompanyRow,
  ContactRow,
  EmailAccountView,
  EmailPreviewResult,
  EmailTemplateView,
} from '@/types'

const props = defineProps<{ open: boolean; draftId?: string | null }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; done: [] }>()
const { t } = useI18n()

const loading = ref(false)
const loadingCompanies = ref(false)
const error = ref<ApiError | null>(null)
const step = ref(0)
const companies = ref<CompanyRow[]>([])
const accounts = ref<EmailAccountView[]>([])
const templates = ref<EmailTemplateView[]>([])
const selected = ref<string[]>([])
const recipient = ref<Record<string, string | null>>({})
const contactsByCompany = ref<Record<string, ContactRow[]>>({})
const accountId = ref<number | string | null>(null)
const templateId = ref<number | string | null>(null)
const preview = ref<EmailPreviewResult | null>(null)
const previewIndex = ref(0)
const previewing = ref(false)
const check = ref<CampaignCheckResult | null>(null)
const checking = ref(false)
const name = ref('')
const startMode = ref<'now' | 'at'>('now')
const startAt = ref<Date | null>(null)
const approved = ref(false)
const saving = ref(false)
/** Set when the wizard closes itself after a successful save — the dirty-form guard must not fire. */
const savedAndClosed = ref(false)

const selectedCompanies = computed(() => companies.value.filter((c) => selected.value.includes(String(c.id))))
const recipientList = computed(() =>
  selected.value.map((id) => ({ companyId: id, contactId: recipient.value[id] ?? null })).filter((x) => x.contactId),
)
const recipientCount = computed(() => recipientList.value.length)
const limitInfo = computed(() => {
  if (!accountId.value) return ''
  const a = accounts.value.find((x) => x.id === accountId.value)
  if (!a) return ''
  const days = check.value?.account.daysNeeded ?? Math.max(1, Math.ceil(check.value?.sendable ?? recipientCount.value) / Math.max(1, a.dailyLimit))
  return t('email.wizard.limitInfo', {
    n: check.value?.sendable ?? recipientCount.value,
    email: a.emailAddress,
    limit: a.dailyLimit,
    sent: check.value?.account.sentToday ?? 0,
    days,
  })
})
const canNext = computed(() =>
  step.value === 0 ? selected.value.length > 0 : step.value === 1 ? !!accountId.value : !!templateId.value,
)
function contactOptions(companyId: number): ContactRow[] {
  return contactsByCompany.value[companyId] ?? []
}

function actionError(e: unknown): void {
  ElMessage.error(toApiError(e).message)
}
function close(v: boolean): void {
  if (!v && !savedAndClosed.value && (selected.value.length || name.value)) {
    ElMessageBox.confirm(t('email.wizard.closeDetail'), t('email.wizard.closeConfirm'), {
      confirmButtonText: t('email.wizard.saveDraft'),
      cancelButtonText: t('email.wizard.cancel'),
      type: 'warning',
    })
      .then(() => save(false))
      .catch(() => emit('update:open', false))
    return
  }
  emit('update:open', v)
}

async function init(): Promise<void> {
  loading.value = true
  error.value = null
  step.value = 0
  selected.value = []
  recipient.value = {}
  accountId.value = null
  templateId.value = null
  name.value = ''
  approved.value = false
  savedAndClosed.value = false
  check.value = null
  preview.value = null
  try {
    const [al, tl] = await Promise.all([
      emailApi.listAccounts(),
      emailApi.listTemplates({ size: 100 }),
    ])
    // Companies are paged (backend caps page size at 100): walk pages until
    // we have enough rows or hit the page ceiling.
    const all: CompanyRow[] = []
    for (let page = 1; page <= 5; page++) {
      const cl = await companiesApi.list({ size: 100, sort: 'leadScore,desc', page })
      all.push(...cl.records)
      if (cl.records.length < 100 || all.length >= cl.total) break
    }
    companies.value = all.filter(
      (c) => !c.archived && !['DO_NOT_CONTACT', 'WON', 'LOST'].includes(c.leadStatus),
    )
    accounts.value = al
    templates.value = tl.records
    accountId.value = al.find((a) => a.enabled && a.smtpStatus === 'CONNECTED')?.id ?? null
    templateId.value = tl.records[0]?.id ?? null
    if (props.draftId) await loadDraft(props.draftId)
  } catch (e) {
    error.value = toApiError(e)
  } finally {
    loading.value = false
  }
}

async function loadDraft(id: string): Promise<void> {
  const cp = await emailApi.getCampaign(id)
  name.value = cp.name
  templateId.value = cp.templateId
  accountId.value = cp.accountId
  selected.value = cp.targets.map((x) => String(x.companyId))
  recipient.value = Object.fromEntries(cp.targets.map((x) => [String(x.companyId), x.contactId]))
  await loadContacts()
}

async function loadContacts(): Promise<void> {
  const missing = selected.value.filter((id) => !contactsByCompany.value[id])
  await Promise.all(
    missing.map(async (id) => {
      try {
        const p = await companiesApi.listContacts(id, { size: 100 })
        contactsByCompany.value[id] = p.records
        if (!(id in recipient.value)) {
          // Auto-pick the first selectable contact: prefer OK, then any contact the
          // picker would not disable (UNVERIFIED is still sendable — only BLOCKED /
          // NO_EMAIL / ARCHIVED are off the table). Picking only OK left campaigns
          // with a single UNVERIFIED contact without a recipient, and the backend
          // rejects a target without contactId.
          const disabled = new Set(['BLOCKED', 'NO_EMAIL', 'ARCHIVED'])
          const best = p.records.find((c) => c.contactability?.state === 'OK')
            ?? p.records.find((c) => !disabled.has(c.contactability?.state))
          recipient.value[id] = best?.id ?? null
        }
      } catch {
        contactsByCompany.value[id] = []
      }
    }),
  )
}

async function loadPreview(): Promise<void> {
  const target = recipientList.value[previewIndex.value]
  if (!templateId.value || !target) {
    preview.value = null
    return
  }
  previewing.value = true
  try {
    preview.value = await emailApi.previewEmail({
      templateId: templateId.value,
      subject: '',
      body: '',
      companyId: target.companyId,
      contactId: target.contactId,
      accountId: accountId.value,
    })
  } catch (e) {
    preview.value = null
    actionError(e)
  } finally {
    previewing.value = false
  }
}

async function loadCheck(): Promise<void> {
  if (!templateId.value || !accountId.value) return
  checking.value = true
  try {
    check.value = await emailApi.checkCampaign({
      templateId: templateId.value,
      accountId: accountId.value,
      targets: recipientList.value,
    })
  } catch (e) {
    actionError(e)
  } finally {
    checking.value = false
  }
}

async function next(): Promise<void> {
  if (step.value === 0) {
    if (selected.value.length > 200) return actionError(new Error(t('email.wizard.maxTargets')))
    await loadContacts()
    step.value = 1
  } else if (step.value === 1) {
    step.value = 2
    previewIndex.value = 0
    await loadPreview()
  } else {
    step.value = 3
    await loadCheck()
  }
}
function movePreview(d: number): void {
  previewIndex.value = (previewIndex.value + d + recipientList.value.length) % Math.max(1, recipientList.value.length)
  void loadPreview()
}

async function save(approve: boolean): Promise<void> {
  if (!name.value.trim()) {
    step.value = 3
    return actionError(new Error(t('email.wizard.errName')))
  }
  if (approve && !approved.value) return actionError(new Error(t('email.wizard.errApproval')))
  if (approve && startMode.value === 'at' && !startAt.value) return actionError(new Error(t('email.wizard.errSchedule')))
  saving.value = true
  const body = {
    name: name.value.trim(),
    templateId: templateId.value,
    accountId: accountId.value,
    targets: selected.value.map((id) => ({ companyId: id, contactId: recipient.value[id] ?? null })),
    approve,
    approved: approve,
    scheduleAt: startMode.value === 'at' && startAt.value ? startAt.value.toISOString() : null,
  }
  try {
    const cp = props.draftId ? await emailApi.updateCampaign(props.draftId, body) : await emailApi.createCampaign(body)
    ElMessage.success(
      approve
        ? t('email.wizard.created', { id: `CMP-${cp.id}`, queued: cp.queued ?? 0 })
        : t('email.wizard.draftSaved', { id: `CMP-${cp.id}` }),
    )
    savedAndClosed.value = true
    emit('update:open', false)
    emit('done')
  } catch (e) {
    actionError(e)
  } finally {
    saving.value = false
  }
}

watch(
  () => props.open,
  (v) => {
    if (v) void init()
  },
  { immediate: true },
)
watch(
  () => [step.value, templateId.value, previewIndex.value],
  () => {
    if (step.value === 2) void loadPreview()
  },
)
watch(
  () => step.value,
  (v) => {
    if (v === 3) void loadCheck()
  },
)
</script>

<style scoped>
.wizard__steps {
  margin-bottom: 14px;
}
.wizard__body {
  min-height: 320px;
}
.wizard__stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.wizard__hint {
  font-size: 12.5px;
  color: var(--text-3);
  margin: 0;
}
.wizard__account {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}
.wizard__select {
  width: 320px;
}
.wizard__recipient {
  width: 100%;
}
</style>
