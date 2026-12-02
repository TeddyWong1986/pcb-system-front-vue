<template>
  <el-dialog
    :model-value="modelValue"
    :title="t('crm.companies.archiveTitle')"
    width="min(520px, calc(100vw - 24px))"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @closed="reason = ''"
  >
    <p class="arch__q">{{ t('crm.companies.archiveMessage', { name: company?.companyName ?? '' }) }}</p>
    <ul class="arch__list">
      <li>{{ t('crm.companies.archiveKeep') }}</li>
      <li>{{ company?.openFollowups ? t('crm.companies.archiveTasks', { n: company.openFollowups }) : t('crm.companies.archiveNoTasks') }}</li>
      <li>{{ t('crm.companies.archiveHidden') }}</li>
    </ul>
    <label class="arch__label" for="archive-reason">{{ t('crm.companies.archiveReason') }}</label>
    <el-input id="archive-reason" v-model="reason" maxlength="200" :placeholder="t('crm.companies.archiveReasonHint')" />

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="danger" :loading="saving" @click="submit">{{ t('crm.companies.archiveConfirm') }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Archive company (T10; prototype `archiveCompany`). Soft delete: contacts, emails, sources, trade
 * records and the timeline stay; open follow-ups are cancelled by the API (count shown up front).
 */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import type { CompanyRow } from '@/types'

const props = defineProps<{
  modelValue: boolean
  company: CompanyRow | null
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  archived: [result: { id: number; stoppedTasks: number }]
}>()

const { t } = useI18n()
const reason = ref('')
const saving = ref(false)

async function submit(): Promise<void> {
  if (!props.company) return
  saving.value = true
  try {
    const res = await companiesApi.archive(props.company.id, reason.value.trim())
    ElMessage({
      type: 'warning',
      message: res.stoppedTasks
        ? t('crm.companies.archiveToastTasks', { name: props.company.companyName, n: res.stoppedTasks })
        : t('crm.companies.archiveToast', { name: props.company.companyName })
    })
    emit('archived', res)
    emit('update:modelValue', false)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.arch__q {
  margin: 0 0 8px;
  font-weight: 500;
}
.arch__list {
  margin: 0 0 14px;
  padding-left: 18px;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--pcb-text-secondary);
}
.arch__label {
  display: block;
  font-size: 12.5px;
  margin-bottom: 6px;
  color: var(--pcb-text-secondary);
}
</style>
