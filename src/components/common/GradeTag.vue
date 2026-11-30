<template>
  <span v-if="letter" class="grade" :class="`grade--${letter}`" :title="t('common.ui.grade', { grade: letter })">
    <span aria-hidden="true">{{ letter }}</span>
    <span class="sr-only">{{ t('common.ui.grade', { grade: letter }) }}</span>
  </span>
  <span v-else class="grade grade--unknown" :title="t('common.ui.gradeUnknownTitle')">{{ t('common.ui.gradeUnknown') }}</span>
</template>

<script setup lang="ts">
/** Customer grade (prototype `UI.gradeTag`): A green · B blue · C orange · D grey · Unknown dashed. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LeadGrade } from '@/types'

const props = defineProps<{ grade: LeadGrade | null | undefined }>()
const { t } = useI18n()

const letter = computed<'A' | 'B' | 'C' | 'D' | null>(() =>
  props.grade === 'A' || props.grade === 'B' || props.grade === 'C' || props.grade === 'D' ? props.grade : null
)
</script>

<style scoped>
.grade {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 22px;
  padding: 0;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  white-space: nowrap;
}
.grade--A {
  background: #15803d;
}
.grade--B {
  background: var(--grade-b);
}
/* Darker orange than the token so white text keeps ≥ 4.5:1 contrast. */
.grade--C {
  background: #b45309;
}
.grade--D {
  background: #4b5563;
}
.grade--unknown {
  background: #fff;
  color: var(--pcb-text-secondary);
  border: 1px dashed #9ca3af;
  padding: 0 6px;
  font-weight: 500;
}
</style>
