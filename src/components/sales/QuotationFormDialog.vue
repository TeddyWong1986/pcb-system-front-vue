<template>
  <el-dialog
    :model-value="open"
    :title="editing ? t('sales.quotation.editTitle', { id: editing.id }) : t('sales.quotation.newTitle')"
    width="min(720px, calc(100vw - 24px))"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => emit('update:open', v)"
    @closed="reset"
  >
    <el-alert v-if="presetRfq" type="info" :closable="false" class="qf__alert" :title="t('sales.quotation.forRfq', { id: presetRfq.id, company: presetRfq.companyName, product: presetRfq.product })" />

    <el-form label-position="top" @submit.prevent="submit">
      <div class="fld__grid fld__grid--2">
        <label class="fld">
          <span class="fld__label">{{ t('sales.quotation.customer') }} <b aria-hidden="true">*</b></span>
          <CompanySelector v-model="form.companyId" :disabled="lockCompany" />
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.quotation.product') }} <b aria-hidden="true">*</b></span>
          <el-input v-model="form.product" :placeholder="presetRfq?.product" :aria-label="t('sales.quotation.product')" />
        </label>
      </div>

      <div class="fld__grid fld__grid--4">
        <label class="fld">
          <span class="fld__label">{{ t('sales.quotation.quantity') }} <b aria-hidden="true">*</b></span>
          <el-input v-model="form.quantity" type="number" min="1" :aria-label="t('sales.quotation.quantity')" />
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.quotation.unitPrice') }} <b aria-hidden="true">*</b></span>
          <el-input v-model="form.unitPrice" type="number" min="0" step="0.0001" :aria-label="t('sales.quotation.unitPrice')" />
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.quotation.currency') }} <b aria-hidden="true">*</b></span>
          <el-select v-model="form.currency" :aria-label="t('sales.quotation.currency')">
            <el-option v-for="c in CURRENCIES" :key="c" :value="c" :label="c" />
          </el-select>
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.quotation.validUntil') }} <b aria-hidden="true">*</b></span>
          <el-date-picker v-model="form.validUntil" type="date" value-format="YYYY-MM-DD" :disabled-date="beforeToday" :aria-label="t('sales.quotation.validUntil')" />
        </label>
      </div>

      <p class="qf__total" role="status">
        {{ t('sales.quotation.totalAmount') }}: <b>{{ totalDisplay }}</b>
        <span class="qf__total-note">{{ t('sales.quotation.totalNote') }}</span>
      </p>

      <label class="fld">
        <span class="fld__label">{{ t('sales.rfq.note') }}</span>
        <el-input v-model="form.note" maxlength="500" :aria-label="t('sales.rfq.note')" />
      </label>
    </el-form>

    <template #footer>
      <el-button @click="emit('update:open', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" :loading="saving" @click="submit">
        {{ editing ? t('sales.quotation.saveDraft') : t('sales.quotation.createDraft') }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Quotation create / edit dialog (prototype pages-sales.js `quoteForm`). Record keeping only:
 * quantity × unit price, no PCB cost formula (P2). Creates as DRAFT; only drafts are editable.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import CompanySelector from '@/components/common/CompanySelector.vue'
import { CURRENCIES } from '@/utils/constants'
import { salesApi } from '@/api/modules/sales'
import { toApiError } from '@/api/errors'
import { fmtMoneyValue } from '@/utils/sales'
import type { Quotation, Rfq } from '@/types'

const props = defineProps<{
  open: boolean
  /** Edit an existing draft quotation. */
  editing?: Quotation | null
  /** Create from an RFQ (locks customer + product). */
  presetRfq?: Rfq | RfqDetailShaped | null
}>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [quotation: Quotation] }>()

type RfqDetailShaped = Rfq

const { t } = useI18n()
const saving = ref(false)
const lockCompany = ref(false)
const form = reactive({
  companyId: null as number | string | null,
  product: '',
  quantity: '',
  unitPrice: '',
  currency: 'USD' as (typeof CURRENCIES)[number],
  validUntil: '',
  note: ''
})

const total = computed(() => {
  const q = Number(form.quantity)
  const p = Number(form.unitPrice)
  if (!Number.isFinite(q) || !Number.isFinite(p) || form.quantity === '' || form.unitPrice === '') return null
  return Math.round(q * p * 100) / 100
})
const totalDisplay = computed(() => (total.value === null ? '—' : fmtMoneyValue(total.value, form.currency)))

function defaultValidUntil(): string {
  const d = new Date(Date.now() + 30 * 86400000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function beforeToday(d: Date): boolean {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return d.getTime() < today.getTime()
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const e = props.editing
    lockCompany.value = !!props.presetRfq
    form.companyId = e ? e.companyId : (props.presetRfq?.companyId ?? null)
    form.product = e ? e.product : (props.presetRfq?.product ?? '')
    form.quantity = e ? String(e.quantity) : props.presetRfq ? String(props.presetRfq.quantity) : ''
    form.unitPrice = e ? String(e.unitPrice) : ''
    form.currency = e ? e.currency : 'USD'
    form.validUntil = e ? e.validUntil : defaultValidUntil()
    form.note = e?.note ?? ''
  }
)

function reset(): void {
  lockCompany.value = false
  form.companyId = null
  form.product = ''
  form.quantity = ''
  form.unitPrice = ''
  form.currency = 'USD'
  form.validUntil = ''
  form.note = ''
}

async function submit(): Promise<void> {
  if (!form.companyId) return void ElMessage.warning(t('sales.quotation.selectCustomer'))
  if (!form.product.trim()) return void ElMessage.warning(t('sales.quotation.product'))
  if (!form.quantity || Number(form.quantity) < 1) return void ElMessage.warning(t('sales.quotation.quantity'))
  if (form.unitPrice === '' || Number(form.unitPrice) < 0) return void ElMessage.warning(t('sales.quotation.unitPrice'))
  if (!form.validUntil) return void ElMessage.warning(t('sales.quotation.validUntil'))
  saving.value = true
  try {
    const payload = {
      companyId: form.companyId,
      rfqId: props.presetRfq?.id ?? props.editing?.rfqId ?? null,
      opportunityId: props.presetRfq?.opportunityId ?? null,
      product: form.product.trim(),
      quantity: Number(form.quantity),
      unitPrice: Number(form.unitPrice),
      currency: form.currency,
      validUntil: form.validUntil,
      note: form.note || null
    }
    const res = props.editing ? await salesApi.updateQuotation(props.editing.id, payload) : await salesApi.createQuotation(payload)
    ElMessage.success(props.editing ? t('sales.quotation.draftSaved') : t('sales.quotation.draftCreated', { id: res.id }))
    emit('update:open', false)
    emit('saved', res)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.qf__alert {
  margin-bottom: 12px;
}
.fld {
  display: block;
  margin-bottom: 12px;
}
.fld__label {
  display: block;
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
  margin-bottom: 4px;
}
.fld__grid {
  display: grid;
  gap: 12px;
}
.fld__grid--2 {
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
}
.fld__grid--4 {
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
}
.qf__total {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  margin: 4px 0 12px;
  padding: 10px 12px;
  background: var(--pcb-primary-50);
  border-radius: 8px;
  font-size: 13.5px;
}
.qf__total-note {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
</style>
