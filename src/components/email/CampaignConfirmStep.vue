<template>
  <div class="step">
    <div class="step__row">
      <label class="step__label" for="wizard-name">{{ t('email.wizard.campaignName') }}</label>
      <el-input id="wizard-name" :model-value="name" :placeholder="t('email.wizard.namePh')" @update:model-value="(v: string) => emit('update:name', v)" />
    </div>
    <div class="step__row">
      <span class="step__label">{{ t('email.wizard.start') }}</span>
      <el-radio-group :model-value="startMode" @update:model-value="(v: string | number | boolean | undefined) => emit('update:startMode', v as 'now' | 'at')">
        <el-radio value="now">{{ t('email.wizard.startNow') }}</el-radio>
        <el-radio value="at">{{ t('email.wizard.startAt') }}</el-radio>
      </el-radio-group>
      <el-date-picker
        v-if="startMode === 'at'"
        :model-value="startAt ?? undefined"
        type="datetime"
        :aria-label="t('email.wizard.startAt')"
        :disabled-date="(d: Date) => d.getTime() < Date.now() - 864e5"
        @update:model-value="(v: Date | null) => emit('update:startAt', v)"
      />
    </div>
    <LoadingState v-if="checking" :rows="2" />
    <div v-else-if="check" class="step__check">
      <StatCard :label="t('email.wizard.willQueue')" :value="check.sendable" />
      <StatCard :label="t('email.wizard.blockedByChecks')" :value="check.blocked" />
      <StatCard :label="t('email.wizard.warnings')" :value="check.warnings" />
      <StatCard :label="t('email.wizard.daysAtLimit')" :value="check.account.daysNeeded" />
      <ul v-if="check.rows.some((r) => !r.ok)" class="step__blocks">
        <li v-for="r in check.rows.filter((x) => !x.ok)" :key="r.companyId">
          <b>{{ r.companyName || `#${r.companyId}` }}</b> — {{ r.blocks.join('; ') }}
        </li>
      </ul>
    </div>
    <el-checkbox :model-value="approved" @update:model-value="(v: string | number | boolean) => emit('update:approved', !!v)">
      {{ t('email.wizard.approval', { n: check?.sendable ?? recipients }) }}
    </el-checkbox>
    <p class="step__hint">{{ t('email.wizard.approvalNote') }}</p>
  </div>
</template>

<script setup lang="ts">
/** Campaign wizard step 4: human approval with the pre-flight check summary. */
import { useI18n } from 'vue-i18n'
import StatCard from '@/components/common/StatCard.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import type { CampaignCheckResult } from '@/types'

defineProps<{
  name: string
  startMode: 'now' | 'at'
  startAt: Date | null
  approved: boolean
  check: CampaignCheckResult | null
  checking: boolean
  recipients: number
}>()
const emit = defineEmits<{
  'update:name': [value: string]
  'update:startMode': [value: 'now' | 'at']
  'update:startAt': [value: Date | null]
  'update:approved': [value: boolean]
}>()
const { t } = useI18n()
</script>

<style scoped>
.step {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.step__row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.step__label {
  min-width: 110px;
  font-size: 13px;
}
.step__check {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 8px;
}
.step__blocks {
  grid-column: 1 / -1;
  margin: 0;
  padding-left: 18px;
  font-size: 12.5px;
  color: #b91c1c;
  max-height: 120px;
  overflow: auto;
}
.step__hint {
  font-size: 12.5px;
  color: var(--text-3);
  margin: 0;
}
</style>
