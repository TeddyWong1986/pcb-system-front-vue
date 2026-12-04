<template>
  <DetailDrawer :model-value="open" :title="t('sales.opportunities.drawerTitle', { id: id })" size="680px" @update:model-value="emit('update:open', $event)" @closed="reset">
    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="load" />
    <EmptyState v-else-if="!detail" :title="t('sales.opportunities.notFound')" />
    <template v-else>
      <div class="od__head">
        <b class="od__name">{{ detail.name }}</b>
        <StatusTag :value="detail.stage" :options="OPPORTUNITY_STAGE_OPTIONS" />
        <span v-if="detail.companyArchived" class="pcb-tag pcb-tag--neutral">{{ t('sales.opportunities.companyArchived') }}</span>
      </div>
      <el-alert v-if="detail.lostReason" type="info" :closable="false" class="od__alert" :title="t('sales.opportunities.lostAlert', { reason: detail.lostReason })" />

      <dl class="od__kv">
        <dt>{{ t('sales.opportunities.drawerCompany') }}</dt>
        <dd>
          <RouterLink :to="`/crm/companies/${detail.companyId}`" class="od__link">{{ detail.companyName }}</RouterLink>
          <GradeTag v-if="detail.grade" :grade="detail.grade" />          <StatusTag v-if="detail.leadStatus" :value="detail.leadStatus" :options="LEAD_STATUS_OPTIONS" />
        </dd>
        <dt>{{ t('sales.opportunities.drawerContact') }}</dt>
        <dd>{{ detail.contactName ?? DASH }}</dd>
        <dt>{{ t('sales.opportunities.estimatedValue') }}</dt>
        <dd>{{ fmtMoneyValue(detail.value, detail.currency) }}</dd>
        <dt>{{ t('sales.opportunities.expectedClose') }}</dt>
        <dd>{{ detail.expectedCloseDate ?? DASH }}</dd>
        <dt>{{ t('sales.opportunities.lastActivity') }}</dt>
        <dd>{{ detail.lastActivityAt ? fmtDate(detail.lastActivityAt) : DASH }}</dd>
        <dt>{{ t('sales.opportunities.drawerCreated') }}</dt>
        <dd>{{ fmtDate(detail.createdAt) }} · v{{ detail.version }}</dd>
      </dl>

      <h4 class="od__sub">{{ t('sales.opportunities.rfqs', { n: detail.rfqList.length }) }}</h4>
      <ul v-if="detail.rfqList.length" class="od__list">
        <li v-for="r in detail.rfqList" :key="r.id">
          <StatusTag :value="r.status" :options="RFQ_STATUS_OPTIONS" />
          <button type="button" class="od__mono" @click="emit('open-rfq', r.id)">{{ r.id }}</button>
          <span class="small">{{ r.product }} · {{ fmtNumber(r.quantity) }} pcs · {{ r.specText || DASH }}</span>
        </li>
      </ul>
      <p v-else class="muted small">{{ t('sales.opportunities.none') }}</p>

      <h4 class="od__sub">{{ t('sales.opportunities.quotations', { n: detail.quoteList.length }) }}</h4>
      <ul v-if="detail.quoteList.length" class="od__list">
        <li v-for="q in detail.quoteList" :key="q.id">
          <StatusTag :value="q.status" :options="QUOTATION_STATUS_OPTIONS" />
          <button type="button" class="od__mono" @click="emit('open-quotation', q.id)">{{ q.id }}</button>
          <span class="small">{{ fmtMoneyValue(q.totalAmount, q.currency) }} · {{ q.validUntil }}</span>
        </li>
      </ul>
      <p v-else class="muted small">{{ t('sales.opportunities.none') }}</p>

      <h4 class="od__sub">{{ t('sales.opportunities.history') }}</h4>
      <AppTimeline :items="historyItems" />
    </template>

    <template v-if="detail && !detail.companyArchived" #footer>
      <div class="od__foot">
        <el-button size="small" @click="editOpen = true">
          <Pencil :size="14" aria-hidden="true" /> {{ t('sales.opportunities.edit') }}
        </el-button>
        <el-select
          :model-value="detail.stage"
          size="small"
          class="od__move"
          :aria-label="t('sales.opportunities.move')"
          @change="(s: unknown) => askMove(String(s))"
        >
          <el-option v-for="s in OPPORTUNITY_STAGES" :key="s" :value="s" :label="stageLabel(s)" />
        </el-select>
        <el-button size="small" @click="emit('new-rfq', detail)">
          <Plus :size="14" aria-hidden="true" /> {{ t('sales.opportunities.newRfq') }}
        </el-button>
        <el-button size="small" @click="email()">
          <Mail :size="14" aria-hidden="true" /> {{ t('sales.opportunities.email') }}
        </el-button>
      </div>
    </template>
  </DetailDrawer>

  <OpportunityFormDialog v-if="detail" v-model:open="editOpen" :editing="detail" @saved="load" />
  <OpportunityMoveDialog v-if="detail" v-model:open="moveOpen" :opportunity="detail" :to="moveTo" @moved="load" />
