<template>
  <el-dialog
    :model-value="modelValue"
    :title="t('followup.reschedule.title', { id: task?.id ?? '' })"
    width="min(520px, calc(100vw - 32px))"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <el-form label-position="top" @submit.prevent="submit">
      <el-form-item :label="t('followup.reschedule.due')" required>
        <div class="quick" role="group" :aria-label="t('followup.reschedule.due')">
          <el-button size="small" @click="quick(0)">{{ t('followup.reschedule.quick.today') }}</el-button>
          <el-button size="small" @click="quick(1)">{{ t('followup.reschedule.quick.tomorrow') }}</el-button>
          <el-button size="small" @click="quick(3)">{{ t('followup.reschedule.quick.d3') }}</el-button>
          <el-button size="small" @click="quick(7)">{{ t('followup.reschedule.quick.d7') }}</el-button>
          <el-button size="small" @click="quick(14)">{{ t('followup.reschedule.quick.d14') }}</el-button>
        </div>
        <el-date-picker
          v-model="due"
          type="date"
          :aria-label="t('followup.reschedule.due')"
          :disabled-date="disabledDate"
          class="w-full"
        />
      </el-form-item>
      <el-form-item :label="t('followup.reschedule.reason')">
        <el-input v-model="reason" type="textarea" :rows="2" />
        <p class="hint">{{ t('followup.reschedule.reasonHint') }}</p>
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
 * Reschedule dialog (prototype `rescheduleTask`): quick day buttons + date picker; postponing by
 * more than 14 days requires a reason (the mock returns 422 otherwise).
 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { followupApi } from '@/api/modules/followup'
import { toApiError } from '@/api/errors'
import { fmtDate } from '@/utils/format'
import type { FollowupTask } from '@/types'

const props = defineProps<{
  modelValue: boolean
  task: FollowupTask | null
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; done: [] }>()

const { t } = useI18n()
const busy = ref(false)
const due = ref<Date | null>(null)
const reason = ref('')

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      due.value = null
      reason.value = ''
    }
  }
)

function startOfToday(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

function quick(days: number): void {
  const d = startOfToday()
  d.setDate(d.getDate() + days)
  due.value = d
}

function disabledDate(d: Date): boolean {
  const today = startOfToday()
  const max = new Date(today)
  max.setDate(max.getDate() + 365)
  return d.getTime() < today.getTime() || d.getTime() > max.getTime()
}

async function submit(): Promise<void> {
  if (!props.task) return
  const day = due.value
  if (!day || disabledDate(day)) {
    ElMessage.error(t('followup.reschedule.errDue'))
    return
  }
  const noteText = reason.value.trim()
  busy.value = true
  try {
    await followupApi.rescheduleTask(props.task.id, { dueAt: fmtDate(day), reason: noteText || undefined })
    ElMessage.success(t('followup.reschedule.doneMsg', { id: props.task.id }))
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
.quick {
  display: flex;
  gap: 6px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}
.hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin: 4px 0 0;
}
</style>
