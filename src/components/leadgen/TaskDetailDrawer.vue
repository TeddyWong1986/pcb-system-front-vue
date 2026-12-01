<template>
  <DetailDrawer :model-value="modelValue" :title="t('leadgen.taskDrawer.title', { id: taskId })" size="640px" @update:model-value="emit('update:modelValue', $event)">
    <template v-if="async.error.value">
      <ErrorState :error="async.error.value" :on-retry="() => async.retry()" />
    </template>
    <LoadingState v-else-if="async.loading.value && !async.data.value" :lines="8" />
    <template v-else-if="task">
      <div class="row-tags">
        <StatusTag :value="task.status" :options="CRAWL_STATUS_OPTIONS" />
        <span class="muted small">{{ t('leadgen.task.attemptN', { n: task.attempt }) }}</span>
        <StatusTag v-if="task.cancelRequested && isRunning(task)" :value="null" :label="t('leadgen.task.cancelRequested')" tone="warning" />
      </div>

      <dl class="mini-stats">
        <div><dt class="muted small">{{ t('leadgen.searchStatus.found') }}</dt><dd>{{ fmtNumber(task.found) }}</dd></div>
        <div><dt class="muted small">{{ t('leadgen.taskDrawer.storedRaw') }}</dt><dd>{{ fmtNumber(task.stored) }}</dd></div>
        <div><dt class="muted small">{{ t('leadgen.searchStatus.duplicates') }}</dt><dd>{{ fmtNumber(task.duplicates) }}</dd></div>
        <div><dt class="muted small">{{ t('leadgen.searchStatus.failed') }}</dt><dd>{{ fmtNumber(task.failed) }}</dd></div>
      </dl>

      <div class="drawer-progress"><TaskProgress :task="task" /></div>

      <el-alert v-if="task.error" type="error" :title="task.error" show-icon :closable="false" class="task-error-alert" />

      <dl class="kv">
        <dt>{{ t('leadgen.taskDrawer.search') }}</dt>
        <dd><RouterLink class="mono" :to="`/lead-generation/search?search=${task.searchId}`">{{ task.searchId }}</RouterLink></dd>
        <dt>{{ t('leadgen.searchStatus.source') }}</dt>
        <dd><StatusTag :value="null" :label="task.sourceName" tone="outline" /></dd>
        <dt>{{ t('leadgen.history.keyword') }}</dt><dd>{{ task.keyword }}</dd>
        <dt>{{ t('leadgen.history.country') }}</dt><dd>{{ task.countryName }} ({{ task.countryCode }})</dd>
        <dt>{{ t('leadgen.taskDrawer.limit') }}</dt><dd>{{ task.limit }}</dd>
        <dt>{{ t('leadgen.taskDrawer.created') }}</dt><dd>{{ fmtDateTime(task.createdAt) }}</dd>
        <dt>{{ t('leadgen.taskDrawer.started') }}</dt><dd>{{ fmtDateTime(task.startedAt) }}</dd>
        <dt>{{ t('leadgen.taskDrawer.finished') }}</dt><dd>{{ fmtDateTime(task.finishedAt) }}</dd>
        <dt>{{ t('leadgen.tasks.duration') }}</dt><dd>{{ dur(task.startedAt, task.finishedAt) }}</dd>
        <template v-if="task.filtered">
          <dt>{{ t('leadgen.taskDrawer.filtered') }}</dt><dd>{{ task.filtered }} ({{ t('leadgen.criteria.emailRequired') }})</dd>
        </template>
      </dl>

      <p class="hint muted small">
        <Info :size="13" aria-hidden="true" /> {{ t('leadgen.taskDrawer.storedHint') }}
      </p>
    </template>

    <template #footer>
      <div class="drawer-foot" v-if="task">
        <el-button size="small" :loading="async.loading.value" @click="() => async.retry()">
          <RefreshCw :size="13" aria-hidden="true" /> {{ t('leadgen.common.refresh') }}
        </el-button>
        <el-button size="small" @click="emit('logs', task.id)">
          <List :size="13" aria-hidden="true" /> {{ t('leadgen.common.logs') }}
        </el-button>
        <el-tooltip :content="t('leadgen.task.pauseTbd')" placement="top">
          <el-button size="small" disabled>{{ t('leadgen.task.pause') }}</el-button>
        </el-tooltip>
        <el-button v-if="canRetry(task)" size="small" type="primary" @click="onRetry">
          {{ t('leadgen.taskActions.retry') }}
        </el-button>
        <el-button v-if="isRunning(task) && !task.cancelRequested" size="small" type="danger" plain @click="onCancel">
          {{ t('leadgen.taskActions.cancelTask') }}
        </el-button>
      </div>
    </template>
  </DetailDrawer>
</template>

<script setup lang="ts">
/**
 * Crawl-task detail drawer (prototype `openTaskDrawer`): counters, progress from real counters,
 * kv fields, error alert and the confirmed Retry / Cancel actions. Pause stays disabled —
 * the Pause / Resume API is not defined yet (TBD-03).
 */
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Info, List, RefreshCw } from 'lucide-vue-next'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import TaskProgress from './TaskProgress.vue'
import { useAsync } from '@/composables/useAsync'
import { cancelTask, dur, isRunning, retryTask } from './helpers'
import { leadgenApi } from '@/api/modules/leadgen'
import { fmtDateTime, fmtNumber } from '@/utils/format'
import { CRAWL_STATUS_OPTIONS } from '@/utils/constants'
import type { CrawlTaskView } from '@/types'

const props = defineProps<{ modelValue: boolean; taskId: string }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  changed: []
  logs: [taskId: string]
}>()
const { t } = useI18n()

const async = useAsync(() => leadgenApi.getCrawlTask(props.taskId), { immediate: false })
const task = computed(() => async.data.value)

watch(
  () => [props.modelValue, props.taskId] as const,
  ([open]) => {
    if (open) void async.run()
  },
  { immediate: true }
)

const canRetry = (task: CrawlTaskView): boolean => task.status === 'FAILED' || task.status === 'PARTIAL_SUCCESS'

function onRetry(): void {
  if (!task.value) return
  void retryTask(task.value, () => {
    void async.run()
    emit('changed')
  })
}
function onCancel(): void {
  if (!task.value) return
  void cancelTask(task.value, () => {
    void async.run()
    emit('changed')
  })
}
</script>

<style scoped>
.row-tags {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.mini-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin: 0 0 12px;
}
.mini-stats div {
  background: #f9fafb;
  border-radius: var(--pcb-radius-sm, 6px);
  padding: 8px 10px;
}
.mini-stats dt {
  margin: 0 0 2px;
}
.mini-stats dd {
  margin: 0;
  font-weight: 600;
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}
.drawer-progress {
  margin: 12px 0;
}
.kv {
  display: grid;
  grid-template-columns: 110px 1fr;
  gap: 6px 12px;
  margin: 12px 0 0;
  font-size: 13px;
}
.kv dt {
  color: var(--pcb-text-secondary);
}
.kv dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.hint {
  margin-top: 12px;
  display: flex;
  gap: 6px;
  align-items: flex-start;
}
.task-error-alert {
  margin: 8px 0;
}
.drawer-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12.5px;
}
.muted {
  color: var(--pcb-text-secondary);
}
.small {
  font-size: 12px;
}
@media (max-width: 480px) {
  .mini-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .kv {
    grid-template-columns: 1fr;
    gap: 2px;
  }
  .kv dt {
    margin-top: 6px;
  }
}
</style>
