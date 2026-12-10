<template>
  <div class="picker">
    <p class="picker__note">{{ t('email.wizard.excludeNote', { n: 0 }) }}</p>
    <div class="picker__filters">
      <el-input v-model="keyword" :placeholder="t('email.wizard.keywordPh')" clearable />
      <el-select v-model="country" :aria-label="t('email.wizard.allCountries')" clearable>
        <el-option :label="t('email.wizard.allCountries')" value="" />
        <el-option v-for="c in countries" :key="c" :label="c" :value="c" />
      </el-select>
      <el-select v-model="grade" :aria-label="t('email.wizard.allGrades')" clearable>
        <el-option :label="t('email.wizard.allGrades')" value="" />
        <el-option v-for="g in grades" :key="g" :label="g" :value="g" />
      </el-select>
      <el-select v-model="status" :aria-label="t('email.wizard.allStatuses')" clearable>
        <el-option :label="t('email.wizard.allStatuses')" value="" />
        <el-option v-for="s in statuses" :key="s" :label="statusLabel(s)" :value="s" />
      </el-select>
    </div>
    <div class="picker__bar">
      <el-checkbox :model-value="allShown" @change="toggleAll">{{ t('email.wizard.selectAll') }}</el-checkbox>
      <span class="picker__count">
        {{ t('email.wizard.selectedInfo', { n: modelValue.length, shown: shown.length }) }}
      </span>
    </div>
    <el-table v-loading="loading" :data="shown" row-key="id" height="360" size="small">
      <el-table-column width="44">
        <template #default="{ row }">
          <el-checkbox
            :model-value="modelValue.includes(row.id)"
            :disabled="!modelValue.includes(row.id) && modelValue.length >= MAX"
            :aria-label="row.companyName"
            @change="toggle(row.id)"
          />
        </template>
      </el-table-column>
      <el-table-column :label="t('email.wizard.colCompany')" prop="companyName" min-width="220" show-overflow-tooltip />
      <el-table-column :label="t('email.wizard.colCountry')" prop="countryName" width="110" />
      <el-table-column :label="t('email.wizard.colGrade')" width="90">
        <template #default="{ row }">
          <StatusTag :value="row.leadGrade ?? 'UNKNOWN'" />
        </template>
      </el-table-column>
      <el-table-column :label="t('email.wizard.colStatus')" width="120">
        <template #default="{ row }">
          <StatusTag :value="row.leadStatus" />
        </template>
      </el-table-column>
      <el-table-column :label="t('email.wizard.colContacts')" prop="contacts" width="80" />
      <el-table-column :label="t('email.wizard.colLastContact')" width="130">
        <template #default="{ row }">
          {{ row.lastContactAt ? fmtDate(row.lastContactAt) : t('email.wizard.never') }}
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import StatusTag from '@/components/common/StatusTag.vue'
import { fmtDate } from '@/utils/format'
import type { CompanyRow } from '@/types'

const MAX = 200
const props = defineProps<{ companies: CompanyRow[]; modelValue: string[]; loading?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()
const { t } = useI18n()

const keyword = ref('')
const country = ref('')
const grade = ref('')
const status = ref('')
const countries = computed(() => [...new Set(props.companies.map((c) => c.countryName))].sort())
const grades = ['A', 'B', 'C', 'D']
const statuses = ['NEW', 'VERIFIED', 'CONTACTED', 'REPLIED', 'QUALIFIED'] as const

const shown = computed(() =>
  props.companies
    .filter((c) => {
      if (keyword.value && !`${c.companyName} ${c.domain}`.toLowerCase().includes(keyword.value.toLowerCase())) return false
      if (country.value && c.countryName !== country.value) return false
      if (grade.value && (c.leadGrade ?? 'UNKNOWN') !== grade.value) return false
      if (status.value && c.leadStatus !== status.value) return false
      return true
    })
    .slice(0, 300),
)
const allShown = computed(() => shown.value.length > 0 && shown.value.every((c) => props.modelValue.includes(String(c.id))))

function toggle(id: string): void {
  emit(
    'update:modelValue',
    props.modelValue.includes(id) ? props.modelValue.filter((x) => x !== id) : [...props.modelValue, id].slice(0, MAX),
  )
}
function toggleAll(value: boolean | string | number): void {
  const ids = shown.value.map((c) => String(c.id))
  if (value) emit('update:modelValue', [...new Set([...props.modelValue, ...ids])].slice(0, MAX))
  else emit('update:modelValue', props.modelValue.filter((id) => !ids.includes(id)))
}
function statusLabel(s: string): string {
  return t(`status.lead.${s}`, s)
}
</script>

<style scoped>
.picker__note {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--text-3);
}
.picker__filters {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.picker__filters > * {
  flex: 1 1 140px;
}
.picker__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.picker__count {
  font-size: 12px;
  color: var(--text-3);
}
</style>
