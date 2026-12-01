<template>
  <div class="il">
    <p v-if="!issues.length" class="il__ok"><CircleCheck :size="14" aria-hidden="true" /> {{ t('datacenter.drawer.issuesEmpty') }}</p>
    <ul v-else class="il__list">
      <li v-for="(issue, i) in issues" :key="`${issue.field}-${i}`" class="il__item">
        <StatusTag :value="issue.level" :options="ISSUE_LEVEL_OPTIONS" />
        <span>
          <b>{{ issue.field === '*' ? t('datacenter.drawer.issuesRecord') : issue.field }}</b> — {{ issue.message }}
          <span v-if="issue.suggestion" class="il__suggestion">{{ issue.suggestion }}</span>
        </span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
/**
 * Normalization issues (prototype `issuesHtml`, Phase 4 `IssueList`): Error / Warning plus the
 * rule's suggestion. A suggestion is never applied automatically (TBD-04).
 */
import { useI18n } from 'vue-i18n'
import { CircleCheck } from 'lucide-vue-next'
import StatusTag from '@/components/common/StatusTag.vue'
import { ISSUE_LEVEL_OPTIONS } from './shared'
import type { NormalizeIssue } from '@/types'

defineProps<{ issues: NormalizeIssue[] }>()
const { t } = useI18n()
</script>

<style scoped>
.il__ok {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0;
  font-size: 12.5px;
  color: var(--pcb-success);
}
.il__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.il__item {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  font-size: 12.5px;
  line-height: 1.5;
}
.il__suggestion {
  display: block;
  color: var(--pcb-text-secondary);
}
</style>
