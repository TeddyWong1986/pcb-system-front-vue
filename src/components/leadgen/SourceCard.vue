<template>
  <section class="card src-card">
    <div class="src-head">
      <span class="src-ico" aria-hidden="true"><component :is="iconOf(source.id)" :size="18" /></span>
      <div class="src-title">
        <h3 class="card-title">{{ source.name }}</h3>
        <p class="muted small ellipsis" :title="source.type">{{ source.type }}</p>
      </div>
      <el-switch
        :model-value="source.enabled"
        :aria-label="t('leadgen.sources.toggleAria', { name: source.name })"
        :title="source.enabled ? t('leadgen.sources.enabledTitle') : t('leadgen.sources.disabledTitle')"
        @change="onToggle"
      />
    </div>

    <div class="src-cap">
      <StatusTag :value="source.enabled ? source.capability : 'DISABLED'" :options="SOURCE_CAPABILITY_OPTIONS" />
      <span v-if="source.usable" class="usable-ok">{{ t('leadgen.sources.usable') }}</span>
      <span v-else class="muted small">{{ t('leadgen.sources.notSelectable') }}</span>
    </div>

    <el-alert
      v-if="source.enabled && source.reason"
      :type="source.capability === 'BLOCKED' ? 'error' : 'warning'"
      :title="source.reason"
      show-icon
      :closable="false"
      class="src-reason"
    />

    <dl class="kv">
      <dt>{{ t('leadgen.sources.provider') }}</dt><dd>{{ source.provider ?? DASH }}</dd>
      <dt>{{ t('leadgen.sources.license') }}</dt><dd>{{ source.license ?? DASH }}</dd>
      <dt>{{ t('leadgen.sources.credential') }}</dt>
      <dd>
        <template v-if="source.credentialRef">
          <span class="mono">{{ source.credentialHint || '••••' }}</span>
          <span class="muted small"> · {{ t('leadgen.sources.encrypted') }}</span>
        </template>
        <span v-else class="muted">{{ t('leadgen.sources.credentialUnset') }}</span>
      </dd>
      <dt>{{ t('leadgen.sources.rateLimit') }}</dt>
      <dd>{{ source.rateLimit ? t('leadgen.sources.rateLimitValue', { n: source.rateLimit }) : DASH }}</dd>
      <dt>{{ t('leadgen.sources.lastRun') }}</dt>
      <dd>
        <template v-if="source.lastRunAt">
          {{ fmtDateTime(source.lastRunAt) }}
          <StatusTag v-if="source.lastRunStatus" :value="source.lastRunStatus" :options="CRAWL_STATUS_OPTIONS" />
        </template>
        <span v-else class="muted">{{ t('leadgen.sources.never') }}</span>
      </dd>
      <dt>{{ t('leadgen.sources.lastTest') }}</dt>
      <dd>
        <template v-if="source.lastTestAt">
          {{ fmtDateTime(source.lastTestAt) }}
          <StatusTag :value="source.lastTestResult" />
          <div v-if="source.lastTestMessage" class="muted small">{{ source.lastTestMessage }}</div>
        </template>
        <span v-else class="muted">{{ t('leadgen.sources.never') }}</span>
      </dd>
    </dl>

    <p class="muted small src-note">{{ source.note }}</p>

    <div class="src-actions">
      <el-button size="small" @click="emit('configure')">
        <Settings :size="13" aria-hidden="true" /> {{ t('leadgen.sources.configure') }}
      </el-button>
      <el-tooltip :disabled="source.capability !== 'NOT_CONFIGURED'" :content="t('leadgen.sources.testNeedsConfig')" placement="top">
        <span>
          <el-button size="small" :disabled="source.capability === 'NOT_CONFIGURED'" :loading="testing" @click="onTest">
            <Zap :size="13" aria-hidden="true" /> {{ t('leadgen.sources.test') }}
          </el-button>
        </span>
      </el-tooltip>
      <span class="spacer" />
      <el-button link size="small" @click="goTasks">
        {{ t('leadgen.sources.tasksLink', { n: source.taskCount }) }}
      </el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * One data-source card (prototype pages-leadgen.js `card`): capability status + Owner enable
 * switch, credential shown as the last 4 characters only (SECURITY §3), Configure / Test
 * Connection actions. Disabling is confirmed; the configuration is kept and running tasks are
 * not cancelled automatically (policy TBD).
 */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Building2, CalendarDays, FileText, Link, Search, Settings, Users, Zap } from 'lucide-vue-next'
