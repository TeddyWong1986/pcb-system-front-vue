<template>
  <div class="stage">
    <div class="stage__bar" role="list" :aria-label="t('crm.detail.stageLabel')">
      <div
        v-for="(name, i) in stage.stages"
        :key="name"
        class="stage__step"
        :class="{ 'stage__step--on': stage.reached !== null && i <= stage.reached, 'stage__step--cur': stage.reached === i }"
        role="listitem"
      >
        <span class="stage__num" aria-hidden="true">{{ i + 1 }}</span>
        <b class="stage__name">{{ name }}</b>
      </div>
    </div>
    <div v-if="stage.offPath" class="stage__off">
      <StatusTag :value="stage.offPath" :options="LEAD_STATUS_OPTIONS" />
      <span class="small muted">{{ t('crm.detail.stageOffPath') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
/** Customer stage bar (T10; prototype pages-crm.js `stageBar`). Mapping of status → stage: TBD-18. */
import { useI18n } from 'vue-i18n'
import StatusTag from '@/components/common/StatusTag.vue'
import { LEAD_STATUS_OPTIONS } from '@/utils/constants'
import type { CompanyStage } from '@/types'

defineProps<{ stage: CompanyStage }>()
const { t } = useI18n()
</script>

<style scoped>
.stage__bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.stage__step {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid var(--pcb-border);
  border-radius: 999px;
  font-size: 12px;
  color: var(--pcb-text-secondary);
  background: #fff;
}
.stage__num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--pcb-border);
  color: #fff;
  font-size: 11px;
}
.stage__step--on {
  border-color: var(--pcb-primary);
  color: var(--pcb-text);
}
.stage__step--on .stage__num {
  background: var(--pcb-primary);
}
.stage__step--cur {
  background: var(--pcb-primary);
  color: #fff;
  border-color: var(--pcb-primary);
}
.stage__step--cur .stage__num {
  background: #fff;
  color: var(--pcb-primary);
}
.stage__off {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
</style>
