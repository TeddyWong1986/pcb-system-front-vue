<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1 class="page__title">{{ t('email.suppression.title') }}</h1>
        <p class="page__sub">{{ t('email.suppression.subtitle') }}</p>
      </div>
      <div class="page__btns">
        <el-button @click="exportOpen = true"><Download :size="15" aria-hidden="true" class="btn-icon" />{{ t('email.suppression.export') }}</el-button>
        <el-button type="primary" @click="openAdd"><Plus :size="15" aria-hidden="true" class="btn-icon" />{{ t('email.suppression.add') }}</el-button>
      </div>
    </header>

    <StatusBar v-model="reason" :items="pills" @change="onReason" />
    <p v-if="stats?.removed" class="page__removed">{{ t('email.suppression.removedNote', { n: stats.removed }) }}</p>
    <el-input v-model="keyword" :placeholder="t('email.suppression.searchPh')" clearable class="page__search" @keyup.enter="onSearch" @clear="onSearch" />

    <DataTable :table="table" :columns="columns" :empty-text="t('email.suppression.empty')" :empty-hint="t('email.suppression.emptyHint')" :caption="t('email.suppression.title')">
      <template #cell-value="{ row }">
        <span class="mono">{{ row.value }}</span>
        <span v-if="row.type === 'DOMAIN'" class="tag">{{ t('email.suppression.domain') }}</span>
      </template>
      <template #cell-reason="{ row }"><StatusTag :value="row.reason" /></template>
      <template #cell-addedAt="{ row }">{{ fmtDate(row.addedAt) }}</template>
      <template #cell-contacts="{ row }">
        <span :title="contactNames(row)">{{ row.contacts?.length ?? 0 }}</span>
      </template>
      <template #cell-actions="{ row }">
        <el-button text size="small" type="danger" @click="openRemove(row)">{{ t('email.suppression.remove') }}</el-button>
      </template>
    </DataTable>

    <el-dialog v-model="addOpen" :title="t('email.suppression.addTitle')" width="min(520px, calc(100vw - 32px))" append-to-body>
      <el-form label-position="top">
        <el-form-item :label="t('email.suppression.type')" required>
          <el-radio-group v-model="form.type">
            <el-radio value="EMAIL">{{ t('email.suppression.emailType') }}</el-radio>
            <el-radio value="DOMAIN">{{ t('email.suppression.domainType') }}</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="t('email.suppression.value')" required>
          <el-input v-model="form.value" :placeholder="t('email.suppression.valuePh')" />
        </el-form-item>
        <el-form-item :label="t('email.suppression.reason')" required>
          <el-select v-model="form.reason" class="w-full">
            <el-option value="MANUAL" :label="t('email.suppression.reasonManual')" />
            <el-option value="UNSUBSCRIBED" :label="t('email.suppression.reasonUnsub')" />
            <el-option value="INVALID" :label="t('email.suppression.reasonInvalid')" />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('email.suppression.note')" :required="form.reason === 'UNSUBSCRIBED'">
          <el-input v-model="form.note" type="textarea" :rows="3" :placeholder="form.reason === 'UNSUBSCRIBED' ? t('email.suppression.noteUnsub') : ''" />
        </el-form-item>
        <p class="hint">{{ t('email.suppression.bounceHint') }}</p>
      </el-form>
      <template #footer>
        <el-button @click="addOpen = false">{{ t('common.ui.cancel') }}</el-button>
        <el-button type="primary" :loading="busy" @click="submitAdd">{{ t('email.suppression.addBtn') }}</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="removeOpen" :title="t('email.suppression.removeTitle', { value: removing?.value ?? '' })" width="min(540px, calc(100vw - 32px))" append-to-body>
      <el-alert
        :type="removing?.reason === 'UNSUBSCRIBED' ? 'error' : 'warning'"
        :closable="false"
        show-icon
        :title="removing?.reason === 'UNSUBSCRIBED' ? t('email.suppression.warnUnsub') : removing?.reason === 'BOUNCED' ? t('email.suppression.warnBounced') : t('email.suppression.warnOther', { type: removing?.type === 'DOMAIN' ? t('email.suppression.domainType') : t('email.suppression.emailType') })"
      />
      <el-checkbox v-if="removing?.reason === 'UNSUBSCRIBED'" v-model="consent" class="remove__consent">
        {{ t('email.suppression.consent') }}
      </el-checkbox>
      <el-input
        v-model="evidence"
        type="textarea"
        :rows="3"
        :placeholder="t('email.suppression.evidenceMin')"
        :aria-label="t('email.suppression.evidence')"
        class="remove__field"
      />
      <p class="hint">{{ t('email.suppression.auditHint') }}</p>
      <template #footer>
        <el-button @click="removeOpen = false">{{ t('common.ui.cancel') }}</el-button>
        <el-button type="danger" :loading="busy" @click="submitRemove">{{ t('email.suppression.removeBtn') }}</el-button>
      </template>
    </el-dialog>

    <ExportDialog
      v-model="exportOpen"
      :columns="exportColumns"
      :filename="`suppressions-${Date.now()}.csv`"
      :get-rows="exportRows"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * T13 Suppression List (prototype pages-email.js `suppression`): checked at queue time and again by
 * the worker. Removing an unsubscribe needs explicit, documented consent (TBD-13).
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { Download, Plus } from 'lucide-vue-next'
import StatusBar from '@/components/common/StatusBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import DataTable from '@/components/common/DataTable.vue'
import ExportDialog from '@/components/common/ExportDialog.vue'
import { useTable } from '@/composables/useTable'
import { emailApi } from '@/api/modules/email'
import { toApiError } from '@/api/errors'
import { fmtDate } from '@/utils/format'
import type { SuppressionItem, SuppressionStats } from '@/types'
import type { ExportColumn, StatusBarItem, TableColumn } from '@/components/common/types'

