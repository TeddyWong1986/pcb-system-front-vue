<template>
  <el-dialog
    :model-value="modelValue"
    :title="mode === 'unlink' ? t('crm.tradeRecords.unlinkTitle', { id: record?.id ?? '' }) : t('crm.tradeRecords.linkTitle', { id: record?.id ?? '' })"
    width="min(560px, calc(100vw - 24px))"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @closed="reset"
  >
    <p v-if="mode === 'link'" class="small muted intro">
      {{ t('crm.tradeRecords.linkIntro', { importer: record?.importer ?? '—' }) }}
    </p>

    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent>
      <el-form-item v-if="mode === 'link'" :label="t('crm.tradeRecords.company')" prop="companyId">
        <CompanySelector v-model="form.companyId" :placeholder="t('crm.contacts.companyPlaceholder')" :label="t('crm.tradeRecords.company')" />
      </el-form-item>
      <el-form-item :label="mode === 'unlink' ? t('crm.tradeRecords.unlinkReason') : t('crm.tradeRecords.evidence')" prop="reason">
        <el-input
          v-model="form.reason"
          type="textarea"
          :rows="3"
          maxlength="300"
          show-word-limit
          :placeholder="mode === 'unlink' ? t('crm.tradeRecords.unlinkReasonHint') : t('crm.tradeRecords.evidenceHint')"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" :loading="saving" @click="submit">
        {{ mode === 'unlink' ? t('crm.tradeRecords.unlinkBtn') : t('crm.tradeRecords.linkBtn') }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Link / unlink a trade record (T11; prototype `linkTrade` / `unlinkTrade`).
 * Evidence is required in both directions: a record is never linked by importer name alone, and an
 * unlink must say why (DATA-SOURCE §10).
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import CompanySelector from '@/components/common/CompanySelector.vue'
import { tradeApi } from '@/api/modules/trade'
import { toApiError } from '@/api/errors'
import type { TradeRecordRow } from '@/types'

const props = defineProps<{
  modelValue: boolean
  record: TradeRecordRow | null
  mode: 'link' | 'unlink'
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [record: TradeRecordRow]
}>()

const { t } = useI18n()
const formRef = ref<FormInstance>()
const saving = ref(false)
const form = reactive<{ companyId: number | null; reason: string }>({ companyId: null, reason: '' })

const rules = computed<FormRules<typeof form>>(() => ({
  companyId: props.mode === 'link' ? [{ required: true, message: t('crm.tradeRecords.errCompany'), trigger: 'change' }] : [],
  reason: [
    { required: true, message: props.mode === 'unlink' ? t('crm.tradeRecords.errReason') : t('crm.tradeRecords.errEvidence'), trigger: 'blur' },
    { min: 3, message: t('crm.common.errShort'), trigger: 'blur' }
  ]
}))

watch(
  () => [props.modelValue, props.record?.id, props.mode] as const,
  ([open]) => {
    if (!open) return
    form.companyId = null
    form.reason = ''
    formRef.value?.clearValidate()
  },
  { immediate: true }
)

function reset(): void {
  form.companyId = null
  form.reason = ''
  formRef.value?.clearValidate()
}

async function submit(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid || !props.record) return
  saving.value = true
  try {
    const res = await tradeApi.link(props.record.id, {
      companyId: props.mode === 'unlink' ? null : form.companyId,
      reason: form.reason.trim()
    })
    ElMessage.success(
      props.mode === 'unlink'
        ? t('crm.tradeRecords.unlinkedToast', { id: res.id })
        : t('crm.tradeRecords.linkedToast', { id: res.id, name: res.companyName ?? '' })
    )
    emit('saved', res)
    emit('update:modelValue', false)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.intro {
  margin: 0 0 10px;
  line-height: 1.5;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
</style>