import type { Component } from 'vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { leadgenApi } from '@/api/modules/leadgen'
import { confirmDialog } from '@/composables/useConfirm'
import { errMsg } from './helpers'
import { DASH, fmtDateTime } from '@/utils/format'
import { CRAWL_STATUS_OPTIONS, SOURCE_CAPABILITY_OPTIONS } from '@/utils/constants'
import type { DataSourceView } from '@/types'

const props = defineProps<{ source: DataSourceView }>()
const emit = defineEmits<{ configure: []; refresh: [] }>()
const { t } = useI18n()
const router = useRouter()
const testing = ref(false)

const ICONS: Record<string, Component> = {
  GOOGLE: Search,
  CUSTOMS: FileText,
  LINKEDIN: Users,
  WEBSITE: Link,
  B2B: Building2,
  EXHIBITION: CalendarDays
}
const iconOf = (id: string): Component => ICONS[id] ?? Search

async function onToggle(): Promise<void> {
  const s = props.source
  if (s.enabled) {
    const okToGo = await confirmDialog({
      title: t('leadgen.sources.disableTitle', { name: s.name }),
      message: t('leadgen.sources.disableMessage', { name: s.name }),
      detail: t('leadgen.sources.disableDetail'),
      danger: true,
      confirmText: t('leadgen.sources.disable')
    })
    if (!okToGo) return
  }
  try {
    await leadgenApi.setSourceEnabled(s.id, { enabled: !s.enabled })
    void ElMessage.success(t('leadgen.sources.toggled', { name: s.name, state: s.enabled ? t('leadgen.sources.stateDisabled') : t('leadgen.sources.stateEnabled') }))
    emit('refresh')
  } catch (e) {
    void ElMessage.error(errMsg(e))
  }
}

async function onTest(): Promise<void> {
  testing.value = true
  try {
    const s = await leadgenApi.testSource(props.source.id)
    void ElMessage({
      type: s.lastTestResult === 'CONNECTED' ? 'success' : 'error',
      message: `${s.name}: ${s.lastTestResult} — ${s.lastTestMessage}`
    })
    emit('refresh')
  } catch (e) {
    void ElMessage.error(errMsg(e))
  } finally {
    testing.value = false
  }
}

function goTasks(): void {
  void router.push(`/lead-generation/tasks?source=${props.source.id}`)
}
</script>

<style scoped>
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.src-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.src-ico {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: var(--pcb-primary-50);
  color: var(--pcb-primary);
  flex: none;
}
.src-title {
  flex: 1;
  min-width: 0;
}
.card-title {
  margin: 0 0 2px;
  font-size: 14.5px;
  font-weight: 600;
}
.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.src-cap {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 0 0;
}
.usable-ok {
  font-size: 12.5px;
  color: #15803d;
}
.src-reason {
  margin-top: 8px;
}
.kv {
  display: grid;
  grid-template-columns: 104px 1fr;
  gap: 5px 12px;
  margin: 10px 0 0;
  font-size: 12.5px;
}
.kv dt {
  color: var(--pcb-text-secondary);
}
.kv dd {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
}
.src-note {
  margin: 8px 0 0;
}
.src-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 12px;
}
.spacer {
  flex: 1;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
.small {
  font-size: 12px;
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
