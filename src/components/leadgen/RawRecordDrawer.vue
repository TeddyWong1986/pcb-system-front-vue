<template>
  <DetailDrawer :model-value="modelValue" :title="t('leadgen.rawDrawer.title', { id: rawId })" size="640px" @update:model-value="emit('update:modelValue', $event)">
    <el-alert type="warning" show-icon :closable="false" class="raw-note">
      <span class="small">{{ t('leadgen.rawDrawer.fixtureNote') }}</span>
    </el-alert>

    <ErrorState v-if="async.error.value" :error="async.error.value" :on-retry="() => async.retry()" />
    <LoadingState v-else-if="async.loading.value && !async.data.value" :lines="8" />
    <template v-else-if="raw">
      <dl class="kv">
        <dt>{{ t('leadgen.rawDrawer.rawId') }}</dt><dd class="mono">{{ raw.id }}</dd>
        <dt>{{ t('leadgen.rawDrawer.resultId') }}</dt><dd class="mono">{{ raw.resultId }}</dd>
        <dt>{{ t('leadgen.rawDrawer.taskSearch') }}</dt>
        <dd class="mono">
          <RouterLink :to="`/lead-generation/tasks?search=${raw.searchId}`">{{ raw.taskId }}</RouterLink>
          ·
          <RouterLink :to="`/lead-generation/search?search=${raw.searchId}`">{{ raw.searchId }}</RouterLink>
        </dd>
        <dt>{{ t('leadgen.rawDrawer.source') }}</dt><dd><StatusTag :value="null" :label="sourceLabel" tone="outline" /></dd>
        <dt>{{ t('leadgen.rawDrawer.provider') }}</dt><dd>{{ raw.provider ?? DASH }}</dd>
        <dt>{{ t('leadgen.rawDrawer.sourceUrl') }}</dt>
        <dd>
          <a :href="raw.sourceUrl" target="_blank" rel="noopener noreferrer" class="ellipsis-url">{{ raw.sourceUrl }}</a>
        </dd>
        <dt>{{ t('leadgen.rawDrawer.providerRecordId') }}</dt>
        <dd class="mono">{{ raw.providerRecordId ?? t('leadgen.rawDrawer.noProviderRecord') }}</dd>
        <dt>{{ t('leadgen.history.keyword') }}</dt><dd>{{ raw.keyword }}</dd>
        <dt>{{ t('leadgen.rawDrawer.collected') }}</dt><dd>{{ fmtDateTime(raw.collectedAt) }}</dd>
        <dt>{{ t('leadgen.rawDrawer.license') }}</dt><dd>{{ raw.licenseBasis ?? DASH }}</dd>
        <dt>{{ t('leadgen.rawDrawer.idempotency') }}</dt><dd class="mono">{{ raw.idempotencyKey }}</dd>
        <dt>{{ t('leadgen.rawDrawer.processing') }}</dt><dd><StatusTag :value="raw.processingStatus" :options="PROCESSING_STATUS_OPTIONS" /></dd>
      </dl>

      <div class="payload-head">
        <b class="small">{{ t('leadgen.rawDrawer.payload') }}</b>
        <el-button size="small" @click="copyPayload">
          <Copy :size="13" aria-hidden="true" /> {{ t('leadgen.rawDrawer.copy') }}
        </el-button>
      </div>
      <pre class="payload">{{ payloadText }}</pre>

      <p class="muted small raw-more">
        {{ t('leadgen.rawDrawer.moreInDataCenter') }}
        <RouterLink :to="`/data-center/raw?raw=${raw.id}`">{{ t('menu.page.rawData') }}</RouterLink>
      </p>
    </template>
  </DetailDrawer>
</template>

<script setup lang="ts">
/**
 * Raw record drawer (prototype `openRaw`): the original payload stays read-only and unchanged —
 * normalization never overwrites it. Source URL opens in a new tab; the payload is rendered as
 * TEXT inside <pre> (never v-html). Copy uses the clipboard API with a fallback message.
 */
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Copy } from 'lucide-vue-next'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { useAsync } from '@/composables/useAsync'
import { leadgenApi } from '@/api/modules/leadgen'
import { SOURCE_TYPE_OPTIONS } from '@/utils/constants'
import { DASH, fmtDateTime } from '@/utils/format'
import { PROCESSING_STATUS_OPTIONS } from '@/utils/constants'

const props = defineProps<{ modelValue: boolean; rawId: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const { t } = useI18n()

const async = useAsync(() => leadgenApi.getRawRecord(props.rawId), { immediate: false })
const raw = computed(() => async.data.value)

watch(
  () => [props.modelValue, props.rawId] as const,
  ([open]) => {
    if (open) void async.run()
  },
  { immediate: true }
)

const sourceLabel = computed(() => {
  const value = raw.value?.sourceType
  const opt = SOURCE_TYPE_OPTIONS.find((o) => o.value === value)
  return opt ? t(opt.labelKey) : (value ?? DASH)
})

const payloadText = computed(() => (raw.value ? JSON.stringify(raw.value.payload, null, 2) : ''))

async function copyPayload(): Promise<void> {
  try {
    await navigator.clipboard.writeText(payloadText.value)
    void ElMessage.success(t('leadgen.rawDrawer.copied'))
  } catch {
    void ElMessage.warning(t('leadgen.rawDrawer.clipboardBlocked'))
  }
}
</script>

<style scoped>
.raw-note {
  margin-bottom: 12px;
}
.kv {
  display: grid;
  grid-template-columns: 150px 1fr;
  gap: 6px 12px;
  margin: 0;
  font-size: 13px;
}
.kv dt {
  color: var(--pcb-text-secondary);
}
.kv dd {
  margin: 0;
  min-width: 0;
}
.payload-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 16px 0 6px;
}
.payload {
  margin: 0;
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius-sm, 6px);
  background: #f8fafc;
  padding: 10px;
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  overflow: auto;
  max-height: 40vh;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.raw-more {
  margin-top: 10px;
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
.ellipsis-url {
  overflow-wrap: anywhere;
}
@media (max-width: 480px) {
  .kv {
    grid-template-columns: 1fr;
    gap: 2px;
  }
  .kv dt {
    margin-top: 6px;
  }
}
</style>