const { t } = useI18n()
const stats = ref<SuppressionStats | null>(null)
const reason = ref('')
const keyword = ref('')
const addOpen = ref(false)
const removeOpen = ref(false)
const exportOpen = ref(false)
const busy = ref(false)
const removing = ref<SuppressionItem | null>(null)
const evidence = ref('')
const consent = ref(false)
const form = ref({ type: 'EMAIL', value: '', reason: 'MANUAL', note: '' })

const table = useTable<SuppressionItem>(async (q) => {
  const page = await emailApi.listSuppressions(q)
  stats.value = page.stats
  return page
})

const pills = computed<StatusBarItem[]>(() => [
  { value: '', label: t('email.suppression.all'), count: stats.value?.total },
  { value: 'UNSUBSCRIBED', label: t('email.suppression.unsubscribed'), count: stats.value?.UNSUBSCRIBED },
  { value: 'BOUNCED', label: t('email.suppression.bounced'), count: stats.value?.BOUNCED },
  { value: 'INVALID', label: t('email.suppression.invalid'), count: stats.value?.INVALID },
  { value: 'MANUAL', label: t('email.suppression.manual'), count: stats.value?.MANUAL },
])
const columns: TableColumn[] = [
  { key: 'value', label: t('email.suppression.colValue') },
  { key: 'reason', label: t('email.suppression.colReason'), width: '130px' },
  { key: 'addedAt', label: t('email.suppression.colAdded'), width: '130px' },
  { key: 'source', label: t('email.suppression.colSource') },
  { key: 'contacts', label: t('email.suppression.colContacts'), width: '90px', align: 'center' },
  { key: 'actions', label: t('email.suppression.colActions'), width: '90px' },
]
const exportColumns: ExportColumn[] = [
  { key: 'value', label: t('email.suppression.colValue') },
  { key: 'reason', label: t('email.suppression.colReason') },
  { key: 'addedAt', label: t('email.suppression.colAdded') },
  { key: 'source', label: t('email.suppression.colSource') },
]

function fail(e: unknown): void {
  ElMessage.error(toApiError(e).message)
}
function contactNames(row: SuppressionItem): string {
  return (row.contacts ?? []).map((c) => c.fullName).join(', ')
}
function onReason(v: string): void {
  reason.value = v
  void table.query({ reason: v, keyword: keyword.value })
}
function onSearch(): void {
  void table.query({ reason: reason.value, keyword: keyword.value })
}
function openAdd(): void {
  form.value = { type: 'EMAIL', value: '', reason: 'MANUAL', note: '' }
  addOpen.value = true
}
async function submitAdd(): Promise<void> {
  if (!form.value.value.trim()) return fail(new Error(t('email.suppression.valuePh')))
  if (form.value.type === 'DOMAIN' && !form.value.value.includes('.')) return fail(new Error(t('email.suppression.errValue')))
  busy.value = true
  try {
    const r = await emailApi.createSuppression({
      type: form.value.type,
      value: form.value.value.trim(),
      reason: form.value.reason,
      note: form.value.note,
    })
    ElMessage.success(t('email.suppression.added', { value: r.value, n: r.affectedContacts }))
    addOpen.value = false
    await table.reload()
  } catch (e) {
    fail(e)
  } finally {
    busy.value = false
  }
}
function openRemove(row: SuppressionItem): void {
  removing.value = row
  evidence.value = ''
  consent.value = false
  removeOpen.value = true
}
async function submitRemove(): Promise<void> {
  if (!removing.value) return
  if (evidence.value.trim().length < 10) return fail(new Error(t('email.suppression.evidenceMin')))
  if (removing.value.reason === 'UNSUBSCRIBED' && !consent.value) return fail(new Error(t('email.suppression.consentRequired')))
  busy.value = true
  try {
    await emailApi.removeSuppression(removing.value.id, { evidence: evidence.value.trim(), consentConfirmed: consent.value })
    ElMessage.success(t('email.suppression.removed', { value: removing.value.value }))
    removeOpen.value = false
    await table.reload()
  } catch (e) {
    fail(e)
  } finally {
    busy.value = false
  }
}
async function exportRows(): Promise<Record<string, unknown>[]> {
  const page = await emailApi.listSuppressions({ reason: reason.value, keyword: keyword.value, size: 10000, page: 1 })
  return page.records as unknown as Record<string, unknown>[]
}
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px 28px;
}
.page__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.page__title {
  margin: 0;
  font-size: 20px;
}
.page__sub {
  margin: 4px 0 0;
  color: var(--text-3);
  font-size: 13px;
  max-width: 900px;
}
.page__btns {
  display: flex;
  gap: 8px;
}
.page__removed {
  margin: 0;
  font-size: 12px;
  color: var(--text-3);
}
.page__search {
  max-width: 340px;
}
.btn-icon {
  margin-right: 4px;
}
.mono {
  font-family: ui-monospace, monospace;
  font-size: 12.5px;
}
.tag {
  margin-left: 6px;
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 999px;
  background: #f3f4f6;
  color: #4b5563;
}
.hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-3);
}
.w-full {
  width: 100%;
}
.remove__consent {
  margin-top: 12px;
}
.remove__field {
  margin-top: 10px;
}
</style>
