<template>
  <el-dialog
    :model-value="open"
    :title="t('sales.opportunities.moveTitle', { id: opportunity.id, stage: stageLabel(to) })"
    width="min(560px, calc(100vw - 24px))"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => emit('update:open', v)"
  >
    <p class="mv__sub muted">{{ opportunity.companyName }} · {{ opportunity.name }}</p>
    <el-form label-position="top" @submit.prevent="submit">
      <label v-if="to === 'WON'" class="fld">
        <span class="fld__label">{{ t('sales.opportunities.wonValue') }} <b aria-hidden="true">*</b></span>
        <el-input v-model="value" type="number" min="0" step="0.01" :aria-label="t('sales.opportunities.wonValue')" />
        <span class="fld__hint">{{ opportunity.currency }}</span>
      </label>
      <label class="fld">
        <span class="fld__label">{{ reasonLabel }} <b v-if="reasonRequired" aria-hidden="true">*</b></span>
        <el-input v-model="reason" maxlength="200" :aria-label="reasonLabel" />
      </label>
      <label v-if="closing" class="fld fld--check">
        <el-checkbox v-model="sync" :disabled="syncDisabled">{{ syncText }}</el-checkbox>
      </label>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:open', false)">{{ t('common.ui.cancel') }}</el-button>
      <el-button :type="to === 'LOST' ? 'danger' : 'primary'" :loading="saving" @click="submit">{{ confirmText }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
/**
 * Stage-change confirmation (prototype pages-sales.js `moveStage`): WIN needs a value,
 * LOST / re-opening needs a reason; closing offers to sync the company lead status.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { salesApi } from '@/api/modules/sales'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import type { LeadStatus, Opportunity, OpportunityStage } from '@/types'

const props = defineProps<{
  open: boolean
  opportunity: Opportunity
  to: OpportunityStage
}>()
const emit = defineEmits<{ 'update:open': [value: boolean]; moved: [] }>()

const { t } = useI18n()
const saving = ref(false)
const value = ref('')
const reason = ref('')
const sync = ref(true)

const closing = computed(() => props.to === 'WON' || props.to === 'LOST')
const reopening = computed(() => (props.opportunity.stage === 'WON' || props.opportunity.stage === 'LOST') && !closing.value)
const reasonRequired = computed(() => props.to === 'LOST' || reopening.value)
const reasonLabel = computed(() =>
  props.to === 'LOST' ? t('sales.opportunities.lostReason') : reopening.value ? t('sales.opportunities.reopenReason') : t('sales.opportunities.note')
)
const confirmText = computed(() =>
  props.to === 'WON' ? t('sales.opportunities.markWon') : props.to === 'LOST' ? t('sales.opportunities.markLost') : t('sales.opportunities.reopen')
)
const syncDisabled = computed(() => props.opportunity.leadStatus === props.to)
const syncText = computed(() =>
  t('sales.opportunities.syncStatus', {
    stage: stageLabel(props.to),
    state: syncDisabled.value ? t('sales.opportunities.syncAlready') : t('sales.opportunities.syncNow', { status: props.opportunity.leadStatus ?? '—' }),
    effect: props.to === 'WON' ? t('sales.opportunities.syncStops') : t('sales.opportunities.syncCancels')
  })
)

function stageLabel(s: OpportunityStage): string {
  return t(`common.enums.opportunityStage.${s}`)
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    value.value = props.opportunity.value != null ? String(props.opportunity.value) : ''
    reason.value = ''
    sync.value = props.opportunity.leadStatus !== props.to
  }
)

async function submit(): Promise<void> {
  if (props.to === 'WON' && (value.value === '' || !Number.isFinite(Number(value.value)))) {
    return void ElMessage.warning(t('sales.opportunities.wonValue'))
  }
  if (reasonRequired.value && reason.value.trim().length < 3) return void ElMessage.warning(reasonLabel.value)
  saving.value = true
  try {
    await salesApi.updateOpportunity(props.opportunity.id, {
      stage: props.to,
      reason: reason.value,
      value: props.to === 'WON' ? Number(value.value) : undefined,
      version: props.opportunity.version
    })
    if (closing.value && sync.value && !syncDisabled.value) {
      try {
        const res = await companiesApi.update(props.opportunity.companyId, {
          leadStatus: props.to as LeadStatus,
          reason: reason.value || `Opportunity ${props.opportunity.id} ${props.to.toLowerCase()}`
        })
        ElMessage.info(t('sales.opportunities.syncOk', { stage: stageLabel(props.to), stopped: res.stopped ? t('sales.opportunities.syncStopped', { n: res.stopped }) : '' }))
      } catch (e: unknown) {
        ElMessage.warning(t('sales.opportunities.syncFail', { message: toApiError(e).message }))
      }
    }
    ElMessage.success(t('sales.opportunities.moved', { id: props.opportunity.id, stage: stageLabel(props.to) }))
    emit('update:open', false)
    emit('moved')
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.mv__sub {
  margin: 0 0 12px;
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
.fld__hint {
  display: block;
  font-size: 12px;
  color: var(--pcb-text-secondary);
  margin-top: 4px;
}
.fld--check {
  margin-bottom: 0;
}
.muted {
  color: var(--pcb-text-secondary);
}
</style>
