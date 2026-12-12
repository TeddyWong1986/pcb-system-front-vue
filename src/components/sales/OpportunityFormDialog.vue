<template>
  <el-dialog
    :model-value="open"
    :title="editing ? t('sales.opportunities.editTitle', { id: editing.id }) : t('sales.opportunities.newTitle')"
    width="min(720px, calc(100vw - 24px))"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => emit('update:open', v)"
    @closed="reset"
  >
    <el-form ref="formRef" :model="form" label-position="top" @submit.prevent="submit">
      <label class="fld">
        <span class="fld__label">{{ t('sales.opportunities.company') }} <b aria-hidden="true">*</b></span>
        <CompanySelector v-model="form.companyId" :disabled="!!editing" />
      </label>
      <label class="fld">
        <span class="fld__label">{{ t('sales.opportunities.name') }} <b aria-hidden="true">*</b></span>
        <el-input v-model="form.name" maxlength="150" :aria-label="t('sales.opportunities.name')" />
      </label>
      <div class="fld__grid fld__grid--3">
        <label class="fld">
          <span class="fld__label">{{ t('sales.opportunities.value') }}</span>
          <el-input v-model="form.value" type="number" min="0" step="0.01" :placeholder="t('sales.opportunities.valueUnknown')" :aria-label="t('sales.opportunities.value')" />
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.opportunities.currency') }} <b aria-hidden="true">*</b></span>
          <el-select v-model="form.currency" :aria-label="t('sales.opportunities.currency')">
            <el-option v-for="c in CURRENCIES" :key="c" :value="c" :label="c" />
          </el-select>
        </label>
        <label class="fld">
          <span class="fld__label">{{ t('sales.opportunities.expectedCloseDate') }}</span>
          <el-date-picker v-model="form.expectedCloseDate" type="date" value-format="YYYY-MM-DD" :aria-label="t('sales.opportunities.expectedCloseDate')" />
        </label>
      </div>
      <div class="fld__grid fld__grid--2">
        <div class="fld">
          <span class="fld__label">{{ t('sales.opportunities.contact') }}</span>
          <ContactSelector v-model="form.contactId" :company-id="form.companyId" :label="t('sales.opportunities.contact')" />
        </div>
        <label v-if="!editing" class="fld">
          <span class="fld__label">{{ t('sales.opportunities.stage') }}</span>
          <el-select v-model="form.stage" :aria-label="t('sales.opportunities.stage')">
            <el-option v-for="s in openStages" :key="s" :value="s" :label="stageLabel(s)" />
          </el-select>
        </label>
      </div>
      <p class="fld__hint">
        <Info :size="13" aria-hidden="true" /> {{ t('sales.opportunities.valueHint') }}
      </p>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:open', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button type="primary" :loading="saving" @click="submit">{{ editing ? t('common.ui.save') : t('sales.opportunities.create') }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Opportunity create / edit dialog (prototype pages-sales.js `oppForm`). Value left empty means
 * "not estimated" —?it is never sent as 0.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { Info } from 'lucide-vue-next'
import CompanySelector from '@/components/common/CompanySelector.vue'
import ContactSelector from '@/components/common/ContactSelector.vue'
import { CURRENCIES, OPPORTUNITY_STAGES } from '@/utils/constants'

import { salesApi } from '@/api/modules/sales'
import { toApiError } from '@/api/errors'
import type { Opportunity, OpportunityStage } from '@/types'

const props = defineProps<{
  open: boolean
  /** Edit an existing opportunity (company locked); null = create. */
  editing: Opportunity | null
  presetCompanyId?: number | string | null
}>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [opportunity: Opportunity] }>()

const { t, locale } = useI18n()
const saving = ref(false)
const form = reactive({ companyId: null as number | string | null, name: '', value: '', currency: 'USD', expectedCloseDate: '', contactId: null as string | null, stage: 'NEW_LEAD' as OpportunityStage })
const openStages = OPPORTUNITY_STAGES.filter((s) => s !== 'WON' && s !== 'LOST')

const stageLabel = (s: OpportunityStage): string => t(`common.enums.opportunityStage.${s}`)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const e = props.editing
    form.companyId = e ? e.companyId : (props.presetCompanyId ?? null)
    form.name = e ? e.name : ''
    form.value = e && e.value != null ? String(e.value) : ''
    form.currency = e ? e.currency : 'USD'
    form.expectedCloseDate = e?.expectedCloseDate ?? ''
    form.contactId = e?.contactId ?? null
    form.stage = 'NEW_LEAD'
  }
)

function reset(): void {
  form.companyId = null
  form.name = ''
  form.value = ''
  form.currency = 'USD'
  form.expectedCloseDate = ''
  form.contactId = null
  form.stage = 'NEW_LEAD'
}

async function submit(): Promise<void> {
  if (!props.editing && !form.companyId) return void ElMessage.warning(t('sales.opportunities.selectCompany'))
  if (!form.name.trim()) return void ElMessage.warning(t('sales.opportunities.name'))
  saving.value = true
  try {
    const payload = {
      name: form.name,
      value: form.value === '' ? null : Number(form.value),
      currency: form.currency,
      expectedCloseDate: form.expectedCloseDate || null,
      contactId: form.contactId
    }
    const res = props.editing
      ? await salesApi.updateOpportunity(props.editing.id, { ...payload, version: props.editing.version })
      : await salesApi.createOpportunity({ ...payload, companyId: form.companyId, stage: form.stage })
    ElMessage.success(props.editing ? t('sales.opportunities.saved') : t('sales.opportunities.created', { id: res.id }))
    emit('update:open', false)
    emit('saved', res)
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    saving.value = false
  }
}

const localeRef = computed(() => locale.value)
void localeRef
</script>

<style scoped>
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
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
}
.fld__grid--2 {
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
}
.fld__hint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
</style>
