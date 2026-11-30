<template>
  <div class="loading" role="status" aria-live="polite" aria-busy="true">
    <span class="sr-only">{{ label ?? t('common.ui.loading') }}</span>
    <div v-for="i in count" :key="i" class="loading__line" :style="{ width: `${Math.max(30, 90 - (i - 1) * 7)}%` }" aria-hidden="true" />
  </div>
</template>

<script setup lang="ts">
/** Skeleton rows (prototype `UI.loadingState`). `rows` is clamped to 1–20. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{ rows?: number; label?: string }>(), { rows: 5, label: undefined })
const { t } = useI18n()
const count = computed(() => Math.min(20, Math.max(1, Math.trunc(props.rows))))
</script>

<style scoped>
.loading {
  padding: 12px 0;
}
.loading__line {
  margin: 10px 0;
  height: 14px;
  border-radius: 4px;
  background: linear-gradient(90deg, #f3f4f6 25%, #e5e7eb 37%, #f3f4f6 63%);
  background-size: 400% 100%;
  animation: sk 1.4s ease infinite;
}
@keyframes sk {
  0% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0 50%;
  }
}
@media (prefers-reduced-motion: reduce) {
  .loading__line {
    animation: none;
  }
}
</style>
