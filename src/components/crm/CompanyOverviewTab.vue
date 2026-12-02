<template>
  <div class="crm-tab">
    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="retry" />
    <div v-else-if="data" class="ov">
      <div class="ov__col">
        <h4 class="sub-h">{{ t('crm.overview.about') }}</h4>
        <div>{{ company.description ?? t('crm.common.unknown') }}</div>
        <dl class="crm-kv small ov__kv">
          <dt>{{ t('crm.overview.products') }}</dt>
          <dd>{{ company.products ?? t('crm.common.unknown') }}</dd>
          <dt>{{ t('crm.overview.typeIndustry') }}</dt>
          <dd>{{ company.companyType }} · {{ company.industry ?? t('crm.common.unknown') }}</dd>
          <dt>{{ t('crm.overview.size') }}</dt>
          <dd>{{ company.employeeSize ?? t('crm.common.unknown') }}</dd>
        </dl>

        <h4 class="sub-h">{{ t('crm.overview.pcbMatch') }}</h4>
        <ul class="checks">
          <li>
            <Check v-if="company.pcbRelated === true" :size="15" class="ic ic--ok" aria-hidden="true" />
            <X v-else-if="company.pcbRelated === false" :size="15" class="ic ic--no" aria-hidden="true" />
            <Info v-else :size="15" class="ic ic--info" aria-hidden="true" />
            <span :class="{ muted: company.pcbRelated !== true }">
              {{ company.pcbRelated === true ? t('crm.overview.pcbYes') : company.pcbRelated === false ? t('crm.overview.pcbNo') : t('crm.overview.pcbUnknown') }}
            </span>
          </li>
          <li>
            <Check v-if="data.trades.summary.pcbHs" :size="15" class="ic ic--ok" aria-hidden="true" />
            <Info v-else :size="15" class="ic ic--info" aria-hidden="true" />
            <span :class="{ muted: !data.trades.summary.pcbHs }">
              {{
                data.trades.summary.pcbHs
                  ? t('crm.overview.shipments', { n: data.trades.summary.pcbHs, date: data.trades.summary.lastPcb })
                  : t('crm.overview.noShipments')
              }}
            </span>
          </li>
          <li v-if="!data.trades.summary.pcbHs && data.trades.summary.total">
            <Info :size="15" class="ic ic--info" aria-hidden="true" />
            <span class="muted">{{ t('crm.overview.otherTrades', { n: data.trades.summary.total }) }}</span>
          </li>
          <li>
            <Sparkles v-if="analysis" :size="15" class="ic ic--ai" aria-hidden="true" />
            <Info v-else :size="15" class="ic ic--info" aria-hidden="true" />
            <span :class="{ muted: !analysis }">
              {{ analysis ? t('crm.overview.aiRelevance', { text: analysis.result.pcbRelevance }) : t('crm.overview.noAi') }}
            </span>
          </li>
        </ul>

        <div class="ov__links">
          <el-button link size="small" @click="emit('openTab', 'trade-records')">
            {{ t('crm.overview.tradeLink') }} <ChevronRight :size="14" aria-hidden="true" />
          </el-button>
          <el-button link size="small" @click="emit('openTab', 'ai-analysis')">
            {{ t('crm.overview.aiLink') }} <ChevronRight :size="14" aria-hidden="true" />
          </el-button>
        </div>
      </div>

      <div class="ov__col">
        <h4 class="sub-h">{{ t('crm.overview.grade') }}</h4>
        <div class="ov__grade">
          <GradeTag :grade="company.leadGrade" />
          <template v-if="analysis">
            <span>
              {{ t('crm.overview.score', { value: analysis.score.total }) }}
              <span class="small muted">
                · {{ t('crm.overview.scoreMeta', { known: analysis.score.knownWeight, confidence: t(`crm.enum.confidence.${analysis.confidence}`) }) }}
              </span>
            </span>
          </template>
          <span v-else class="small muted">{{ t('crm.overview.noScore') }}</span>
        </div>

        <h4 class="sub-h">
          {{ t('crm.overview.keyContacts') }} <span class="small muted">{{ t('crm.overview.keyContactsHint') }}</span>
        </h4>
        <EmptyState v-if="!data.contacts.records.length" :title="t('crm.overview.noContacts')" :action-text="company.archived ? undefined : t('crm.common.addContact')" @action="emit('addContact')" />
        <template v-else>
          <ul class="feed">
            <li v-for="c in data.contacts.records" :key="c.id">
              <span class="feed__ic" aria-hidden="true"><User :size="14" /></span>
              <div class="feed__body">
                <div><b>{{ c.fullName }}</b> · {{ c.jobTitle ?? '—' }}</div>
                <div class="small muted">{{ c.email ?? t('crm.common.noEmail') }} · {{ t(`crm.enum.contactability.${c.contactability.state}`) }}</div>
              </div>
            </li>
          </ul>
          <el-button v-if="company.contacts > 3" link size="small" @click="emit('openTab', 'contacts')">
            {{ t('crm.overview.allContacts', { n: company.contacts }) }} <ChevronRight :size="14" aria-hidden="true" />
          </el-button>
        </template>

        <h4 class="sub-h">{{ t('crm.overview.recent') }}</h4>
        <EmptyState v-if="!recent.length" :title="t('crm.timeline.empty')" />
        <template v-else>
          <ul class="feed">
            <li v-for="e in recent" :key="`${e.type}-${e.at}`">
              <span class="feed__ic" aria-hidden="true"><component :is="TIMELINE_ICONS[e.category]" :size="14" /></span>
              <div class="feed__body">
                <div>{{ e.title }}</div>
                <div class="small muted">{{ fmtDateTime(e.at) }}</div>
              </div>
            </li>
          </ul>
          <el-button link size="small" @click="emit('openTab', 'activity-timeline')">
            {{ t('crm.overview.fullTimeline') }} <ChevronRight :size="14" aria-hidden="true" />
          </el-button>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Overview tab of the company detail (T10; prototype `PANE.overview`).
 * Answers "what do we know, and is it PCB business?" with evidence only: company profile, PCB
 * shipments, AI relevance, grade/score, key contacts and the newest activities.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronRight, Info, Sparkles, User, X } from 'lucide-vue-next'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import { TIMELINE_ICONS } from './shared'
