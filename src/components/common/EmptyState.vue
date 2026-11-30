<template>
  <div class="state">
    <div class="state__icon" aria-hidden="true"><slot name="icon"><Inbox :size="20" /></slot></div>
    <h4 class="state__title">{{ title ?? t('common.ui.noData') }}</h4>
    <p v-if="description" class="state__desc">{{ description }}</p>
    <el-button v-if="actionText" type="primary" size="small" class="state__action" @click="emit('action')">
      {{ actionText }}
    </el-button>
  </div>
</template>

<script setup lang="ts">
/** Empty state (prototype `UI.emptyState`): title, description, optional action. */
import { useI18n } from 'vue-i18n'
import { Inbox } from 'lucide-vue-next'

defineProps<{
  title?: string
  description?: string
  actionText?: string
}>()
const emit = defineEmits<{ action: [] }>()
const { t } = useI18n()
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
  background: #f3f4f6;
}
.state__title {
  margin: 4px 0 0;
  color: var(--pcb-text);
  font-size: 14px;
  font-weight: 600;
}
.state__desc {
  margin: 0;
  font-size: 12.5px;
}
.state__action {
  margin-top: 6px;
}
</style>