</template>

<script setup lang="ts">
/**
 * Opportunity detail drawer (prototype pages-sales.js `SH().openOpportunity`): kv fields, RFQs,
 * quotations, history; footer edit / move-to-stage / new RFQ / email.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Mail, Pencil, Plus } from 'lucide-vue-next'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import GradeTag from '@/components/common/GradeTag.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import OpportunityFormDialog from './OpportunityFormDialog.vue'
import OpportunityMoveDialog from './OpportunityMoveDialog.vue'
import { OPPORTUNITY_STAGE_OPTIONS, OPPORTUNITY_STAGES, LEAD_STATUS_OPTIONS, RFQ_STATUS_OPTIONS, QUOTATION_STATUS_OPTIONS } from '@/utils/constants'
import { salesApi } from '@/api/modules/sales'
import { toApiError, type ApiError } from '@/api/errors'
import { fmtDate, fmtNumber, DASH } from '@/utils/format'
import { fmtMoneyValue } from '@/utils/sales'
import { useEmailComposer } from '@/composables/useEmailComposer'
import type { Opportunity, OpportunityDetail, OpportunityStage, SalesEvent } from '@/types'

const props = defineProps<{ open: boolean; id: string | null }>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  changed: []
  'open-rfq': [id: string]
  'open-quotation': [id: string]
  'new-rfq': [opportunity: OpportunityDetail]
}>()

const { t, locale } = useI18n()
const composer = useEmailComposer()
const loading = ref(false)
const error = ref<ApiError | null>(null)
const detail = ref<OpportunityDetail | null>(null)
const editOpen = ref(false)
const moveOpen = ref(false)
const moveTo = ref<OpportunityStage>('NEW_LEAD')

const historyItems = computed(() =>
  (detail.value?.history ?? [])
    .slice()
    .reverse()
    .map((h: SalesEvent) => ({ text: h.event + (h.detail ? ` —${h.detail}` : ''), at: h.at, meta: h.by }))
)

const stageLabel = (s: OpportunityStage): string => t(`common.enums.opportunityStage.${s}`)

function askMove(stage: string): void {
  if (!detail.value || stage === detail.value.stage) return
  moveTo.value = stage as OpportunityStage
  moveOpen.value = true
}

function email(): void {
  if (!detail.value) return
  composer.open({ companyId: detail.value.companyId, contactId: detail.value.contactId, lockCompany: true })
}

async function load(): Promise<void> {
  if (!props.id) return
  loading.value = true
  error.value = null
  try {
    detail.value = await salesApi.getOpportunity(props.id)
    emit('changed')
  } catch (e: unknown) {
    error.value = toApiError(e)
  } finally {
    loading.value = false
  }
}

function reset(): void {
  detail.value = null
  error.value = null
  editOpen.value = false
  moveOpen.value = false
}

watch(
  () => [props.open, props.id] as const,
  ([open]) => {
    if (open) void load()
  }
)

const localeRef = computed(() => locale.value)
void localeRef
</script>

<style scoped>
.od__head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.od__name {
  font-size: 15px;
}
.od__alert {
  margin-bottom: 10px;
}
.od__kv {
  display: grid;
  grid-template-columns: 130px minmax(0, 1fr);
  gap: 6px 12px;
  margin: 0;
  font-size: 13px;
}
.od__kv dt {
  color: var(--pcb-text-secondary);
}
.od__kv dd {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.od__link {
  color: var(--pcb-primary);
  text-decoration: none;
}
.od__sub {
  margin: 16px 0 8px;
  font-size: 13.5px;
}
.od__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.od__list li {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.od__mono {
  border: 0;
  background: none;
  padding: 0;
  color: var(--pcb-primary);
  cursor: pointer;
  font-family: ui-monospace, monospace;
  font-size: 12.5px;
}
.od__foot {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.od__move {
  width: auto;
}
.small {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.muted {
  color: var(--pcb-text-secondary);
}
</style>
