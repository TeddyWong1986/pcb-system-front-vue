<template>
  <el-dialog
    :model-value="open"
    :title="editing ? t('sales.rfq.editTitle', { id: editing.id }) : t('sales.rfq.newTitle')"
    width="min(860px, calc(100vw - 24px))"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => emit('update:open', v)"
    @closed="reset"
  >
    <el-alert
      v-if="prefill"
      type="info"
      :closable="false"
      class="rf__alert"
      :title="t('sales.rfq.prefillAlert', { id: prefill.sourceEmailId, subject: prefill.subject, extracted: prefill.extractedBy }) + (prefill.deliveryText ? ' ' + t('sales.rfq.deliveryMentioned', { text: prefill.deliveryText }) : '')"
    />
    <el-form label-position="top" @submit.prevent="submit">
      <label class="fld">
        <span class="fld__label">{{ t('sales.opportunities.company') }} <b aria-hidden="true">*</b></span>
        <CompanySelector v-model="form.companyId" :disabled="lockCompany" />
      </label>
      <div class="fld__grid fld__grid--3">
        <label class="fld">
          <span class="fld__label">{{ t('sales.rfq.product') }} <b aria-hidden="true">*</b></span>
          <el-select v-model="form.product" :aria-label="t('sales.rfq.product')">
            <el-option v-for="p in PRODUCTS" :key="p" :value="p" :label="p" />
          </el-select>
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.rfq.quantity') }} <b aria-hidden="true">*</b></span>
          <el-input v-model="form.quantity" type="number" min="1" :aria-label="t('sales.rfq.quantity')" />
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.rfq.deliveryDate') }}</span>
          <el-date-picker v-model="form.deliveryDate" type="date" value-format="YYYY-MM-DD" :aria-label="t('sales.rfq.deliveryDate')" />
        </label>
      </div>

      <h4 class="rf__sub">{{ t('sales.rfq.specTitle') }}</h4>
      <div class="fld__grid fld__grid--4">
        <label class="fld">
          <span class="fld__label">{{ t('sales.rfq.layers') }}</span>
          <el-input v-model="form.spec.layers" type="number" min="1" max="64" :aria-label="t('sales.rfq.layers')" />
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.rfq.material') }}</span>
          <el-input v-model="form.spec.material" :aria-label="t('sales.rfq.material')" />
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.rfq.thickness') }}</span>
          <el-input v-model="form.spec.thickness" :aria-label="t('sales.rfq.thickness')" />
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.rfq.copper') }}</span>
          <el-input v-model="form.spec.copper" :aria-label="t('sales.rfq.copper')" />
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.rfq.finish') }}</span>
          <el-input v-model="form.spec.finish" :aria-label="t('sales.rfq.finish')" />
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.rfq.size') }}</span>
          <el-input v-model="form.spec.size" :aria-label="t('sales.rfq.size')" />
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.rfq.minTrace') }}</span>
          <el-input v-model="form.spec.minTrace" :aria-label="t('sales.rfq.minTrace')" />
        </label>
      </div>

      <div class="fld__grid fld__grid--2">
        <div v-if="!editing" class="fld">
          <span class="fld__label">{{ t('sales.opportunities.contact') }}</span>
          <ContactSelector v-model="form.contactId" :company-id="form.companyId" :label="t('sales.opportunities.contact')" />
        </div>
        <label class="fld">
          <span class="fld__label">{{ t('sales.rfq.note') }}</span>
          <el-input v-model="form.note" maxlength="500" :aria-label="t('sales.rfq.note')" />
        </label>
      </div>

      <el-checkbox v-if="!editing" v-model="createOpportunity" :disabled="!!form.opportunityId">
        {{ form.opportunityId ? t('sales.rfq.linkOpp', { id: form.opportunityId }) : t('sales.rfq.createOpp') }}
      </el-checkbox>
      <p class="fld__hint">
        <Info :size="13" aria-hidden="true" /> {{ t('sales.rfq.gerberHint') }}
      </p>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:open', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" :loading="saving" @click="submit">{{ editing ? t('common.ui.save') : t('sales.rfq.createRfq') }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * RFQ create / edit dialog (prototype pages-sales.js `rfqForm`). `fromEmail` loads the rule-based
 * prefill (GET /rfqs/prefill); an email can only produce one RFQ (existing → open it instead).
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { Info } from 'lucide-vue-next'
import CompanySelector from '@/components/common/CompanySelector.vue'
import ContactSelector from '@/components/common/ContactSelector.vue'
import { salesApi } from '@/api/modules/sales'
import { toApiError } from '@/api/errors'
import type { Rfq, RfqDetail, RfqPrefill } from '@/types'

const PRODUCTS = ['PCB', 'PCBA', 'PCB + PCBA'] as const

const props = defineProps<{
  open: boolean
  /** Edit an existing RFQ. */
  editing?: Rfq | RfqDetail | null
  /** Create from an inbox email (rule-based prefill). */
  fromEmail?: number | string | null
  presetCompanyId?: number | string | null
  presetContactId?: string | null
  presetOpportunityId?: string | null
}>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [rfq: Rfq] }>()

