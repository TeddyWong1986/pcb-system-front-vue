<template>
  <el-dialog
    :model-value="modelValue"
    :title="t('followup.newTask.title')"
    width="min(560px, calc(100vw - 32px))"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @closed="emit('closed')"
  >
    <el-form label-position="top" @submit.prevent="submit">
      <el-form-item :label="t('followup.newTask.company')" required>
        <CompanySelector v-model="companyId" :disabled="companyIdLocked" @select="onCompany" />
      </el-form-item>
      <el-form-item :label="t('followup.newTask.step')" required>
        <el-select v-model="ruleChoice" class="w-full" :aria-label="t('followup.newTask.step')">
          <el-option :label="t('followup.newTask.manual')" value="MANUAL" />
          <el-option
            v-for="r in emailSteps"
            :key="r.id"
            :label="`Day ${r.delayDays} — ${r.name}`"
            :value="r.id"
            :disabled="!r.templateEnabled"
          />
        </el-select>
        <p v-if="ruleChoice !== 'MANUAL'" class="hint">{{ t('followup.newTask.emailStepHint') }}</p>
      </el-form-item>
      <el-form-item :label="t('followup.newTask.contact')">
        <ContactSelector v-model="contactId" :company-id="companyId" />
      </el-form-item>
      <el-form-item :label="t('followup.newTask.due')" required>
        <el-date-picker
          v-model="due"
          type="date"
          :aria-label="t('followup.newTask.due')"
          :disabled-date="disabledDate"
          class="w-full"
        />
        <p class="hint">{{ t('followup.newTask.dueMin') }}</p>
      </el-form-item>
      <el-form-item :label="t('followup.newTask.note')">
        <el-input v-model="note" type="textarea" :rows="3" :placeholder="t('followup.newTask.notePh')" />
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
 * New follow-up task dialog (prototype `SH.newFollowupTask`): company → plan step → contact →
 * due date. EMAIL tasks must use a plan step (the mock rejects manual EMAIL tasks), manual tasks
 * need a note. The due date is today..+365d.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import CompanySelector from '@/components/common/CompanySelector.vue'
import ContactSelector from '@/components/common/ContactSelector.vue'
import { followupApi } from '@/api/modules/followup'
import { toApiError } from '@/api/errors'
import type { FollowupRule } from '@/types'

const props = defineProps<{
  modelValue: boolean
  /** Lock the company (opened from a company page) and preselect it. */
  companyId?: number | null
  companyName?: string | null
  /** Load rules yourself (Today page passes its loaded list; company tab fetches once). */
  emailSteps?: FollowupRule[]
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; created: [id: number]; closed: [] }>()

const { t } = useI18n()
const busy = ref(false)
const companyId = ref<number | null>(null)
const ruleChoice = ref<string>('MANUAL')
const contactId = ref<string | null>(null)
const due = ref<Date | null>(null)
const note = ref('')
const steps = ref<FollowupRule[]>([])

const companyIdLocked = computed(() => props.companyId != null)

const emailSteps = computed<FollowupRule[]>(() =>
  [...(props.emailSteps ?? steps.value)]
    .filter((r) => r.kind === 'EMAIL')
    .sort((a, b) => a.delayDays - b.delayDays)
)

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      companyId.value = props.companyId ?? null
      contactId.value = null
      ruleChoice.value = 'MANUAL'
      due.value = null
      note.value = ''
      if (!props.emailSteps) void loadSteps()
    }
  }
)

async function loadSteps(): Promise<void> {
  try {
    const res = await followupApi.listRules()
    steps.value = res.records
  } catch {
    steps.value = []
  }
}

function onCompany(): void {
  contactId.value = null
}

function disabledDate(d: Date): boolean {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const max = new Date(today)
  max.setDate(max.getDate() + 365)
  return d.getTime() < today.getTime() || d.getTime() > max.getTime()
}

async function submit(): Promise<void> {
  if (companyId.value === null) {
    ElMessage.error(t('followup.newTask.errCompany'))
    return
  }
  const day = due.value
  if (!day || disabledDate(day)) {
    ElMessage.error(t('followup.newTask.errDue'))
    return
  }
  const manual = ruleChoice.value === 'MANUAL'
  const noteText = note.value.trim()
  if (manual && noteText.length < 3) {
    ElMessage.error(t('followup.complete.errNote'))
    return
  }
  // The mock stores the due at 10:00 local for date-only input.
  day.setHours(10, 0, 0, 0)
  busy.value = true
  try {
    const r = await followupApi.createTask({
      companyId: companyId.value,
      kind: manual ? 'TASK' : 'EMAIL',
      ruleId: manual ? null : ruleChoice.value,
      contactId: contactId.value,
      dueAt: day.toISOString(),
      note: manual ? noteText : undefined
    })
    ElMessage.success(t('followup.newTask.created', { id: r.id }))
    emit('created', r.id)
    emit('update:modelValue', false)
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin: 4px 0 0;
}
</style>
