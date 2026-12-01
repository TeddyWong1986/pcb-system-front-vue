<template>
  <el-dialog
    :model-value="modelValue"
    :title="t('datacenter.reject.title', { id: rawId })"
    width="min(520px, calc(100vw - 32px))"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <div class="rj__field">
      <label for="dc-reject-reason">{{ t('datacenter.reject.reason') }} <span class="rj__req" aria-hidden="true">*</span></label>
      <el-select
        id="dc-reject-reason"
        v-model="reason"
        :placeholder="t('datacenter.reject.selectPlaceholder')"
        :aria-invalid="!!error"
        aria-required="true"
        @change="error = ''"
      >
        <el-option v-for="r in REASONS" :key="r" :value="r" :label="t(`datacenter.reject.reasons.${r}`)" />
      </el-select>
      <span v-if="error" class="rj__err" role="alert">{{ error }}</span>
    </div>
    <div class="rj__field">
      <label for="dc-reject-note">{{ t('datacenter.reject.note') }}</label>
      <el-input id="dc-reject-note" v-model="note" type="textarea" :rows="3" maxlength="300" show-word-limit />
    </div>
    <p class="rj__info">{{ t('datacenter.reject.info') }}</p>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="danger" :loading="busy" @click="submit">{{ t('datacenter.reject.submit') }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Reject a raw record (prototype `rejectRecord`, Phase 4 `RejectDialog`): a reason is required,
 * a note is optional. The raw record and its source stay stored; a rejected record is excluded
 * from import until it is reopened.
 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { dataCenterApi } from '@/api/modules/datacenter'
import { errMsg } from '@/components/leadgen/helpers'

const props = defineProps<{ modelValue: boolean; rawId: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; rejected: [id: string] }>()
const { t } = useI18n()

const REASONS = ['notCompanyPage', 'outsideMarket', 'duplicateRaw', 'spam', 'noLicence', 'other'] as const

const reason = ref('')
const note = ref('')
const error = ref('')
const busy = ref(false)

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    reason.value = ''
    note.value = ''
    error.value = ''
  }
)

async function submit(): Promise<void> {
  if (!reason.value) {
    error.value = t('datacenter.reject.reasonRequired')
    return
  }
  busy.value = true
  try {
    await dataCenterApi.reviewNormalized(props.rawId, { decision: 'REJECT', reason: reason.value, note: note.value.trim() || undefined })
    void ElMessage.warning(t('datacenter.reject.rejectedToast', { id: props.rawId }))
    emit('rejected', props.rawId)
    emit('update:modelValue', false)
  } catch (e) {
    void ElMessage.error(errMsg(e))
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.rj__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 12px;
}
.rj__field label {
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
}
.rj__req {
  color: var(--pcb-danger);
}
.rj__err {
  font-size: 12px;
  color: var(--pcb-danger);
}
.rj__info {
  margin: 0;
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
</style>
