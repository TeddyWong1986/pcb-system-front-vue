<template>
  <div v-if="mock.enabled" class="dev-banner" role="note">
    <TriangleAlert :size="14" aria-hidden="true" />
    <span class="dev-banner__text">{{ t('common.mock.banner') }}</span>
    <el-popover trigger="click" placement="bottom-end" :width="300" @show="onShow">
      <template #reference>
        <button type="button" class="dev-banner__btn" :title="t('common.mock.controlsHint')">
          <SlidersHorizontal :size="14" aria-hidden="true" />
          {{ t('common.mock.controls') }}
        </button>
      </template>

      <div class="mockctl" role="group" :aria-label="t('common.mock.controlsTitle')">
        <div class="mockctl__title">{{ t('common.mock.controlsTitle') }}</div>
        <div class="mockctl__row">
          <span aria-hidden="true">{{ t('common.mock.latency') }}</span>
          <el-select
            :model-value="mock.latency"
            size="small"
            style="width: 110px"
            :aria-label="t('common.mock.latency')"
            @change="onLatency"
          >
            <el-option v-for="ms in LATENCIES" :key="ms" :label="`${ms} ms`" :value="ms" />
          </el-select>
        </div>
        <el-checkbox :model-value="mock.failAll" :label="true" @change="onFailAll">{{ t('common.mock.failAll') }}</el-checkbox>
        <el-checkbox :model-value="mock.forceEmpty" :label="true" @change="onEmpty">{{ t('common.mock.emptyData') }}</el-checkbox>
        <el-button size="small" @click="onFailNext">{{ t('common.mock.failNext') }}</el-button>
        <span class="mockctl__hint">{{ t('common.mock.applyHint') }}</span>
        <hr class="mockctl__sep" />
        <span class="mockctl__hint">{{ persistText }}</span>
        <el-button size="small" type="danger" plain @click="onReset">{{ t('common.mock.reset') }}</el-button>
      </div>
    </el-popover>
  </div>
</template>

<script setup lang="ts">
/**
 * Development-mode banner (prototype app.js `.dev-banner` + `[data-mock]`). Shown only when
 * VITE_USE_MOCK=true. Controls latency, "fail all", "fail next", empty data and demo-data reset.
 */
import { computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { useConfirm } from '@/composables/useConfirm'
import { SlidersHorizontal, TriangleAlert } from 'lucide-vue-next'
import { useMockStore } from '@/stores/mock'
import { fmtDateTime } from '@/utils/format'

const LATENCIES = [150, 450, 1500] as const

const { t } = useI18n()
const mock = useMockStore()
const confirm = useConfirm()

const persistText = computed(() => {
  if (mock.persistAvailable === false) return t('common.mock.notSaved')
  const base = t('common.mock.saved')
  return mock.savedAt ? `${base} · ${t('common.mock.savedAt', { time: fmtDateTime(mock.savedAt) })}` : base
})

function onShow(): void {
  void mock.refreshPersistInfo()
}

function onLatency(value: unknown): void {
  mock.setLatency(Number(value))
}

function onFailAll(value: unknown): void {
  const on = value === true
  mock.setFailAll(on)
  void ElMessage({ type: 'warning', message: t(on ? 'common.mock.failAllOn' : 'common.mock.failAllOff') })
}

function onEmpty(value: unknown): void {
  const on = value === true
  mock.setForceEmpty(on)
  void ElMessage({ type: 'info', message: t(on ? 'common.mock.emptyOn' : 'common.mock.emptyOff') })
}

function onFailNext(): void {
  mock.failNextRequest()
  void ElMessage({ type: 'warning', message: t('common.mock.failNextOn') })
}

async function onReset(): Promise<void> {
  const ok = await confirm({
    title: t('common.mock.reset'),
    message: t('common.mock.resetMessage'),
    detail: t('common.mock.resetDetail'),
    confirmText: t('common.mock.resetConfirm'),
    danger: true
  })
  if (!ok) return
  await mock.resetDemoData()
  // Same as the prototype: reload so every page re-fetches from the fresh demo data.
  window.location.reload()
}

// Storage full / blocked: tell the user once (prototype mock-persist.js).
watch(
  () => mock.storageWarning,
  (warn) => {
    if (warn) void ElMessage({ type: 'warning', message: t('common.mock.storageWarning'), duration: 6000 })
  }
)

onMounted(() => {
  if (!mock.enabled) return
  void mock.refreshPersistInfo()
  void mock.watchStorageWarnings()
})
</script>

<style scoped>
.dev-banner {
  position: relative;
  background: var(--pcb-dev-bg);
  border-bottom: 1px solid var(--pcb-dev-border);
  color: var(--pcb-dev-text);
  font-size: 12.5px;
  padding: 5px 16px;
  display: flex;
  gap: 8px;
  align-items: center;
}
.dev-banner__text {
  flex: 1;
  min-width: 0;
}
.dev-banner__btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  font-size: 12px;
  padding: 0 8px;
  background: #fff;
  border: 1px solid var(--pcb-dev-border);
  border-radius: var(--radius-sm);
  color: var(--pcb-dev-text);
  cursor: pointer;
  white-space: nowrap;
  flex: none;
}
.mockctl {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
}
.mockctl__title {
  font-size: 11px;
  color: var(--pcb-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.mockctl__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.mockctl__hint {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.mockctl__sep {
  border: 0;
  border-top: 1px solid var(--pcb-border);
  margin: 2px 0;
  width: 100%;
}
.mockctl :deep(.el-button + .el-button) {
  margin-left: 0;
}

@media (max-width: 767px) {
  .dev-banner {
    padding: 5px 8px;
    align-items: flex-start;
  }
}
</style>
