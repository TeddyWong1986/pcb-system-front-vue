<template>
  <div>
    <div class="chips">
      <label
        v-for="s in sources"
        :key="s.id"
        class="chip"
        :class="{ 'chip--off': !s.usable, 'chip--on': isSelected(s.id) }"
        :title="chipTitle(s)"
      >
        <input
          type="checkbox"
          :value="s.id"
          :checked="isSelected(s.id)"
          :disabled="!s.usable"
          :aria-label="s.name"
          @change="toggle(s.id, $event)"
        />
        <component :is="iconOf(s.id)" :size="14" aria-hidden="true" />
        <span class="chip__name">{{ s.name }}</span>
        <StatusTag :value="s.enabled ? s.capability : 'DISABLED'" :options="SOURCE_CAPABILITY_OPTIONS" />
      </label>
      <RouterLink class="chip-manage" to="/lead-generation/sources">
        <Settings :size="14" aria-hidden="true" /> {{ t('leadgen.criteria.manageSources') }}
      </RouterLink>
    </div>
    <p v-if="error" class="chips__error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
/**
 * Data-source chips of the search criteria (prototype pages-leadgen.js `drawSources`):
 * one chip per source with its capability tag; NOT_CONFIGURED / BLOCKED / disabled sources are
 * disabled with the reason in the tooltip and cannot be selected (business rule T08).
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Building2, CalendarDays, FileText, Link, Search, Users, Settings } from 'lucide-vue-next'
import type { Component } from 'vue'
import StatusTag from '@/components/common/StatusTag.vue'
import { SOURCE_CAPABILITY_OPTIONS } from '@/utils/constants'
import type { DataSourceView } from '@/types'

const props = withDefaults(
  defineProps<{
    sources: DataSourceView[]
    modelValue?: string[]
    /** Shown under the chips (e.g. the per-source reasons of a rejected search). */
    error?: string
  }>(),
  { modelValue: () => [], error: undefined }
)
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()
const { t } = useI18n()

const ICONS: Record<string, Component> = {
  GOOGLE: Search,
  CUSTOMS: FileText,
  LINKEDIN: Users,
  WEBSITE: Link,
  B2B: Building2,
  EXHIBITION: CalendarDays
}
const iconOf = (id: string): Component => ICONS[id] ?? Search

const selected = computed(() => new Set(props.modelValue))
const isSelected = (id: string): boolean => selected.value.has(id)

function chipTitle(s: DataSourceView): string {
  if (s.usable) return s.type
  if (!s.enabled) return t('leadgen.criteria.disabledByOwner')
  return s.reason || s.capability
}

function toggle(id: string, e: Event): void {
  const checked = e.target instanceof HTMLInputElement ? e.target.checked : false
  const next = checked ? [...props.modelValue, id] : props.modelValue.filter((x) => x !== id)
  emit('update:modelValue', next)
}
</script>

<style scoped>
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid var(--pcb-border);
  border-radius: 999px;
  background: #fff;
  font-size: 13px;
  cursor: pointer;
  user-select: none;
}
.chip input {
  accent-color: var(--pcb-primary);
  margin: 0;
}
.chip--on {
  border-color: var(--pcb-primary);
  background: var(--pcb-primary-50);
}
.chip--off {
  opacity: 0.55;
  cursor: not-allowed;
}
.chip__name {
  font-weight: 500;
}
.chip-manage {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
  color: var(--pcb-primary);
  text-decoration: none;
}
.chip-manage:hover {
  text-decoration: underline;
}
.chips__error {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: var(--pcb-danger);
}
@media (max-width: 480px) {
  .chip {
    flex-wrap: wrap;
  }
}
</style>
