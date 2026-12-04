<template>
  <div class="page">
    <PageHeader :title="t('email.accounts.title')" :subtitle="t('email.accounts.subtitle')">
      <template #actions>
        <el-button type="primary" :disabled="!!error" @click="openCreate">
          <Plus :size="15" />
          {{ t('email.accounts.add') }}
        </el-button>
      </template>
    </PageHeader>

    <el-alert type="info" :closable="false" show-icon class="page__alert" :title="t('email.accounts.info')" />

    <section class="card">
      <div class="card-body">
        <DataTable
          :table="table"
          :columns="columns"
          row-key="id"
          :caption="t('email.accounts.title')"
          :empty-text="t('email.accounts.empty')"
          :empty-hint="t('email.accounts.emptyHint')"
        >
          <template #cell-accountName="{ row }">
            <div class="cell-account">
              <b>{{ row.accountName }}</b>
              <el-tag v-if="!row.enabled" size="small" type="info">{{ t('email.accounts.disabled') }}</el-tag>
              <span class="mono small muted">{{ row.id }} · {{ row.authType || DASH }} {{ row.credentialHint || '' }}</span>
            </div>
          </template>

          <template #cell-emailAddress="{ row }">
            <div class="cell-account">
              <span>{{ row.emailAddress }}</span>
              <span class="small muted">{{ row.senderName || DASH }}</span>
            </div>
          </template>

          <template #cell-smtpHost="{ row }">
            <div class="cell-account">
              <span class="mono">{{ row.smtpHost }}:{{ row.smtpPort }}</span>
              <span class="small muted">{{ row.smtpSecurity }}</span>
            </div>
          </template>

          <template #cell-imapHost="{ row }">
            <div class="cell-account">
              <span class="mono">{{ row.imapHost }}:{{ row.imapPort }}</span>
              <span class="small muted">{{ row.imapSecurity }}</span>
            </div>
          </template>

          <template #cell-status="{ row }">
            <div class="cell-account">
              <div class="cell-tags">
                <StatusTag :value="row.smtpStatus" :options="CONNECTION_TEST_OPTIONS" :label="`SMTP ${statusText(row.smtpStatus)}`" />
                <StatusTag :value="row.imapStatus" :options="CONNECTION_TEST_OPTIONS" :label="`IMAP ${statusText(row.imapStatus)}`" />
              </div>
              <span class="small muted">
                {{ row.lastTestAt ? t('email.accounts.testedAgo', { value: fmtDateTime(row.lastTestAt) }) : t('email.accounts.neverTested') }}
              </span>
              <span v-if="row.smtpStatus !== 'CONNECTED' && row.smtpMessage" class="small muted">{{ row.smtpMessage }}</span>
            </div>
          </template>

          <template #cell-limit="{ row }">
            <div class="cell-account">
              <el-progress
                :percentage="limitPct(row)"
                :stroke-width="6"
                :show-text="false"
                :status="limitPct(row) >= 100 ? 'exception' : undefined"
                :aria-label="t('email.accounts.limitProgress', { sent: row.sentToday, limit: row.dailyLimit })"
              />
              <span class="small muted">
                {{ t('email.accounts.limitProgress', { sent: row.sentToday, limit: row.dailyLimit }) }}
                <template v-if="row.queued"> · {{ t('email.accounts.queued', { n: row.queued }) }}</template>
              </span>
            </div>
          </template>

          <template #cell-lastSyncAt="{ row }">
            <div class="cell-account">
              <span>{{ row.lastSyncAt ? fmtDateTime(row.lastSyncAt) : t('email.accounts.never') }}</span>
              <span v-if="row.checkpoint" class="small muted">{{ t('email.accounts.uid', { n: row.checkpoint.lastUid }) }}</span>
            </div>
          </template>

          <template #cell-actions="{ row }">
            <div class="acts">
              <el-button link size="small" @click="openEdit(row)">{{ t('email.accounts.edit') }}</el-button>
              <el-button link size="small" :disabled="!row.enabled" :loading="testing === `${row.id}-SMTP`" @click="test(row, 'SMTP')">
                {{ t('email.accounts.testSmtp') }}
              </el-button>
              <el-button link size="small" :disabled="!row.enabled" :loading="testing === `${row.id}-IMAP`" @click="test(row, 'IMAP')">
                {{ t('email.accounts.testImap') }}
              </el-button>
              <el-button
                link
                size="small"
                :disabled="!row.enabled || row.imapStatus !== 'CONNECTED' || syncing === row.id"
                :title="row.imapStatus === 'CONNECTED' ? undefined : t('email.accounts.testImapFirst')"
                :loading="syncing === row.id"
                @click="sync(row)"
              >
                {{ t('email.accounts.sync') }}
              </el-button>
              <el-button link size="small" @click="toggle(row)">
                {{ row.enabled ? t('email.accounts.disable') : t('email.accounts.enable') }}
              </el-button>
            </div>
          </template>
        </DataTable>
      </div>
    </section>

    <el-dialog
      :model-value="dialog.open"
      :title="dialog.id ? t('email.accountForm.editTitle', { name: form.name }) : t('email.accountForm.addTitle')"
      width="min(600px, calc(100vw - 24px))"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="(v: boolean) => !v && (dialog.open = false)"
      @closed="resetForm"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent>
        <div class="form__grid">
          <el-form-item :label="t('email.accountForm.name')" prop="name">
            <el-input v-model="form.name" maxlength="80" :placeholder="t('email.accountForm.namePh')" />
          </el-form-item>
          <el-form-item :label="t('email.accountForm.senderName')" prop="senderName">
            <el-input v-model="form.senderName" maxlength="80" :placeholder="t('email.accountForm.senderHint')" />
          </el-form-item>
        </div>
        <el-form-item :label="t('email.accountForm.email')" prop="email">
          <el-input v-model="form.email" maxlength="200" />
        </el-form-item>

        <h4 class="form__section">{{ t('email.accountForm.smtpSection') }}</h4>
        <div class="form__grid">
          <el-form-item :label="t('email.accountForm.host')" prop="smtpHost">
            <el-input v-model="form.smtpHost" placeholder="smtp.example.com" />
          </el-form-item>
          <el-form-item :label="t('email.accountForm.port')" prop="smtpPort">
            <el-input-number v-model="form.smtpPort" :min="1" :max="65535" controls-position="right" class="form__num" />
          </el-form-item>
        </div>
        <div class="form__grid">
          <el-form-item :label="t('email.accountForm.security')" prop="smtpSecurity">
            <el-select v-model="form.smtpSecurity">
              <el-option value="SSL/TLS" label="SSL/TLS" />
              <el-option value="STARTTLS" label="STARTTLS" />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('email.accountForm.smtpUser')" prop="smtpUser">
            <el-input v-model="form.smtpUser" autocomplete="off" />
          </el-form-item>
        </div>

        <h4 class="form__section">{{ t('email.accountForm.imapSection') }}</h4>
        <div class="form__grid">
          <el-form-item :label="t('email.accountForm.host')" prop="imapHost">
            <el-input v-model="form.imapHost" placeholder="imap.example.com" />
          </el-form-item>
          <el-form-item :label="t('email.accountForm.port')" prop="imapPort">
            <el-input-number v-model="form.imapPort" :min="1" :max="65535" controls-position="right" class="form__num" />
          </el-form-item>
        </div>
        <div class="form__grid">
          <el-form-item :label="t('email.accountForm.security')" prop="imapSecurity">
            <el-select v-model="form.imapSecurity">
              <el-option value="SSL/TLS" label="SSL/TLS" />
              <el-option value="STARTTLS" label="STARTTLS" />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('email.accountForm.imapUser')" prop="imapUser">
            <el-input v-model="form.imapUser" autocomplete="off" />
            <p class="form__hint">{{ t('email.accountForm.imapUserHint') }}</p>
          </el-form-item>
        </div>

        <div class="form__grid">
          <el-form-item :label="t('email.accountForm.authType')" prop="authType">
            <el-select v-model="form.authType">
              <el-option value="App password" :label="t('email.accountForm.authApp')" />
              <el-option value="OAuth 2.0" label="OAuth 2.0" />
              <el-option value="Password" :label="t('email.accountForm.authPassword')" />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('email.accountForm.dailyLimit')" prop="dailyLimit">
            <el-input-number v-model="form.dailyLimit" :min="1" :max="2000" controls-position="right" class="form__num" />
            <p class="form__hint">{{ t('email.accountForm.dailyLimitHint') }}</p>
          </el-form-item>
        </div>

        <el-form-item :label="t('email.accountForm.password')" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            autocomplete="new-password"
            :placeholder="dialog.hint ? t('email.accountForm.passwordEdit', { hint: dialog.hint }) : t('email.accountForm.passwordNew')"
          />
          <p class="form__hint">{{ t('email.accountForm.passwordHint') }}</p>
        </el-form-item>

        <p class="form__note">{{ t('email.accountForm.retestNote') }}</p>
        <p v-if="dialog.error" class="form__error" role="alert">{{ dialog.error }}</p>
      </el-form>

      <template #footer>
        <div class="form__footer">
          <el-button @click="dialog.open = false">{{ t('common.ui.cancel') }}</el-button>
          <el-button type="primary" :loading="dialog.saving" @click="save">
            {{ dialog.id ? t('email.accountForm.save') : t('email.accountForm.create') }}
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * Email Accounts (T12; prototype `PCB_VIEWS.emailAccounts`).
 *
 * SMTP sends, IMAP receives; a saved configuration is not a connection and a successful test is not
 * delivery. Credentials are write-only — only the last four characters ever come back. Changing any
 * connection parameter resets both statuses to NOT TESTED (the backend enforces it; the toast says so).
 */
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { Plus } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { useTable } from '@/composables/useTable'
import { useConfirm } from '@/composables/useConfirm'
import { emailApi, type AccountTestResult } from '@/api/modules/email'
import { toApiError } from '@/api/errors'
import { CONNECTION_TEST_OPTIONS } from '@/utils/constants'
import { DASH, fmtDateTime } from '@/utils/format'
import type { TableColumn } from '@/components/common/types'
import type { EmailAccountView } from '@/types'

