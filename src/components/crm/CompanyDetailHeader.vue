<template>
  <section class="card head">
    <el-alert v-if="company.archived" type="warning" :closable="false" show-icon class="head__archived">
      <span>
        <b>{{ t('crm.common.archivedOn', { date: fmtDate(company.archivedAt) }) }}</b>
        <template v-if="company.mergedInto"> — {{ t('crm.detail.archivedMerged', { id: company.mergedInto }) }}</template>
        <template v-if="company.archiveReason"> · {{ company.archiveReason }}</template>. {{ t('crm.common.readOnly') }}
      </span>
    </el-alert>

    <div class="head__top">
      <span class="head__icon" aria-hidden="true"><Building2 :size="22" /></span>
      <div class="head__text">
        <h1 class="head__title">{{ company.companyName }}</h1>
        <div class="head__meta small muted">
          {{ company.countryName }} ({{ company.countryCode }})<template v-if="company.city"> · {{ company.city }}</template> ·
          <a v-if="company.website" class="link" :href="company.website" target="_blank" rel="noopener noreferrer">{{ company.domain }}</a>
          <span v-else>{{ t('crm.common.unknown') }}</span>
          · #{{ company.id }} · v{{ company.version }}
        </div>
        <div class="head__tags">
          <GradeTag :grade="company.leadGrade" />
          <span v-if="company.leadScore !== null" class="small muted">{{ t('crm.common.score', { value: company.leadScore }) }}</span>
          <StatusTag :value="company.leadStatus" :options="LEAD_STATUS_OPTIONS" />
          <StatusTag :value="company.source" :label="company.sourceLabel" tone="outline" />
          <StatusTag
            v-if="company.openFollowups"
            value="FOLLOWUP"
            :label="company.openFollowups === 1 ? t('crm.detail.openFollowups', { n: 1 }) : t('crm.detail.openFollowupsPlural', { n: company.openFollowups })"
            tone="info"
          />
        </div>
      </div>

      <div class="head__actions">
        <template v-if="company.archived">
          <el-button v-if="company.mergedInto" type="primary" @click="emit('openMerged', company.mergedInto)">
            {{ t('crm.detail.openMerged', { id: company.mergedInto }) }}
          </el-button>
          <el-button v-else type="primary" @click="emit('restore')">{{ t('crm.detail.restoreBtn') }}</el-button>
        </template>
        <template v-else>
          <el-button @click="emit('edit')"><Pencil :size="14" aria-hidden="true" /> {{ t('crm.detail.edit') }}</el-button>
          <el-button @click="emit('addContact')"><Plus :size="14" aria-hidden="true" /> {{ t('crm.detail.addContact') }}</el-button>
          <el-button :disabled="dncBlocked" :title="sendEmailHint" @click="compose"><Send :size="14" aria-hidden="true" /> {{ t('crm.detail.sendEmail') }}</el-button>
          <el-dropdown trigger="click" @command="onCommand">
            <el-button>
              <Workflow :size="14" aria-hidden="true" /> {{ t('crm.detail.statusBtn') }}
              <ChevronDown :size="14" aria-hidden="true" />
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item disabled class="head__dd-title">{{ t('crm.status.title') }}</el-dropdown-item>
                <el-dropdown-item
                  v-for="s in LEAD_STATUSES"
                  :key="s"
                  :command="s"
                  :disabled="s === company.leadStatus || s === 'REPLIED'"
                  :title="s === 'REPLIED' ? t('crm.status.repliedAuto') : undefined"
                >
                  <StatusTag :value="s" :options="LEAD_STATUS_OPTIONS" />
                  <span v-if="s === company.leadStatus" class="small muted head__cur">{{ t('crm.status.current') }}</span>
                  <span v-else-if="LEAD_STATUS_NEEDS_REASON.includes(s)" class="small muted head__cur">{{ t('crm.status.needsReason') }}</span>
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-button type="danger" plain @click="emit('archive')"><Archive :size="14" aria-hidden="true" /> {{ t('crm.detail.archiveBtn') }}</el-button>
        </template>
      </div>
    </div>

    <CompanyStageBar :stage="company.stage" class="head__stage" />
  </section>
</template>

<script setup lang="ts">
/**
 * Company detail header (T10; prototype `drawHead`): grade, status, source, open follow-ups, stage
 * bar and the record actions. Send Email opens the T12 composer (DO_NOT_CONTACT keeps it disabled —
 * the precheck blocks those emails too). REPLIED is disabled in the status menu (set by real replies only).
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Archive, Building2, ChevronDown, Pencil, Plus, Send, Workflow } from 'lucide-vue-next'
import GradeTag from '@/components/common/GradeTag.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import CompanyStageBar from './CompanyStageBar.vue'
import { useEmailComposer } from '@/composables/useEmailComposer'
import { LEAD_STATUS_NEEDS_REASON, LEAD_STATUS_OPTIONS, LEAD_STATUSES } from '@/utils/constants'
import { fmtDate } from '@/utils/format'
import type { CompanyDetail, LeadStatus } from '@/types'

const props = defineProps<{ company: CompanyDetail }>()
const emit = defineEmits<{
  edit: []
  addContact: []
  changeStatus: [status: LeadStatus]
  archive: []
  restore: []
  openMerged: [id: number]
}>()

const { t } = useI18n()

const sendEmailHint = computed(() =>
  props.company.leadStatus === 'DO_NOT_CONTACT' ? t('crm.detail.dncBlocked') : undefined
)

const dncBlocked = computed(() => props.company.leadStatus === 'DO_NOT_CONTACT')
const composer = useEmailComposer()

function compose(): void {
  composer.open({ companyId: props.company.id, lockCompany: true })
}

function onCommand(status: string | number | object): void {
  if (typeof status === 'string') emit('changeStatus', status as LeadStatus)
}
</script>

<style scoped>
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  padding: 16px 20px;
}
.head__archived {
  margin-bottom: 12px;
}
.head__top {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}
.head__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  flex: none;
  border-radius: 10px;
  background: var(--pcb-primary-soft, #eff6ff);
  color: var(--pcb-primary);
}
.head__text {
  min-width: 0;
  flex: 1;
}
.head__title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.head__meta {
  margin-top: 6px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.head__tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}
.head__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}
.head__actions :deep(.el-button + .el-button) {
  margin-left: 0;
}
.head__dd-title {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.head__cur {
  margin-left: 8px;
}
.head__stage {
  margin-top: 14px;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
.link {
  color: var(--pcb-primary);
  text-decoration: none;
}
.link:hover {
  text-decoration: underline;
}
@media (max-width: 900px) {
  .head__top {
    flex-wrap: wrap;
  }
  .head__actions {
    width: 100%;
    justify-content: flex-start;
  }
}
</style>
