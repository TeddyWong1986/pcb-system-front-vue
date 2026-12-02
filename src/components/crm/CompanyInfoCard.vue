<template>
  <section class="card info">
    <div class="info__head">
      <h3 class="info__title">{{ t('crm.detail.infoTitle') }}</h3>
      <span class="small muted">{{ t('crm.detail.infoUpdated', { date: fmtDateTime(company.updatedAt) }) }}</span>
    </div>
    <dl class="info__grid">
      <dt>{{ t('crm.info.legalName') }}</dt>
      <dd>{{ company.legalName ?? t('crm.common.unknown') }}</dd>
      <dt>{{ t('crm.info.website') }}</dt>
      <dd>
        <a v-if="company.website" class="link" :href="company.website" target="_blank" rel="noopener noreferrer">{{ company.website }}</a>
        <span v-else class="muted">{{ t('crm.common.unknown') }}</span>
      </dd>
      <dt>{{ t('crm.info.country') }}</dt>
      <dd>{{ company.countryName }} ({{ company.countryCode }})</dd>
      <dt>{{ t('crm.info.region') }}</dt>
      <dd>{{ company.region ?? t('crm.common.unknown') }}</dd>
      <dt>{{ t('crm.info.city') }}</dt>
      <dd>{{ company.city ?? t('crm.common.unknown') }}</dd>
      <dt>{{ t('crm.info.address') }}</dt>
      <dd>{{ company.address ?? t('crm.common.unknown') }}</dd>
      <dt>{{ t('crm.info.industry') }}</dt>
      <dd>{{ company.industry ?? t('crm.common.unknown') }}</dd>
      <dt>{{ t('crm.info.companyType') }}</dt>
      <dd>{{ company.companyType }}</dd>
      <dt>{{ t('crm.info.products') }}</dt>
      <dd>{{ company.products ?? t('crm.common.unknown') }}</dd>
      <dt>{{ t('crm.info.employeeSize') }}</dt>
      <dd>{{ company.employeeSize ?? t('crm.common.unknown') }}</dd>
      <dt>{{ t('crm.info.annualRevenue') }}</dt>
      <dd>
        <template v-if="company.annualRevenue !== null">
          {{ moneyText(company.annualRevenue, company.revenueCurrency, t('crm.common.unknown')) }}
          <template v-if="company.revenuePeriod"> · {{ company.revenuePeriod }}</template>
          <div v-if="company.revenueSource" class="small muted">{{ company.revenueSource }}</div>
        </template>
        <span v-else class="muted">{{ t('crm.common.unknown') }}</span>
      </dd>
      <dt>{{ t('crm.info.pcbRelated') }}</dt>
      <dd>
        <StatusTag v-if="company.pcbRelated === true" value="YES" :label="t('crm.info.yes')" tone="success" />
        <StatusTag v-else-if="company.pcbRelated === false" value="NO" :label="t('crm.info.no')" tone="neutral" />
        <span v-else class="muted">{{ t('crm.common.unknown') }}</span>
      </dd>
      <dt>{{ t('crm.info.source') }}</dt>
      <dd><StatusTag :value="company.source" :label="company.sourceLabel" tone="outline" /></dd>
      <dt>{{ t('crm.info.created') }}</dt>
      <dd>{{ fmtDateTime(company.createdAt) }}</dd>
    </dl>
    <p class="info__desc"><b>{{ t('crm.detail.description') }}:</b> {{ company.description ?? t('crm.common.unknown') }}</p>
  </section>
</template>

<script setup lang="ts">
/** Company information card (T10): 15 fields; unknown values stay "Unknown" (never 0). */
import { useI18n } from 'vue-i18n'
import StatusTag from '@/components/common/StatusTag.vue'
import { moneyText } from './shared'
import { fmtDateTime } from '@/utils/format'
import type { CompanyRow } from '@/types'

defineProps<{ company: CompanyRow }>()
const { t } = useI18n()
</script>

<style scoped>
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  padding: 16px 20px;
}
.info__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.info__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.info__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 10px 20px;
  margin: 0;
}
.info__grid dt {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.info__grid dd {
  margin: 2px 0 0;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.info__desc {
  margin: 14px 0 0;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.link {
  color: var(--pcb-primary);
  text-decoration: none;
}
.link:hover {
  text-decoration: underline;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
</style>
