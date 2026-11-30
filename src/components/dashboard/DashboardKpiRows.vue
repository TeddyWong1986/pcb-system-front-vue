<script setup lang="ts">
/**
 * T07 — Dashboard KPI rows (5 core + 4 email StatCards).
 * Receives the overview data and emits navigation events.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Briefcase, Building2, Check, CheckCircle, Inbox, Plus, Send, TrendingUp, Users } from 'lucide-vue-next'
import StatCard from '@/components/common/StatCard.vue'
import { fmtRate } from '@/utils/format'
import type { DashboardOverview } from '@/types'

const props = defineProps<{
  data: DashboardOverview
}>()

const emit = defineEmits<{
  (e: 'navigate', path: string): void
}>()

const { t } = useI18n()

const replyRateSub = computed(() =>
  props.data.emailsAccepted
    ? t('dashboard.replyRateSub', { replied: props.data.emailsReplied, accepted: props.data.emailsAccepted })
    : t('dashboard.replyRateSubNoAccepted')
)

const emailsSentSub = computed(() =>
  t('dashboard.emailsSentSub', {
    accepted: props.data.emailsAccepted.toLocaleString('en-US'),
    failed: props.data.emailsFailed.toLocaleString('en-US')
  })
)

// Reply rate value ("—" when denominator is 0 — never fabricated)
const replyRateValue = computed(() => fmtRate(props.data.emailsReplied, props.data.emailsAccepted))
</script>

<template>
  <!-- Row 1: Core KPI cards -->
  <section class="g5" :aria-label="t('dashboard.title')">
    <!-- TBD-18: activeOpportunities falls back to stage 4-6 companies until T16 adds sales data -->
    <StatCard :label="t('dashboard.totalCompanies')" :value="data.totalCompanies" :delta="data.totalCompaniesDelta" :icon="Building2" clickable @click="emit('navigate', '/crm/companies')" />
    <StatCard :label="t('dashboard.totalContacts')" :value="data.totalContacts" :delta="data.totalContactsDelta" :icon="Users" clickable @click="emit('navigate', '/crm/contacts')" />
    <StatCard :label="t('dashboard.newLeads')" :value="data.newLeads" :delta="data.newLeadsDelta" :icon="Plus" :sub="t('dashboard.newLeadsSub', { days: data.days })" clickable @click="emit('navigate', '/crm/companies')" />
    <StatCard :label="t('dashboard.qualifiedLeads')" :value="data.qualifiedLeads" :icon="CheckCircle" :sub="t('dashboard.qualifiedSub')" :hint="t('dashboard.qualifiedHint')" clickable @click="emit('navigate', '/crm/pipeline')" />
    <StatCard :label="t('dashboard.activeOpportunities')" :value="data.activeOpportunities" :icon="Briefcase" :sub="t('dashboard.activeOpportunitiesSub')" :hint="t('dashboard.activeOpportunitiesHint')" clickable @click="emit('navigate', '/sales/opportunities')" />
  </section>

  <!-- Row 2: Email KPI cards -->
  <section class="g4" :aria-label="t('dashboard.emailsSent')">
    <StatCard :label="t('dashboard.emailsSent')" :value="data.emailsSent" :delta="data.emailsSentDelta" :icon="Send" :hint="t('dashboard.emailsSentHint')" :sub="emailsSentSub" clickable @click="emit('navigate', '/email/sent')" />
    <!-- SMTP ACCEPTED ≠ DELIVERED (EMAIL-FLOW §7): always N/A until reliable delivery events exist -->
    <StatCard :label="t('dashboard.emailsDelivered')" :na="t('dashboard.emailsDeliveredNa')" :icon="Check" :hint="t('dashboard.emailsDeliveredNaHint')" />
    <StatCard :label="t('dashboard.emailsReplied')" :value="data.emailsReplied" :delta="data.emailsRepliedDelta" :icon="Inbox" :sub="t('dashboard.emailsRepliedSub', { pending: data.pendingReplies })" clickable @click="emit('navigate', '/email/inbox')" />
    <StatCard :label="t('dashboard.replyRate')" :value="replyRateValue" :icon="TrendingUp" :hint="t('dashboard.replyRateHint')" :sub="replyRateSub" />
  </section>
</template>

<style scoped>
.g5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 16px; }
.g4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; }
@media (max-width: 1280px) { .g5 { grid-template-columns: repeat(3, 1fr); } .g4 { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 1024px) { .g5 { grid-template-columns: repeat(2, 1fr); } .g4 { grid-template-columns: 1fr 1fr; } }
@media (max-width: 390px) { .g5, .g4 { grid-template-columns: 1fr; } }
</style>