const { t } = useI18n()
const confirm = useConfirm()

const testing = ref<string | null>(null)
const syncing = ref<number | null>(null)

const table = useTable<EmailAccountView>(async () => {
  const rows = await emailApi.listAccounts()
  return { records: rows, total: rows.length, page: 1, size: rows.length || 1 }
})

const error = computed(() => table.error)

const columns = computed<TableColumn[]>(() => [
  { key: 'accountName', label: t('email.accounts.colAccount') },
  { key: 'emailAddress', label: t('email.accounts.colEmail') },
  { key: 'smtpHost', label: t('email.accounts.colSmtp') },
  { key: 'imapHost', label: t('email.accounts.colImap') },
  { key: 'status', label: t('email.accounts.colStatus') },
  { key: 'limit', label: t('email.accounts.colLimit') },
  { key: 'lastSyncAt', label: t('email.accounts.colSync') },
  { key: 'actions', label: t('email.accounts.colActions'), align: 'right' }
])

function statusText(s: string): string {
  return s.replace(/_/g, ' ')
}

function limitPct(row: EmailAccountView): number {
  if (!row.dailyLimit) return 0
  return Math.min(100, Math.round((row.sentToday / row.dailyLimit) * 100))
}

async function test(row: EmailAccountView, protocol: 'SMTP' | 'IMAP'): Promise<void> {
  testing.value = `${row.id}-${protocol}`
  try {
    const res: AccountTestResult = await emailApi.testAccount(row.id, protocol)
    const text = t('email.accounts.testResult', {
      email: row.emailAddress,
      protocol,
      status: statusText(res.status),
      message: res.message
    })
    if (res.status === 'CONNECTED') ElMessage.success(text)
    else ElMessage.error(text)
    await table.load()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    testing.value = null
  }
}

