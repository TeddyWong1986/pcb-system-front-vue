<template>
  <DetailDrawer v-model="open" :title="t('followup.drawer.title', { id: task?.id ?? '' })" size="640px">
    <template v-if="task">
      <el-alert
        v-if="task.state === 'PAUSED' && task.stopReason"
        type="warning"
        :closable="false"
        show-icon
        :title="`${t('followup.drawer.stopReason')}: ${task.stopReason}`"
        class="drawer__alert"
      />
      <el-alert
        v-else-if="task.state === 'CANCELLED' && task.stopReason"
        type="info"
        :closable="false"
        show-icon
        :title="`${t('followup.drawer.stopReason')}: ${task.stopReason}`"
        class="drawer__alert"
      />

      <div v-if="full && full.blockers.length" class="drawer__blockers" role="alert">
        <p class="drawer__blockers-title">{{ t('followup.drawer.resumeBlocked') }}</p>
        <ul>
          <li v-for="b in full.blockers" :key="b">{{ b }}</li>
        </ul>
      </div>

      <dl class="kv">
        <div class="kv__row">
          <dt>{{ t('followup.drawer.company') }}</dt>
          <dd>
            <RouterLink :to="`/crm/companies/${task.companyId}?tab=follow-up`" class="kv__link">
              {{ task.companyName }}
            </RouterLink>
            <GradeTag v-if="task.companyGrade !== 'UNKNOWN'" :grade="task.companyGrade" />
          </dd>
        </div>
        <div class="kv__row">
          <dt>{{ t('followup.drawer.contact') }}</dt>
          <dd>{{ task.contactName ?? DASH }}<span v-if="task.contactEmail" class="kv__sub"> · {{ task.contactEmail }}</span></dd>
        </div>
        <div class="kv__row">
          <dt>{{ t('followup.drawer.kind') }}</dt>
          <dd><StatusTag :value="task.kind" :options="FOLLOWUP_KIND_OPTIONS" /></dd>
        </div>
        <div class="kv__row">
          <dt>{{ t('followup.drawer.planStep') }}</dt>
          <dd>{{ task.ruleName ?? t('followup.history.ruleManual') }}</dd>
        </div>
        <div class="kv__row">
          <dt>{{ t('followup.drawer.dueAt') }}</dt>
          <dd>{{ fmtDateTime(task.dueAt) }}</dd>
        </div>
        <div v-if="task.completedAt" class="kv__row">
          <dt>{{ t('followup.drawer.completedAt') }}</dt>
          <dd>{{ fmtDateTime(task.completedAt) }}</dd>
        </div>
        <div v-if="task.outcome" class="kv__row">
          <dt>{{ t('followup.drawer.outcome') }}</dt>
          <dd><StatusTag :value="task.outcome" :options="FOLLOWUP_OUTCOME_OPTIONS" /></dd>
        </div>
        <div v-if="task.note" class="kv__row">
          <dt>{{ t('followup.drawer.note') }}</dt>
          <dd>{{ task.note }}</dd>
        </div>
        <div class="kv__row">
          <dt>{{ t('followup.drawer.status') }}</dt>
          <dd><StatusTag :value="task.display" :options="FOLLOWUP_DISPLAY_OPTIONS" /></dd>
        </div>
        <div class="kv__row">
          <dt>{{ t('followup.drawer.relatedEmail') }}</dt>
          <dd>
            <template v-if="task.relatedEmail">
              <RouterLink :to="`/email/sent?job=${task.relatedEmail.id}`" class="kv__link">{{ task.relatedEmail.subject ?? `#${task.relatedEmail.id}` }}</RouterLink>
              <span class="kv__sub"> · {{ fmtDate(task.relatedEmail.at) }} · {{ task.relatedEmail.status }}</span>
            </template>
            <span v-else>{{ t('followup.drawer.relatedNone') }}</span>
          </dd>
        </div>
      </dl>

      <section v-if="full" class="drawer__history" :aria-label="t('followup.drawer.history')">
        <h3 class="drawer__h">{{ t('followup.drawer.history') }}</h3>
        <AppTimeline :items="historyItems" />
      </section>
    </template>
    <template v-if="task && $slots.footer" #footer>
      <slot name="footer" :task="task" />
    </template>
  </DetailDrawer>
</template>

<script setup lang="ts">
/**
 * Follow-up task drawer (prototype pages-followup.js `openTask`): status, stop reason, resume
 * blockers, key fields (company link with the follow-up tab, related email) and the history
 * timeline (newest first). Read-only — actions live on the pages.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import { followupApi } from '@/api/modules/followup'
import { toApiError } from '@/api/errors'
import { DASH, fmtDate, fmtDateTime } from '@/utils/format'
import {
  FOLLOWUP_DISPLAY_OPTIONS,
  FOLLOWUP_KIND_OPTIONS,
  FOLLOWUP_OUTCOME_OPTIONS
} from '@/utils/constants'
import type { FollowupTask, FollowupTaskFull } from '@/types'
import type { TimelineItem } from '@/components/common/types'

const props = defineProps<{
  /** The row from the list (opens instantly); the full detail is fetched on open. */
  task: FollowupTask | null
  modelValue: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const { t } = useI18n()
const open = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit('update:modelValue', v)
})
const full = ref<FollowupTaskFull | null>(null)

watch(
  () => [props.modelValue, props.task?.id] as const,
  async ([visible, id]) => {
    full.value = null
    if (visible && props.task) {
      try {
        full.value = await followupApi.getTask(props.task.id)
      } catch {
        full.value = null
      }
    }
    void id
  },
  { immediate: true }
)

const task = computed<FollowupTask | null>(() => full.value ?? props.task)

const historyItems = computed<TimelineItem[]>(() =>
  [...(full.value?.history ?? [])].reverse().map((h) => ({
    text: h.detail ? `${h.event} — ${h.detail}` : h.event,
    at: h.at ?? '',
    meta: h.by || undefined,
    tone:
      h.event === 'Completed'
        ? 'success'
        : h.event === 'Cancelled' || h.event.startsWith('Stopped')
          ? 'danger'
          : h.event === 'Paused' || h.event === 'Rescheduled'
            ? 'warning'
            : 'info'
  }))
)
</script>

<style scoped>
.drawer__alert {
  margin-bottom: 12px;
}
.drawer__blockers {
  border: 1px solid var(--el-color-danger-light-7);
  background: var(--el-color-danger-light-9);
  border-radius: 6px;
  padding: 10px 12px;
  margin-bottom: 12px;
}
.drawer__blockers-title {
  font-weight: 600;
  margin: 0 0 6px;
}
.drawer__blockers ul {
  margin: 0;
  padding-left: 18px;
}
.kv {
  margin: 0;
}
.kv__row {
  display: grid;
  grid-template-columns: 110px 1fr;
  gap: 8px;
  padding: 7px 0;
  border-bottom: 1px solid var(--pcb-border, #e5e7eb);
}
.kv__row dt {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.kv__row dd {
  margin: 0;
  min-width: 0;
  word-break: break-word;
}
.kv__link {
  color: var(--el-color-primary);
  text-decoration: none;
}
.kv__link:hover {
  text-decoration: underline;
}
.kv__sub {
  color: var(--el-text-color-secondary);
}
.drawer__history {
  margin-top: 16px;
}
.drawer__h {
  font-size: 14px;
  margin: 0 0 10px;
}
</style>