import { useAsync } from '@/composables/useAsync'
import { companiesApi } from '@/api/modules/companies'
import { fmtDateTime } from '@/utils/format'
import type { CompanyDetail } from '@/types'

const props = defineProps<{ company: CompanyDetail }>()
const emit = defineEmits<{ openTab: [key: string]; addContact: [] }>()
const { t } = useI18n()

const { data, error, loading, retry } = useAsync(
  async () => {
    const [contacts, trades, analyses, timeline] = await Promise.all([
      companiesApi.listContacts(props.company.id, { page: 1, size: 3 }),
      companiesApi.listTradeRecords(props.company.id, { page: 1, size: 1 }),
      companiesApi.listAnalyses(props.company.id),
      companiesApi.listTimeline(props.company.id)
    ])
    return { contacts, trades, analyses, timeline }
  },
  { immediate: true, args: [] }
)

const analysis = computed(() => data.value?.analyses.records[0] ?? null)
const recent = computed(() => (data.value?.timeline.records ?? []).slice(0, 6))
</script>

<style scoped>
.ov {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 24px;
}
.ov__col {
  min-width: 0;
}
.ov__kv {
  margin-top: 10px;
}
.ov__links {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-top: 10px;
}
.ov__grade {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.checks {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.checks li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.ic {
  flex: none;
  margin-top: 2px;
}
.ic--ok {
  color: var(--pcb-success);
}
.ic--no {
  color: var(--pcb-text-secondary);
}
.ic--info {
  color: var(--pcb-text-secondary);
}
.ic--ai {
  color: var(--pcb-primary);
}
.feed {
  list-style: none;
  margin: 0 0 4px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.feed li {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}
.feed__ic {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #f3f4f6;
  color: var(--pcb-text-secondary);
}
.feed__body {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}
@media (max-width: 900px) {
  .ov {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
