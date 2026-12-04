<template>
  <DetailDrawer :model-value="open" :title="t('sales.rfq.drawerTitle', { id: id })" size="660px" @update:model-value="emit('update:open', $event)" @closed="reset">
    <LoadingState v-if="loading" :rows="6" />
    <ErrorState v-else-if="error" :error="error" @retry="load" />
    <EmptyState v-else-if="!detail" :title="t('sales.rfq.notFound')" />
    <template v-else>
      <div class="rd__head">
        <StatusTag :value="detail.status" :options="RFQ_STATUS_OPTIONS" />
        <b>{{ detail.product }} · {{ fmtNumber(detail.quantity) }} pcs</b>
      </div>

      <dl class="rd__kv">
        <dt>{{ t('sales.opportunities.company') }}</dt>
        <dd><RouterLink :to="`/crm/companies/${detail.companyId}`" class="rd__link">{{ detail.companyName }}</RouterLink></dd>
        <dt>{{ t('sales.opportunities.contact') }}</dt>
        <dd>{{ detail.contactName ?? DASH }}</dd>
        <dt>{{ t('sales.rfq.received') }}</dt>
        <dd>
          {{ fmtDate(detail.receivedAt) }}
          <template v-if="detail.sourceEmailId"> · <RouterLink :to="`/email/inbox?id=${detail.sourceEmailId}`" class="rd__link">{{ t('sales.rfq.fromEmail', { id: detail.sourceEmailId }) }}</RouterLink></template>
        </dd>
        <dt>{{ t('sales.rfq.deliveryDate') }}</dt>
        <dd>{{ detail.deliveryDate ?? DASH }}</dd>
        <dt>{{ t('sales.rfq.opportunity') }}</dt>
        <dd>
          <RouterLink v-if="detail.opportunityId" :to="`/sales/opportunities?open=${detail.opportunityId}`" class="rd__link">{{ detail.opportunityName || detail.opportunityId }}</RouterLink>
          <template v-else>{{ DASH }}</template>
        </dd>
        <dt>{{ t('sales.rfq.note') }}</dt>
        <dd>{{ detail.note ?? DASH }}</dd>
      </dl>

      <h4 class="rd__sub">{{ t('sales.rfq.specTitle') }}</h4>
      <dl class="rd__kv">
        <dt>{{ t('sales.rfq.layers') }}</dt><dd>{{ detail.spec.layers ?? t('sales.rfq.notSpecified') }}</dd>
        <dt>{{ t('sales.rfq.material') }}</dt><dd>{{ detail.spec.material ?? t('sales.rfq.notSpecified') }}</dd>
        <dt>{{ t('sales.rfq.thickness') }}</dt><dd>{{ detail.spec.thickness ?? t('sales.rfq.notSpecified') }}</dd>
        <dt>{{ t('sales.rfq.copper') }}</dt><dd>{{ detail.spec.copper ?? t('sales.rfq.notSpecified') }}</dd>
        <dt>{{ t('sales.rfq.finish') }}</dt><dd>{{ detail.spec.finish ?? t('sales.rfq.notSpecified') }}</dd>
        <dt>{{ t('sales.rfq.size') }}</dt><dd>{{ detail.spec.size ?? t('sales.rfq.notSpecified') }}</dd>
        <dt>{{ t('sales.rfq.minTrace') }}</dt><dd>{{ detail.spec.minTrace ?? t('sales.rfq.notSpecified') }}</dd>
      </dl>

      <h4 class="rd__sub">{{ t('sales.rfq.quotations') }}</h4>
      <ul v-if="detail.quoteList.length" class="rd__list">
        <li v-for="q in detail.quoteList" :key="q.id">
          <StatusTag :value="q.status" :options="QUOTATION_STATUS_OPTIONS" />
          <button type="button" class="rd__mono" @click="emit('open-quotation', q.id)">{{ q.id }}</button>
          <span class="rd__small">{{ fmtMoneyValue(q.totalAmount, q.currency) }}</span>
        </li>
      </ul>
      <p v-else class="rd__small muted">{{ t('sales.rfq.noneYet') }}</p>

      <h4 class="rd__sub">{{ t('sales.opportunities.history') }}</h4>
      <AppTimeline :items="historyItems" />
    </template>

    <template v-if="detail && !closed" #footer>
      <div class="rd__foot">
        <el-button size="small" type="primary" @click="qtOpen = true">
          <Plus :size="14" aria-hidden="true" /> {{ t('sales.rfq.createQuotation') }}
        </el-button>
        <el-button size="small" @click="editOpen = true">
          <Pencil :size="14" aria-hidden="true" /> {{ t('sales.opportunities.edit') }}
        </el-button>
        <el-button v-if="detail.status === 'NEW'" size="small" :loading="reviewing" @click="startReview">{{ t('sales.rfq.startReview') }}</el-button>
        <el-button size="small" @click="close('LOST')">{{ t('sales.rfq.closeLost') }}</el-button>
        <el-button size="small" type="danger" plain @click="close('CANCELLED')">{{ t('sales.rfq.cancel') }}</el-button>
      </div>
    </template>
  </DetailDrawer>

  <RfqFormDialog v-if="detail" v-model:open="editOpen" :editing="detail" @saved="load" />
  <QuotationFormDialog v-if="detail" v-model:open="qtOpen" :editing="null" :preset-rfq="detail" @saved="onQuoteSaved" />

  <el-dialog v-model="closeOpen" :title="closeTo === 'LOST' ? t('sales.rfq.closeLost') : t('sales.rfq.cancel')" width="min(480px, calc(100vw - 32px))" append-to-body>
    <el-input v-model="closeNote" type="textarea" :rows="3" :placeholder="t('sales.rfq.reasonLabel')" class="rd__field" />
    <template #footer>
      <el-button @click="closeOpen = false">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" @click="submitClose">{{ t('common.ui.confirm') }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * RFQ detail drawer (prototype pages-sales.js `SH().openRfq`): kv + PCB spec + quotations +
 * history; footer create quotation / edit / start review / close as lost / cancel.
 */
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Pencil, Plus } from 'lucide-vue-next'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import RfqFormDialog from './RfqFormDialog.vue'
import QuotationFormDialog from './QuotationFormDialog.vue'
import { RFQ_STATUS_OPTIONS, QUOTATION_STATUS_OPTIONS } from '@/utils/constants'
import { salesApi } from '@/api/modules/sales'
import { toApiError, type ApiError } from '@/api/errors'
import { fmtDate, fmtNumber, DASH } from '@/utils/format'
import { fmtMoneyValue } from '@/utils/sales'
import type { RfqDetail, RfqStatus, SalesEvent } from '@/types'

