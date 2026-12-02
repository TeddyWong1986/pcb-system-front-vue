<template>
  <div class="crm-tab">
    <div class="crm-tab__bar">
      <span class="small muted">{{ t('crm.ai.note') }}</span>
      <span class="crm-tab__sp" />
      <el-button size="small" @click="openWorkspace"><Sparkles :size="14" aria-hidden="true" /> {{ t('crm.ai.open') }}</el-button>
    </div>

    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="retry" />
    <EmptyState v-else-if="!latest" :title="t('crm.ai.emptyTitle')" :description="t('crm.ai.emptyDesc')" />
    <div v-else class="ai">
      <div class="ai__col">
        <dl class="crm-kv">
          <dt>{{ t('crm.ai.businessOverview') }}</dt>
          <dd>{{ latest.result.businessOverview }}</dd>
          <dt>{{ t('crm.ai.pcbRelevance') }}</dt>
          <dd>{{ latest.result.pcbRelevance }}</dd>
          <dt>{{ t('crm.ai.pcbaRelevance') }}</dt>
          <dd>{{ latest.result.pcbaRelevance }}</dd>
          <dt>{{ t('crm.ai.potentialProducts') }}</dt>
          <dd>{{ latest.result.potentialProducts.join(', ') || '—' }}</dd>
          <dt>{{ t('crm.ai.outreachAngle') }}</dt>
          <dd>{{ latest.result.outreachAngle }}</dd>
        </dl>

        <h4 class="sub-h">{{ t('crm.ai.purchasingEvidence') }}</h4>
        <ul v-if="latest.result.purchasingEvidence.length" class="evidence">
          <li v-for="ev in latest.result.purchasingEvidence" :key="ev.id">
            <FileText :size="14" aria-hidden="true" />
            <div class="evidence__body">
              <div class="small">{{ ev.text }}</div>
              <button type="button" class="link small mono" @click="openEvidence(ev.id)">{{ ev.id }}</button>
            </div>
          </li>
        </ul>
        <div v-else class="small muted">{{ t('crm.ai.noEvidence') }}</div>

        <h4 class="sub-h">{{ t('crm.ai.missing') }}</h4>
        <div v-if="latest.result.missingInformation.length" class="tags">
          <StatusTag
            v-for="m in latest.result.missingInformation"
            :key="m"
            value="MISSING"
            :label="m"
            tone="warning"
          />
        </div>
        <div v-else class="small muted">{{ t('crm.ai.none') }}</div>
      </div>

      <div class="ai__col">
        <div class="score">
          <b class="score__value">{{ latest.score.total }}</b>
          <span class="muted">/ 100</span>
          <StatusTag
            :value="latest.confidence"
            :label="t(`crm.enum.confidence.${latest.confidence}`)"
            :tone="latest.confidence === 'High' ? 'success' : latest.confidence === 'Medium' ? 'info' : 'warning'"
          />
          <GradeTag :grade="company.leadGrade" />
        </div>
        <div class="small muted score__note">{{ t('crm.ai.weightNote', { known: latest.score.knownWeight }) }}</div>

        <div class="crm-scroll">
          <table class="crm-table">
            <thead>
              <tr>
                <th scope="col">{{ t('crm.ai.colFactor') }}</th>
                <th scope="col">{{ t('crm.ai.colWeight') }}</th>
                <th scope="col">{{ t('crm.ai.colScore') }}</th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="f in latest.score.breakdown" :key="f.key">
                <td>{{ f.label }}</td>
                <td class="nw">{{ f.weight }}</td>
                <td class="nw">
                  <StatusTag v-if="f.score === null" value="UNKNOWN" :label="t('crm.ai.unknownTag')" tone="warning" />
                  <b v-else>{{ f.score }}</b>
                </td>
                <td class="bar-cell">
                  <div class="bar"><i :style="{ width: barWidth(f.score, f.weight) }" /></div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="small muted score__meta">
          {{ t('crm.ai.meta', { id: latest.id, date: fmtDateTime(latest.createdAt), model: latest.model, prompt: latest.promptVersion }) }}
        </div>
        <div v-if="earlierCount" class="small muted">{{ t('crm.ai.earlier', { n: earlierCount }) }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * AI Analysis tab of the company detail (T10; prototype `PANE['ai-analysis']`).
 * Shows the latest analysis with its score breakdown; unknown factors score nothing and are never
 * shown as full marks. The data is a demo fixture — the tab says so.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { FileText, Sparkles } from 'lucide-vue-next'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import { useAsync } from '@/composables/useAsync'
import { companiesApi } from '@/api/modules/companies'
import { fmtDateTime } from '@/utils/format'
import type { CompanyDetail } from '@/types'

const props = defineProps<{ company: CompanyDetail }>()
const { t } = useI18n()
const router = useRouter()

const { data, error, loading, retry } = useAsync(() => companiesApi.listAnalyses(props.company.id), {
  immediate: true,
  args: []
})

const records = computed(() => data.value?.records ?? [])
const latest = computed(() => records.value[0] ?? null)
const earlierCount = computed(() => Math.max(0, records.value.length - 1))

function barWidth(score: number | null, weight: number): string {
  if (score === null || weight <= 0) return '0%'
  return `${Math.max(0, Math.min(100, (score / weight) * 100))}%`
}

function openWorkspace(): void {
  void router.push(`/ai/company-analysis?company=${props.company.id}`)
}
function openEvidence(id: string): void {
  void router.push(`/crm/trade-records?keyword=${encodeURIComponent(id)}`)
}
</script>

<style scoped>
.ai {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 20px;
}
.ai__col {
  min-width: 0;
}
.evidence {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.evidence li {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  color: var(--pcb-text-secondary);
}
.evidence__body {
  min-width: 0;
  flex: 1;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.score {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
}
.score__value {
  font-size: 28px;
  line-height: 1;
}
.score__note {
  margin: 6px 0 10px;
}
.score__meta {
  margin-top: 8px;
  overflow-wrap: anywhere;
}
.bar-cell {
  width: 30%;
  min-width: 80px;
}
.bar {
  height: 6px;
  border-radius: 3px;
  background: #e5e7eb;
  overflow: hidden;
}
.bar i {
  display: block;
  height: 100%;
  background: var(--pcb-primary);
}
@media (max-width: 900px) {
  .ai {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
