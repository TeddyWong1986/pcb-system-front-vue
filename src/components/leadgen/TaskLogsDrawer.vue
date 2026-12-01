<template>
  <DetailDrawer :model-value="modelValue" :title="t('leadgen.logsDrawer.title', { id: taskId })" size="640px" @update:model-value="emit('update:modelValue', $event)">
    <div class="logs-tools">
      <label class="muted small" for="logs-attempt">{{ t('leadgen.logsDrawer.attempt') }}</label>
      <el-select id="logs-attempt" :model-value="attempt" style="width: 120px" :aria-label="t('leadgen.logsDrawer.attempt')" @update:model-value="onAttempt">
        <el-option :label="t('leadgen.logsDrawer.allAttempts')" value="" />
        <el-option v-for="a in async.data.value?.attempts ?? []" :key="a" :label="String(a)" :value="String(a)" />
      </el-select>
      <el-button size="small" :loading="async.loading.value" @click="() => async.retry()">
        <RefreshCw :size="13" aria-hidden="true" /> {{ t('leadgen.common.refresh') }}
      </el-button>
    </div>

    <el-alert type="info" show-icon :closable="false" class="logs-note">
      <span class="small"><Lock :size="13" aria-hidden="true" /> {{ t('leadgen.logsDrawer.masked') }}</span>
    </el-alert>

    <ErrorState v-if="async.error.value" :error="async.error.value" :on-retry="() => async.retry()" />
    <LoadingState v-else-if="async.loading.value && !async.data.value" :lines="8" />
    <div v-else class="logbox" role="log" :aria-label="t('leadgen.logsDrawer.title', { id: taskId })">
      <template v-if="(async.data.value?.lines ?? []).length">
        <div v-for="(line, i) in async.data.value!.lines" :key="i" class="log-line" :class="`log-line--${line.level.toLowerCase()}`">
          <span class="muted">{{ fmtDateTime(line.at) }}</span>
          <span class="lv">{{ line.level }}</span>
          <span class="muted">#{{ line.attempt }}</span>
          <span class="log-msg">{{ line.msg }}</span>
        </div>
      </template>
      <p v-else class="muted">{{ t('leadgen.logsDrawer.empty') }}</p>
    </div>
  </DetailDrawer>
</template>

<script setup lang="ts">
/**
 * Crawl-task logs drawer (prototype `openLogs`): per-attempt filter, refresh, masked log lines —
 * credentials and tokens never appear in plain text (SECURITY §3).
 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Lock, RefreshCw } from 'lucide-vue-next'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import { useAsync } from '@/composables/useAsync'
import { leadgenApi } from '@/api/modules/leadgen'
import { fmtDateTime } from '@/utils/format'

const props = defineProps<{ modelValue: boolean; taskId: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const { t } = useI18n()
const attempt = ref('')

const async = useAsync(() => leadgenApi.getCrawlTaskLogs(props.taskId, attempt.value ? { attempt: attempt.value } : {}), {
  immediate: false
})

watch(
  () => [props.modelValue, props.taskId] as const,
  ([open]) => {
    if (open) {
      attempt.value = ''
      void async.run()
    }
  },
  { immediate: true }
)

function onAttempt(value: unknown): void {
  attempt.value = typeof value === 'string' ? value : ''
  void async.run()
}
</script>

<style scoped>
.logs-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
.logs-note {
  margin-bottom: 10px;
}
.logbox {
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius-sm, 6px);
  background: #0f172a;
  color: #e2e8f0;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  padding: 10px;
  max-height: 60vh;
  overflow: auto;
}
.log-line {
  display: flex;
  gap: 8px;
  padding: 2px 0;
  flex-wrap: wrap;
}
.log-msg {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.lv {
  font-weight: 600;
}
.log-line--warn .lv {
  color: #fbbf24;
}
.log-line--error .lv {
  color: #f87171;
}
.log-line--info .lv {
  color: #7dd3fc;
}
.muted {
  color: #94a3b8;
}
.small {
  font-size: 12px;
  display: inline-flex;
  gap: 6px;
  align-items: center;
}
</style>
