<template>
  <div class="ds">
    <PageHeader :title="t('leadgen.sources.title')" :subtitle="t('leadgen.sources.subtitle')" />

    <div class="alert-warning" role="alert">
      <Lock :size="16" aria-hidden="true" />
      <div>
        <b>{{ t('leadgen.sources.complianceTitle') }}</b>
        {{ t('leadgen.sources.complianceBody') }}
      </div>
    </div>

    <LoadingState v-if="sourcesAsync.loading.value && !sourcesAsync.data.value" :lines="6" class="card card-pad" />
    <ErrorState v-else-if="sourcesAsync.error.value" :error="sourcesAsync.error.value" :on-retry="() => sourcesAsync.run()" class="card card-pad" />
    <div v-else-if="sourcesAsync.data.value" class="ds-grid">
      <SourceCard
        v-for="s in sourcesAsync.data.value"
        :key="s.id"
        :source="s"
        @configure="openConfig(s)"
        @refresh="() => sourcesAsync.run()"
      />
    </div>

    <!-- Capability labels (DATA-SOURCE.md §2): evidence required vs what a label does not mean. -->
    <section class="card">
      <div class="card-head">
        <h3 class="card-title">{{ t('leadgen.sources.labelsTitle') }}</h3>
        <span class="muted small">{{ t('leadgen.sources.labelsNote') }}</span>
      </div>
      <div class="card-body">
        <div class="table-wrap">
          <table class="labels" :aria-label="t('leadgen.sources.labelsTitle')">
            <thead>
              <tr>
                <th scope="col">{{ t('leadgen.sources.colLabel') }}</th>
                <th scope="col">{{ t('leadgen.sources.colEvidence') }}</th>
                <th scope="col">{{ t('leadgen.sources.colNotMean') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in LABELS" :key="row.capability">
                <td>
                  <StatusTag :value="row.capability" :options="SOURCE_CAPABILITY_OPTIONS" />
                </td>
                <td>{{ row.evidence }}</td>
                <td class="muted">{{ row.notMean }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <SourceConfigDrawer v-if="configSource" v-model="configOpen" :source="configSource" @saved="() => sourcesAsync.run()" />
  </div>
</template>

<script setup lang="ts">
/**
 * Data Sources (T08; prototype pages-leadgen.js `dataSources`): six independent connectors with
 * the DATA-SOURCE.md §2 capability labels + the Owner enable switch + last-run / last-test info.
 * Compliance note: no bypassing of login / CAPTCHA / anti-bot; LinkedIn only via authorized
 * access. A connection test never sets VERIFIED.
 */
import { computed, onActivated, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Lock } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import SourceCard from '@/components/leadgen/SourceCard.vue'
import SourceConfigDrawer from '@/components/leadgen/SourceConfigDrawer.vue'
import { useAsync } from '@/composables/useAsync'
import { leadgenApi } from '@/api/modules/leadgen'
import { SOURCE_CAPABILITY_OPTIONS } from '@/utils/constants'
import type { DataSourceView, SourceCapability } from '@/types'

const { t } = useI18n()
const sourcesAsync = useAsync(() => leadgenApi.listSources())

const configOpen = ref(false)
const configSource = ref<DataSourceView | null>(null)
function openConfig(source: DataSourceView): void {
  configSource.value = source
  configOpen.value = true
}

// Load on first mount and refresh when the cached page becomes visible again (keep-alive).
onActivated(() => {
  void sourcesAsync.run()
})

// Status labels table (prototype LABELS — texts from DATA-SOURCE.md §2). Computed so the
// texts follow the UI language.
const LABELS = computed<{ capability: SourceCapability; evidence: string; notMean: string }[]>(() => [
  { capability: 'IMPLEMENTED', evidence: t('leadgen.sources.lblImplementedEv'), notMean: t('leadgen.sources.lblImplementedNot') },
  { capability: 'CONFIGURED', evidence: t('leadgen.sources.lblConfiguredEv'), notMean: t('leadgen.sources.lblConfiguredNot') },
  { capability: 'CONNECTED', evidence: t('leadgen.sources.lblConnectedEv'), notMean: t('leadgen.sources.lblConnectedNot') },
  { capability: 'VERIFIED', evidence: t('leadgen.sources.lblVerifiedEv'), notMean: t('leadgen.sources.lblVerifiedNot') },
  { capability: 'NOT_CONFIGURED', evidence: t('leadgen.sources.lblNotConfiguredEv'), notMean: t('leadgen.sources.lblNotConfiguredNot') },
  { capability: 'BLOCKED', evidence: t('leadgen.sources.lblBlockedEv'), notMean: t('leadgen.sources.lblBlockedNot') }
])
</script>

<style scoped>
.ds {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-x: hidden;
}
.alert-warning {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 12px 16px;
  background: #fef3c7;
  border: 1px solid #fcd34d;
  border-radius: var(--pcb-radius);
  color: #92400e;
  font-size: 13.5px;
}
.ds-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  overflow: hidden;
}
.card-pad {
  padding: 24px;
}
.card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 16px 20px 0;
}
.card-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 600;
}
.card-body {
  padding: 12px 20px 20px;
}
.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius-sm, 6px);
}
.labels {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  background: #fff;
}
.labels th {
  background: #f9fafb;
  text-align: left;
  font-weight: 500;
  color: var(--pcb-text-secondary);
  font-size: 12.5px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--pcb-border);
  white-space: nowrap;
}
.labels td {
  padding: 10px 12px;
  border-bottom: 1px solid #f3f4f6;
  vertical-align: top;
}
.labels tbody tr:last-child td {
  border-bottom: 0;
}
.muted {
  color: var(--pcb-text-secondary);
}
.small {
  font-size: 12px;
}
@media (max-width: 1100px) {
  .ds-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 760px) {
  .ds-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
