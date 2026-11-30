<template>
  <el-dialog
    :model-value="visible"
    :title="current?.options.title ?? t('common.ui.confirmTitle')"
    width="min(520px, calc(100vw - 32px))"
    align-center
    append-to-body
    :close-on-click-modal="false"
    :close-on-press-escape="true"
    :before-close="cancel"
    class="confirm-dialog"
    @close="cancel"
  >
    <div class="confirm">
      <span class="confirm__icon" :class="{ 'confirm__icon--danger': current?.options.danger }" aria-hidden="true">
        <TriangleAlert :size="20" />
      </span>
      <div class="confirm__body">
        <p class="confirm__message">{{ current?.options.message }}</p>
        <p v-if="current?.options.detail" class="confirm__detail">{{ current.options.detail }}</p>
      </div>
    </div>
    <template #footer>
      <el-button class="confirm__cancel" @click="cancel">{{ current?.options.cancelText ?? t('common.ui.cancel') }}</el-button>
      <el-button class="confirm__ok" :type="current?.options.danger ? 'danger' : 'primary'" @click="accept">
        {{ current?.options.confirmText ?? t('common.ui.confirm') }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Host of the Promise-based confirm dialog (composables/useConfirm.ts; prototype `UI.confirm`).
 * Mounted once in App.vue. Confirm → true; Cancel, ×, Esc or a click on the mask → false.
 * Text is rendered as text (never HTML).
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { TriangleAlert } from 'lucide-vue-next'
import { pendingConfirm, settleConfirm } from '@/composables/useConfirm'

const { t } = useI18n()
const current = computed(() => pendingConfirm.value)
const visible = computed(() => current.value !== null)

function accept(): void {
  if (current.value) settleConfirm(current.value.id, true)
}

function cancel(): void {
  if (current.value) settleConfirm(current.value.id, false)
}
</script>

<style scoped>
.confirm {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.confirm__icon {
  color: var(--pcb-warning);
  flex: none;
  display: inline-flex;
}
.confirm__icon--danger {
  color: var(--pcb-danger);
}
.confirm__body {
  min-width: 0;
}
.confirm__message {
  margin: 0;
  color: var(--pcb-text);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.confirm__detail {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
  white-space: pre-wrap;
}
</style>
