<template>
  <el-dialog
    :model-value="modelValue"
    :title="title"
    width="min(520px, calc(100vw - 24px))"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @closed="reset"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent>
      <el-form-item v-if="choices.length" :label="t('crm.status.newStatus')" prop="to">
        <el-radio-group v-model="form.to">
          <el-radio v-for="s in choices" :key="s" :value="s">{{ t(`common.enums.leadStatus.${s}`) }}</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item :label="leavingDnc ? t('crm.status.reasonEvidence') : t('crm.status.reason')" prop="reason">
        <el-input
          v-model="form.reason"
          type="textarea"
          :rows="3"
          maxlength="300"
          show-word-limit
          :placeholder="leavingDnc ? t('crm.status.reasonHintDnc') : t('crm.status.reasonHint')"
        />
      </el-form-item>
    </el-form>

    <el-alert :type="leavingDnc || effectiveTarget === 'DO_NOT_CONTACT' ? 'warning' : 'info'" :closable="false" show-icon>
      <ul class="effects">
        <li v-for="line in effects" :key="line">{{ line }}</li>
      </ul>
    </el-alert>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" :loading="saving" @click="submit">{{ t('crm.status.confirm') }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Lead-status change with reason (T10; prototype pages-crm.js `reasonDialog` / `changeStatus`).
 *
 * - LOST / NURTURE / DO_NOT_CONTACT need a reason; leaving DO_NOT_CONTACT needs one too (TBD-12/13).
 * - The dialog only collects the reason: the API applies the follow-up stop rules and answers 422 for
 *   a manual REPLIED, so the UI never invents a different rule set.
 * - Effects on open follow-ups are spelled out before confirming.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import { LEAD_STATUS_FOLLOWUP_EFFECT } from '@/utils/constants'
import type { CompanyUpdateResult, LeadStatus } from '@/types'

const props = defineProps<{
  modelValue: boolean
  companyId: number
  companyName: string
  from: LeadStatus
  /** Status to set; ignored when `choices` is given. */
  to: LeadStatus
  openFollowups: number
  version: number
  /** Pipeline "Disqualified" column: the user picks LOST / NURTURE / DO_NOT_CONTACT. */
  choices?: LeadStatus[]
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  changed: [result: CompanyUpdateResult]
}>()

const { t } = useI18n()
const formRef = ref<FormInstance>()
const saving = ref(false)
const form = reactive({ to: props.to, reason: '' })
const choices = computed(() => props.choices ?? [])
const effectiveTarget = computed<LeadStatus>(() => (choices.value.length ? form.to : props.to))
const leavingDnc = computed(() => props.from === 'DO_NOT_CONTACT')
const title = computed(() =>
  choices.value.length
    ? t('crm.status.title')
    : t('crm.status.transition', { from: label(props.from), to: label(props.to) })
)

function label(s: LeadStatus): string {
  return t(`common.enums.leadStatus.${s}`)
}

const rules = computed<FormRules<typeof form>>(() => ({
  to: choices.value.length ? [{ required: true, message: t('crm.status.chooseStatus'), trigger: 'change' }] : [],
  reason: [
    { required: true, message: t('crm.status.errReason'), trigger: 'blur' },
    { min: 3, message: t('crm.status.errShort'), trigger: 'blur' }
  ]
}))

const effects = computed<string[]>(() => {
  const target = effectiveTarget.value
  const out: string[] = []
  if (target === 'DO_NOT_CONTACT') out.push(t('crm.status.effectDnc'))
  else if (target === 'LOST') out.push(t('crm.status.effectLost'))
  else if (target === 'NURTURE') out.push(t('crm.status.effectNurture'))
  if (props.openFollowups && LEAD_STATUS_FOLLOWUP_EFFECT[target]) out.push(t('crm.status.effectTasks', { n: props.openFollowups }))
  if (leavingDnc.value) out.push(t('crm.status.effectDncLeave'))
  out.push(t('crm.status.effectRecorded'))
  return out
})

watch(
  () => [props.modelValue, props.to] as const,
  ([open, to]) => {
    if (open) {
      form.to = to
      form.reason = ''
      formRef.value?.clearValidate()
    }
  },
  { immediate: true }
)

function reset(): void {
  form.reason = ''
  formRef.value?.clearValidate()
}

async function submit(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    const res = await companiesApi.update(props.companyId, {
      leadStatus: effectiveTarget.value,
      reason: form.reason.trim(),
      version: props.version
    })
    ElMessage({
      type: res.stopped ? 'warning' : 'success',
      message: res.stopped
        ? t('crm.status.changedTasks', { name: props.companyName, status: label(effectiveTarget.value), n: res.stopped })
        : t('crm.status.changed', { name: props.companyName, status: label(effectiveTarget.value) })
    })
    emit('changed', res)
    emit('update:modelValue', false)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.effects {
  margin: 0;
  padding-left: 18px;
  font-size: 12.5px;
  line-height: 1.6;
}
</style>
