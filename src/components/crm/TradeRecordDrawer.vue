<template>
  <DetailDrawer v-model="open" :title="t('crm.tradeRecords.drawerTitle', { id: recordId ?? '' })" size="560px">
    <LoadingState v-if="loading" :rows="8" />
    <ErrorState v-else-if="error" :error="error" @retry="load" />
    <div v-else-if="record" class="rec">
      <div class="rec__tags">
        <StatusTag :value="record.pcbRelevance" :options="RELEVANCE_OPTIONS" />
        <StatusTag
          v-if="record.companyId"
          value="LINKED"
          :label="t(record.linkedBy === 'MANUAL' ? 'crm.tradeRecords.linkedManual' : 'crm.tradeRecords.linkedDomain')"
          tone="success"
        />
        <StatusTag v-else value="UNLINKED" :label="t('crm.tradeRecords.linkUnlinked')" tone="warning" />
      </div>

      <el-alert type="warning" :closable="false" show-icon :title="t('crm.tradeRecords.demoNote')" />

      <dl class="kv">
        <dt>{{ t('crm.tradeRecords.colImporter') }}</dt>
        <dd>{{ record.importer }}</dd>
        <dt>{{ t('crm.tradeRecords.colExporter') }}</dt>
        <dd>{{ record.exporter ?? '—' }}</dd>
        <dt>{{ t('crm.tradeRecords.labelHs') }}</dt>
        <dd class="mono">{{ record.hsCode }} <span class="small muted">{{ record.hsVersion }}</span></dd>
        <dt>{{ t('crm.trade.colProduct') }}</dt>
        <dd>{{ record.description ?? '—' }}</dd>
        <dt>{{ t('crm.tradeRecords.colShipment') }}</dt>
        <dd>{{ record.shipmentDate }}</dd>
        <dt>{{ t('crm.tradeRecords.labelRoute') }}</dt>
        <dd>{{ record.originCountry ?? '—' }} → {{ record.destinationCountry ?? '—' }}</dd>
        <dt>{{ t('crm.trade.colQuantity') }}</dt>
        <dd>
          <template v-if="record.quantity !== null">
            {{ record.quantity.toLocaleString('en-US') }} {{ record.quantityUnit ?? t('crm.tradeRecords.unitMissing') }}
          </template>
          <span v-else class="muted">{{ t('crm.tradeRecords.unknown') }}</span>
        </dd>
        <dt>{{ t('crm.tradeRecords.labelWeight') }}</dt>
        <dd>
          <template v-if="record.weight !== null">
            {{ record.weight.toLocaleString('en-US') }} {{ record.weightUnit ?? '' }}
          </template>
          <span v-else class="muted">{{ t('crm.tradeRecords.unknown') }}</span>
        </dd>
        <dt>{{ t('crm.tradeRecords.labelValue') }}</dt>
        <dd :class="{ muted: record.value === null }">
          {{ moneyText(record.value, record.currency, t('crm.tradeRecords.unknown')) }}
        </dd>
        <dt>{{ t('crm.tradeRecords.labelSource') }}</dt>
        <dd>{{ record.provider }}</dd>
        <dt>{{ t('crm.tradeRecords.labelOriginal') }}</dt>
        <dd class="mono">{{ record.sourceRecordId ?? '—' }}</dd>
        <dt>{{ t('crm.tradeRecords.labelCompany') }}</dt>
        <dd>
          <RouterLink v-if="record.companyId" class="link" :to="`/crm/companies/${record.companyId}`">
            {{ record.companyName }}
          </RouterLink>
          <span v-else class="muted">{{ t('crm.tradeRecords.notLinked') }}</span>
          <StatusTag v-if="record.companyArchived" value="ARCHIVED" :label="t('crm.contacts.archivedTag')" tone="neutral" />
        </dd>
        <template v-if="record.importId">
          <dt>{{ t('crm.tradeRecords.labelBatch') }}</dt>
          <dd><RouterLink class="mono link" :to="`/data-center/imports?batch=${record.importId}`">{{ record.importId }}</RouterLink></dd>
        </template>
      </dl>

      <h4 class="rec__sub">{{ t('crm.tradeRecords.history') }}</h4>
      <ul v-if="record.history.length" class="rec__history">
        <li v-for="h in [...record.history].reverse()" :key="`${h.at}-${h.event}`">
          <span>{{ h.event }}</span>
          <span v-if="h.reason" class="small muted"> — {{ h.reason }}</span>
          <div class="small muted">{{ fmtDateTime(h.at) }}</div>
        </li>
      </ul>
      <p v-else class="small muted">{{ t('crm.tradeRecords.noHistory') }}</p>
    </div>

    <template v-if="record" #footer>
      <el-button type="primary" @click="emit('link', record)">
        {{ record.companyId ? t('crm.tradeRecords.changeBtn') : t('crm.tradeRecords.linkBtn') }}
      </el-button>
      <el-button v-if="record.companyId" type="danger" plain @click="emit('unlink', record)">
        {{ t('crm.tradeRecords.unlinkBtn') }}
      </el-button>
    </template>
  </DetailDrawer>
</template>

<script setup lang="ts">
/**
 * Trade record drawer (T11; prototype pages-crm.js `openTrade`).
 * Shows the record, its link state and the link / unlink history. Link and unlink are dialogs
 * because both need evidence — the drawer only asks for them.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { RELEVANCE_OPTIONS, moneyText } from './shared'
import { tradeApi } from '@/api/modules/trade'
import { toApiError, type ApiError } from '@/api/errors'
import { fmtDateTime } from '@/utils/format'
import type { TradeRecordDetail } from '@/types'

const props = defineProps<{
  modelValue: boolean
  recordId: string | null
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  link: [record: TradeRecordDetail]
  unlink: [record: TradeRecordDetail]
}>()

const { t } = useI18n()
const record = ref<TradeRecordDetail | null>(null)
const loading = ref(false)
const error = ref<ApiError | null>(null)
let seq = 0

const open = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit('update:modelValue', v)
})

async function load(): Promise<void> {
  if (!props.recordId) return
  const id = ++seq
  loading.value = true
  error.value = null
  try {
    const data = await tradeApi.get(props.recordId)
    if (id !== seq) return
    record.value = data
  } catch (e: unknown) {
    if (id !== seq) return
    record.value = null
    error.value = toApiError(e)
  } finally {
    if (id === seq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.recordId] as const,
  ([isOpen]) => {
    if (isOpen) void load()
    else record.value = null
  },
  { immediate: true }
)

defineExpose({ load })
</script>

<style scoped>
.rec {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.rec__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.kv {
  display: grid;
  grid-template-columns: minmax(120px, 34%) minmax(0, 1fr);
  gap: 6px 12px;
  margin: 0;
  font-size: 13px;
}
.kv dt {
  color: var(--pcb-text-secondary);
}
.kv dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.rec__sub {
  margin: 4px 0 0;
  font-size: 13px;
}
.rec__history {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
.mono {
  font-family: var(--pcb-font-mono, monospace);
}
.link {
  color: var(--pcb-primary);
  text-decoration: none;
}
.link:hover {
  text-decoration: underline;
}
</style>