const props = defineProps<{ open: boolean; id: string | null }>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  changed: []
  'open-quotation': [id: string]
}>()

const { t } = useI18n()
const loading = ref(false)
const error = ref<ApiError | null>(null)
const detail = ref<RfqDetail | null>(null)
const editOpen = ref(false)
const qtOpen = ref(false)
const reviewing = ref(false)
const closeOpen = ref(false)
const closeTo = ref<'LOST' | 'CANCELLED' | null>(null)
const closeNote = ref('')

const closed = computed(() => detail.value != null && ['WON', 'LOST', 'CANCELLED'].includes(detail.value.status))

const historyItems = computed(() =>
  (detail.value?.history ?? [])
    .slice()
    .reverse()
    .map((h: SalesEvent) => ({ text: h.event + (h.detail ? ` — ${h.detail}` : ''), at: h.at, meta: h.by }))
)

async function load(): Promise<void> {
  if (!props.id) return
  loading.value = true
  error.value = null
  try {
    detail.value = await salesApi.getRfq(props.id)
    emit('changed')
  } catch (e: unknown) {
    error.value = toApiError(e)
  } finally {
    loading.value = false
  }
}

async function startReview(): Promise<void> {
  if (!detail.value) return
  reviewing.value = true
  try {
    await salesApi.updateRfq(detail.value.id, { status: 'REVIEWING' })
    await load()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    reviewing.value = false
  }
}

async function close(status: Extract<RfqStatus, 'LOST' | 'CANCELLED'>): Promise<void> {
  if (!detail.value) return
  const message = status === 'LOST' ? t('sales.rfq.closeLost') : t('sales.rfq.cancel')
  closeTo.value = status
  closeNote.value = ''
  closeOpen.value = true
  void message
}

async function submitClose(): Promise<void> {
  if (!detail.value || !closeTo.value) return
  if (closeNote.value.trim().length < 3) {
    return void ElMessage.warning(t('sales.rfq.reasonRequired'))
  }
  try {
    await salesApi.updateRfq(detail.value.id, { status: closeTo.value, reason: closeNote.value.trim() })
    closeOpen.value = false
    await load()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

function onQuoteSaved(q: { id: string }): void {
  qtOpen.value = false
  emit('open-quotation', q.id)
}

function reset(): void {
  detail.value = null
  error.value = null
  editOpen.value = false
  qtOpen.value = false
  closeOpen.value = false
}

watch(
  () => [props.open, props.id] as const,
  ([open]) => {
    if (open) void load()
  }
)
</script>

<style scoped>
.rd__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
.rd__kv {
  display: grid;
  grid-template-columns: 130px minmax(0, 1fr);
  gap: 6px 12px;
  margin: 0;
  font-size: 13px;
}
.rd__kv dt {
  color: var(--pcb-text-secondary);
}
.rd__kv dd {
  margin: 0;
}
.rd__link {
  color: var(--pcb-primary);
  text-decoration: none;
}
.rd__sub {
  margin: 16px 0 8px;
  font-size: 13.5px;
}
.rd__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.rd__list li {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.rd__mono {
  border: 0;
  background: none;
  padding: 0;
  color: var(--pcb-primary);
  cursor: pointer;
  font-family: ui-monospace, monospace;
  font-size: 12.5px;
}
.rd__foot {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.rd__field {
  margin-bottom: 4px;
}
.rd__small {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.muted {
  color: var(--pcb-text-secondary);
}
</style>
