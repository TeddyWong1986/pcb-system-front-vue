<template>
  <div class="state state--error" role="alert">
    <div class="state__icon" aria-hidden="true"><TriangleAlert :size="20" /></div>
    <h4 class="state__title">{{ title ?? t('common.ui.errorTitle') }}</h4>
    <p class="state__desc">{{ text }}</p>
    <p class="state__note">{{ t('common.ui.errorNoFallback') }}</p>
    <el-button size="small" class="state__action" :loading="retrying" @click="emit('retry')">
      <RefreshCw v-if="!retrying" :size="14" aria-hidden="true" class="state__retry-icon" />
      {{ t('common.ui.retry') }}
    </el-button>
  </div>
</template>

<script setup lang="ts">
/**
 * Error state with Retry (prototype `UI.errorState`). States explicitly that no cached or sample
 * numbers are shown instead. Pass an ApiError (`error`) or a `message`; the code is prefixed "[503] …".
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RefreshCw, TriangleAlert } from 'lucide-vue-next'
import type { ApiError } from '@/api/errors'

const props = defineProps<{
  error?: ApiError | null
  message?: string
  title?: string
  retrying?: boolean
}>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()

const text = computed(() => {
  if (props.error) return props.error.code > 0 ? `[${props.error.code}] ${props.error.message}` : props.error.message
  return props.message ?? t('common.ui.requestFailed')
})
</script>

<style scoped>
.state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 40px 16px;
  gap: 8px;
  color: var(--pcb-text-secondary);
}
.state__icon {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #fee2e2;
  color: var(--pcb-danger);
}
.state__title {
  margin: 4px 0 0;
  color: var(--pcb-text);
  font-size: 14px;
  font-weight: 600;
}
.state__desc,
.state__note {
  margin: 0;
  font-size: 12.5px;
  overflow-wrap: anywhere;
}
.state__action {
  margin-top: 6px;
}
.state__retry-icon {
  margin-right: 4px;
}
</style>
