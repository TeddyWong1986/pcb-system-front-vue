<template>
  <el-dialog
    :model-value="modelValue"
    :title="t('followup.complete.title', { id: task?.id ?? '' })"
    width="min(560px, calc(100vw - 32px))"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <el-form v-if="task" label-position="top" @submit.prevent="submit">
      <el-form-item :label="t('followup.complete.outcome')" required>
        <el-radio-group v-model="outcome" class="complete__outcomes">
          <el-radio value="EMAIL_SENT" :disabled="!canEmailSent" :title="canEmailSent ? undefined : t('followup.complete.oEmailSentNeedsJob')">
            {{ t('followup.complete.oEmailSent') }}
          </el-radio>
          <el-radio value="CALLED">{{ t('followup.complete.oCalled') }}</el-radio>
          <el-radio value="HANDLED_OUTSIDE">{{ t('followup.complete.oHandled') }}</el-radio>
          <el-radio value="OTHER">{{ t('followup.complete.oOther') }}</el-radio>
        </el-radio-group>
        <p v-if="outcome === 'EMAIL_SENT' && !canEmailSent" class="hint hint--warn" role="alert">
          {{ t('followup.complete.oEmailSentNeedsJob') }}
        </p>
      </el-form-item>
      <el-form-item :label="t('followup.complete.note')" :required="needsNote">
        <el-input v-model="note" type="textarea" :rows="3" :placeholder="needsNote ? t('followup.complete.noteHint') : ''" />
      </el-form-item>
      <el-form-item>
        <el-checkbox v-model="scheduleNext" :disabled="!nextRule">{{ t('followup.complete.nextStep') }}</el-checkbox>
        <p class="hint">{{ nextRule ? t('followup.complete.nextStepHint', { name: nextRule.name, day: nextRule.delayDays }) : t('followup.complete.noNext') }}</p>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" :loading="busy" @click="submit">{{ t('common.ui.save') }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Complete dialog (prototype `completeTask`): outcome radio — EMAIL_SENT is only selectable when
 * the task has an SMTP-accepted send job (canSendJob), "handled outside" / "other" need a note,
 * and the next plan step is pre-checked when a later enabled step exists.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { followupApi } from '@/api/modules/followup'
import { toApiError } from '@/api/errors'
import type { FollowupTask, FollowupRule } from '@/types'

const props = defineProps<{
  modelValue: boolean
  task: FollowupTask | null
  /** Later enabled EMAIL steps (computed by the page from the plan). */
  nextRule: FollowupRule | null
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; done: [] }>()

const { t } = useI18n()
const busy = ref(false)
const outcome = ref<string>('CALLED')
const note = ref('')
const scheduleNext = ref(true)

const canEmailSent = computed(() => props.task?.relatedEmail?.status === 'ACCEPTED')
const needsNote = computed(() => outcome.value === 'HANDLED_OUTSIDE' || outcome.value === 'OTHER')

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      outcome.value = canEmailSent.value ? 'EMAIL_SENT' : 'CALLED'
      note.value = ''
      scheduleNext.value = props.nextRule !== null
    }
  }
)

async function submit(): Promise<void> {
  if (!props.task) return
  if (!outcome.value) {
    ElMessage.error(t('followup.complete.errOutcome'))
    return
  }
  const noteText = note.value.trim()
  if (needsNote.value && noteText.length < 3) {
    ElMessage.error(t('followup.complete.errNote'))
    return
  }
  busy.value = true
  try {
    const r = await followupApi.completeTask(props.task.id, {
      outcome: outcome.value,
      note: noteText || undefined,
      scheduleNext: scheduleNext.value && props.nextRule !== null
    })
    ElMessage.success(t('followup.complete.doneMsg', { id: props.task.id }))
    if (r.next) {
      ElMessage.success(t('followup.complete.nextMsg', { name: r.next.ruleName, day: r.next.dueAt ? new Date(r.next.dueAt).getDate() : '' }))
    }
    emit('done')
    emit('update:modelValue', false)
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.complete__outcomes {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}
.hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin: 4px 0 0;
}
.hint--warn {
  color: var(--el-color-warning);
}
</style>
