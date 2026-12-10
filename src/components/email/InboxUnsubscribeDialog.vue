<template>
  <el-dialog
    :model-value="open"
    :title="t('email.inbox.unsubTitle', { from: fromEmail })"
    width="min(560px, calc(100vw - 32px))"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:open', v)"
  >
    <el-alert type="warning" :closable="false" show-icon :title="t('email.inbox.unsubWarn')" />
    <p class="hint">{{ t('email.inbox.unsubEffect') }}</p>
    <el-checkbox v-model="wholeDomain">{{ t('email.inbox.wholeDomain', { domain }) }}</el-checkbox>
    <template #footer>
      <el-button @click="emit('update:open', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="danger" :loading="busy" @click="submit">{{ t('email.inbox.confirmUnsub') }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/** Unsubscribe confirmation (T13): explicit human action; writes to the suppression list. */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { emailApi } from '@/api/modules/email'
import { toApiError } from '@/api/errors'

const props = defineProps<{ open: boolean; mailId: string; fromEmail: string; domain: string }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; done: [] }>()
const { t } = useI18n()
const busy = ref(false)
const wholeDomain = ref(false)

async function submit(): Promise<void> {
  busy.value = true
  try {
    const value = wholeDomain.value ? props.domain : props.fromEmail
    const r = await emailApi.createSuppression({
      type: wholeDomain.value ? 'DOMAIN' : 'EMAIL',
      value,
      reason: 'UNSUBSCRIBED',
      source: `Inbox message #${props.mailId}`,
      note: t('email.inbox.evidenceUnsub', { id: props.mailId }),
      emailId: props.mailId,
    })
    ElMessage.success(t('email.inbox.unsubDone', { value, id: r.id, n: r.affectedContacts }))
    emit('update:open', false)
    emit('done')
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.hint {
  margin: 8px 0;
  font-size: 12px;
  color: var(--text-3);
}
</style>