const { t } = useI18n()
const saving = ref(false)
const prefill = ref<RfqPrefill | null>(null)
const lockCompany = ref(false)
const createOpportunity = ref(true)
const form = reactive({
  companyId: null as number | string | null,
  product: 'PCB' as (typeof PRODUCTS)[number],
  quantity: '',
  deliveryDate: '',
  contactId: null as string | null,
  opportunityId: null as string | null,
  note: '',
  spec: reactive({ layers: '', material: '', thickness: '', copper: '', finish: '', size: '', minTrace: '' })
})

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    const e = props.editing
    prefill.value = null
    lockCompany.value = false
    createOpportunity.value = true
    form.companyId = e ? e.companyId : (props.presetCompanyId ?? null)
    form.product = (e ? e.product : 'PCB') as (typeof PRODUCTS)[number]
    form.quantity = e ? String(e.quantity) : ''
    form.deliveryDate = e?.deliveryDate ?? ''
    form.contactId = e?.contactId ?? (props.presetContactId ?? null)
    form.opportunityId = e?.opportunityId ?? (props.presetOpportunityId ?? null)
    form.note = e?.note ?? ''
    const s = e?.spec
    form.spec.layers = s?.layers != null ? String(s.layers) : ''
    form.spec.material = s?.material ?? ''
    form.spec.thickness = s?.thickness ?? ''
    form.spec.copper = s?.copper ?? ''
    form.spec.finish = s?.finish ?? ''
    form.spec.size = s?.size ?? ''
    form.spec.minTrace = s?.minTrace ?? ''
    if (!e && props.fromEmail) await loadPrefill(props.fromEmail)
  }
)

async function loadPrefill(emailId: number | string): Promise<void> {
  try {
    const pf = await salesApi.prefillRfq(emailId)
    if (pf.existing) {
      ElMessage.warning(t('sales.rfq.existingRfq', { email: emailId, rfq: pf.existing }))
      emit('update:open', false)
      emit('saved', { id: pf.existing } as Rfq) // signal the caller to open the existing RFQ
      return
    }
    prefill.value = pf
    lockCompany.value = true
    form.companyId = pf.companyId
    form.contactId = pf.contactId
    form.opportunityId = pf.opportunityId
    form.product = pf.product
    if (pf.quantity != null) form.quantity = String(pf.quantity)
    form.spec.layers = pf.spec.layers != null ? String(pf.spec.layers) : ''
    form.spec.material = pf.spec.material ?? ''
    form.spec.thickness = pf.spec.thickness ?? ''
    form.spec.copper = ''
    form.spec.finish = pf.spec.finish ?? ''
    form.spec.size = pf.spec.size ?? ''
    form.spec.minTrace = ''
    form.note = pf.note
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
    emit('update:open', false)
  }
}

function reset(): void {
  prefill.value = null
  lockCompany.value = false
  createOpportunity.value = true
  form.companyId = null
  form.product = 'PCB'
  form.quantity = ''
  form.deliveryDate = ''
  form.contactId = null
  form.opportunityId = null
  form.note = ''
  Object.assign(form.spec, { layers: '', material: '', thickness: '', copper: '', finish: '', size: '', minTrace: '' })
}

async function submit(): Promise<void> {
  if (!props.editing && !form.companyId) return void ElMessage.warning(t('sales.opportunities.selectCompany'))
  if (!form.quantity || Number(form.quantity) < 1) return void ElMessage.warning(t('sales.rfq.quantity'))
  saving.value = true
  try {
    const spec = {
      layers: form.spec.layers === '' ? null : Number(form.spec.layers),
      material: form.spec.material || null,
      thickness: form.spec.thickness || null,
      copper: form.spec.copper || null,
      finish: form.spec.finish || null,
      size: form.spec.size || null,
      minTrace: form.spec.minTrace || null
    }
    const payload = {
      product: form.product,
      quantity: Number(form.quantity),
      deliveryDate: form.deliveryDate || null,
      note: form.note || null,
      spec
    }
    const res = props.editing
      ? await salesApi.updateRfq(props.editing.id, payload)
      : await salesApi.createRfq({
          ...payload,
          companyId: form.companyId,
          contactId: form.contactId,
          opportunityId: form.opportunityId,
          createOpportunity: createOpportunity.value,
          sourceEmailId: prefill.value ? prefill.value.sourceEmailId : null
        })
    ElMessage.success(
      props.editing
        ? t('sales.rfq.saved')
        : t('sales.rfq.created', {
            id: res.id,
            opp: res.opportunityId ? t('sales.rfq.createdOpp', { id: res.opportunityId }) : '',
            email: res.sourceEmailId ? t('sales.rfq.emailHandled', { id: res.sourceEmailId }) : ''
          })
    )
    emit('update:open', false)
    emit('saved', res)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    saving.value = false
  }
}

const specFilled = computed(() => form.spec.layers !== '' || form.spec.material !== '')
void specFilled
</script>

<style scoped>
.rf__alert {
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
.fld__grid--3 {
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
}
.fld__grid--4 {
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
}
.fld__grid--2 {
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
}
.rf__sub {
  margin: 8px 0 8px;
  font-size: 13.5px;
}
.fld__hint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
</style>
