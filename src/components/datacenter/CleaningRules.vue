<template>
  <section class="card rules">
    <div class="card-head">
      <div>
        <h3 class="card-title">{{ t('datacenter.rules.title') }}</h3>
        <p class="rules__sub">{{ t('datacenter.rules.sub', { version: ruleVersion }) }}</p>
      </div>
    </div>
    <div class="rules__grid">
      <div v-for="r in RULES" :key="r.key" class="rules__item">
        <el-switch
          :model-value="modelValue[r.key]"
          :aria-label="t(`datacenter.rules.${r.key}.label`)"
          @update:model-value="(v: unknown) => toggle(r.key, v === true)"
        />
        <div>
          <b class="rules__label">{{ t(`datacenter.rules.${r.key}.label`) }}</b>
          <div class="rules__desc">{{ t(`datacenter.rules.${r.key}.desc`) }}</div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * Cleaning rules card (prototype `.rules-grid`, Phase 4 `CleaningRules`): five toggles plus the
 * rule-set version. Disabled rules copy the trimmed raw value unchanged; the panel only edits the
 * next run's settings — nothing is applied until a run is started.
 */
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import type { NormalizeRules } from '@/types'

const props = defineProps<{ modelValue: NormalizeRules; ruleVersion: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: NormalizeRules] }>()
const { t } = useI18n()

const RULES: { key: keyof NormalizeRules }[] = [
  { key: 'name' },
  { key: 'country' },
  { key: 'url' },
  { key: 'email' },
  { key: 'completeness' }
]

function toggle(key: keyof NormalizeRules, on: boolean): void {
  if (props.modelValue[key] === on) return
  emit('update:modelValue', { ...props.modelValue, [key]: on })
  const label = t(`datacenter.rules.${key}.label`)
  void ElMessage.info(t(on ? 'datacenter.rules.on' : 'datacenter.rules.off', { rule: label }))
}
</script>

<style scoped>
.rules {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  padding: 16px 20px;
  margin-bottom: 16px;
  min-width: 0;
}
.card-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.rules__sub {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--pcb-text-secondary);
  overflow-wrap: anywhere;
}
.rules__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 20px;
  margin-top: 14px;
}
.rules__item {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  min-width: 0;
}
.rules__label {
  font-size: 13px;
}
.rules__desc {
  font-size: 12px;
  color: var(--pcb-text-secondary);
  line-height: 1.5;
}
@media (max-width: 900px) {
  .rules__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