async function sync(row: EmailAccountView): Promise<void> {
  syncing.value = row.id
  try {
    const [task] = await emailApi.syncInbox(row.id)
    if (!task) throw new Error('no task')
    ElMessage.success(t('email.accounts.syncStarted', { id: task.id, fromUid: task.fromUid }))
    let current = task
    for (let i = 0; i < 40 && current.status === 'RUNNING'; i += 1) {
      await new Promise((r) => setTimeout(r, 500))
      current = await emailApi.getSyncTask(current.id)
    }
    if (current.status === 'RUNNING') ElMessage.warning(t('email.accounts.syncFailed', { message: current.status }))
    else {
      ElMessage.success(
        t('email.accounts.syncFinished', {
          added: current.new,
          matched: current.matched,
          auto: current.auto,
          duplicates: current.duplicates
        })
      )
    }
    await table.load()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    syncing.value = null
  }
}

async function toggle(row: EmailAccountView): Promise<void> {
  const ok = await confirm({
    title: row.enabled ? t('email.accounts.disableTitle', { email: row.emailAddress }) : t('email.accounts.enableTitle', { email: row.emailAddress }),
    message: row.enabled ? t('email.accounts.disableDetail', { n: row.queued }) : t('email.accounts.enableDetail'),
    danger: row.enabled
  })
  if (!ok) return
  try {
    const res = await emailApi.setAccountEnabled(row.id, !row.enabled)
    const base = row.enabled ? t('email.accounts.toggled', { email: row.emailAddress, state: t('email.accounts.disabled') }) : t('email.accounts.toggled', { email: row.emailAddress, state: t('email.accounts.enabled') })
    ElMessage.success(res.pausedJobs ? `${base} · ${t('email.accounts.paused', { n: res.pausedJobs })}` : base)
    await table.load()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

interface AccountForm {
  name: string
  email: string
  senderName: string
  smtpHost: string
  smtpPort: number
  smtpSecurity: string
  smtpUser: string
  imapHost: string
  imapPort: number
  imapSecurity: string
  imapUser: string
  authType: string
  password: string
  dailyLimit: number
}

const formRef = ref<FormInstance | null>(null)
const dialog = reactive({ open: false, id: null as number | null, hint: '', saving: false, error: '' })

function blank(): AccountForm {
  return {
    name: '',
    email: '',
    senderName: '',
    smtpHost: '',
    smtpPort: 587,
    smtpSecurity: 'STARTTLS',
    smtpUser: '',
    imapHost: '',
    imapPort: 993,
    imapSecurity: 'SSL/TLS',
    imapUser: '',
    authType: 'App password',
    password: '',
    dailyLimit: 50
  }
}

const form = reactive<AccountForm>(blank())

const rules = computed<FormRules<AccountForm>>(() => ({
  name: [{ required: true, message: t('email.accountForm.errName'), trigger: 'blur' }],
  email: [{ required: true, message: t('email.accountForm.errEmail'), trigger: 'blur' }],
  smtpHost: [{ required: true, message: t('email.accountForm.errHost'), trigger: 'blur' }],
  imapHost: [{ required: true, message: t('email.accountForm.errHost'), trigger: 'blur' }],
  smtpUser: [{ required: true, message: t('email.accountForm.errUser'), trigger: 'blur' }],
  imapUser: [{ required: true, message: t('email.accountForm.errUser'), trigger: 'blur' }],
  // Write-only: a new account needs one, an edit keeps the stored one when the field is left blank.
  password: [
    {
      trigger: 'blur',
      validator: (_rule, value: string, callback: (error?: Error) => void) => {
        const v = String(value ?? '')
        if (!v && dialog.id === null) return callback(new Error(t('email.accountForm.errPassword')))
        if (v && v.length < 8) return callback(new Error(t('email.accountForm.errPasswordShort')))
        return callback()
      }
    }
  ]
}))

function openCreate(): void {
  Object.assign(form, blank())
  dialog.id = null
  dialog.hint = ''
  dialog.error = ''
  dialog.open = true
}

function openEdit(row: EmailAccountView): void {
  Object.assign(form, {
    name: row.accountName,
    email: row.emailAddress,
    senderName: row.senderName ?? '',
    smtpHost: row.smtpHost,
    smtpPort: row.smtpPort,
    smtpSecurity: row.smtpSecurity,
    smtpUser: row.smtpUser ?? row.username ?? '',
    imapHost: row.imapHost,
    imapPort: row.imapPort,
    imapSecurity: row.imapSecurity,
    imapUser: row.imapUser ?? row.username ?? '',
    authType: row.authType ?? 'App password',
    password: '',
    dailyLimit: row.dailyLimit
  })
  dialog.id = row.id
  dialog.hint = row.credentialHint ?? ''
  dialog.error = ''
  dialog.open = true
}

function resetForm(): void {
  Object.assign(form, blank())
  dialog.id = null
  dialog.hint = ''
  dialog.error = ''
  formRef.value?.clearValidate()
}

async function save(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  dialog.saving = true
  dialog.error = ''
  try {
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      email: form.email.trim(),
      senderName: form.senderName.trim(),
      smtpHost: form.smtpHost.trim(),
      smtpPort: form.smtpPort,
      smtpSecurity: form.smtpSecurity,
      smtpUser: form.smtpUser.trim(),
      imapHost: form.imapHost.trim(),
      imapPort: form.imapPort,
      imapSecurity: form.imapSecurity,
      imapUser: form.imapUser.trim(),
      authType: form.authType,
      dailyLimit: form.dailyLimit
    }
    if (form.password) payload.password = form.password
    if (dialog.id) {
      const res = await emailApi.updateAccount(dialog.id, payload)
      ElMessage.success(
        res.retestRequired
          ? t('email.accountForm.savedRetest', { email: form.email })
          : t('email.accountForm.saved', { email: form.email })
      )
    } else {
      await emailApi.createAccount(payload)
      ElMessage.success(t('email.accountForm.created', { email: form.email }))
    }
    dialog.open = false
    await table.load()
  } catch (e: unknown) {
    dialog.error = toApiError(e).message
  } finally {
    dialog.saving = false
  }
}
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.page__alert {
  margin: 0;
}
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  overflow: hidden;
}
.card-body {
  padding: 16px 20px 20px;
}
.cell-account {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.cell-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.mono {
  font-family: var(--pcb-font-mono, monospace);
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
.acts {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 2px 8px;
}
.form__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 12px;
}
.form__num {
  width: 100%;
}
.form__section {
  margin: 6px 0 10px;
  font-size: 13px;
  color: var(--pcb-text-secondary);
}
.form__hint,
.form__note {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.form__note {
  margin-top: 8px;
}
.form__error {
  margin: 8px 0 0;
  color: var(--pcb-danger);
  font-size: 13px;
}
.form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
@media (max-width: 640px) {
  .form__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
