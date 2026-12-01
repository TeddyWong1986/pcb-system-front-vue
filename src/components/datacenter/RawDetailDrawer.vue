<template>
  <DetailDrawer
    :model-value="modelValue"
    :title="t('datacenter.drawer.title', { id: rawId })"
    size="680px"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <LoadingState v-if="loading" :rows="8" />
    <ErrorState v-else-if="error" :error="error" @retry="load" />
    <template v-else-if="raw && norm">
      <div class="rd__tags">
        <StatusTag :value="null" :label="sourceLabel" tone="outline" />
        <StatusTag :value="raw.processingStatus" :options="PROCESSING_STATUS_OPTIONS" />
        <StatusTag :value="norm.normStatus" :options="NORM_STATUS_OPTIONS" />
        <StatusTag v-if="norm.manual" :value="'manual'" :label="t('datacenter.drawer.manuallyCorrected')" tone="info" />
      </div>
      <el-alert
        v-if="raw.rejection"
        type="warning"
        :closable="false"
        show-icon
        :title="t('datacenter.drawer.rejected', { reason: raw.rejection.reason })"
        :description="raw.rejection.note ?? undefined"
      />

      <div class="rd__tabs" role="tablist">
        <button
          v-for="tab in TABS"
          :key="tab"
          type="button"
          role="tab"
          class="rd__tab"
          :class="{ 'rd__tab--on': active === tab }"
          :aria-selected="active === tab"
          @click="active = tab"
        >
          {{ tabLabel(tab) }}
        </button>
      </div>

      <!-- Raw (immutable) -->
      <div v-if="active === 'raw'" class="rd__pane">
        <p class="rd__note">{{ t('datacenter.drawer.rawNote') }}</p>
        <dl class="rd__kv">
          <dt>{{ t('datacenter.drawer.source') }}</dt>
          <dd><StatusTag :value="null" :label="sourceLabel" tone="outline" /> {{ raw.provider ?? '' }}</dd>
          <dt>{{ t('datacenter.drawer.sourceUrl') }}</dt>
          <dd class="rd__mono">{{ raw.sourceUrl }}</dd>
          <dt>{{ t('datacenter.drawer.providerRecordId') }}</dt>
          <dd class="rd__mono">{{ raw.providerRecordId ?? t('datacenter.drawer.providerMissing') }}</dd>
          <dt>{{ t('datacenter.drawer.collected') }}</dt>
          <dd>{{ fmtDateTime(raw.collectedAt) }}</dd>
          <dt>{{ t('datacenter.drawer.licence') }}</dt>
          <dd>{{ raw.licenseBasis ?? DASH }}</dd>
          <dt>{{ t('datacenter.drawer.idempotency') }}</dt>
          <dd class="rd__mono">{{ raw.idempotencyKey }}</dd>
        </dl>
        <h4 class="rd__h">{{ t('datacenter.drawer.originalTitle') }}</h4>
        <div class="rd__wrap">
          <table class="rd__table">
            <caption class="sr-only">{{ t('datacenter.drawer.originalTitle') }}</caption>
            <tbody>
              <tr v-for="f in ORIGINAL_FIELDS" :key="f.key">
                <td class="rd__label">{{ t(f.labelKey) }}</td>
                <td><RawValue :value="originalOf(f.key)" /></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="rd__payload-head">
          <b>{{ t('datacenter.drawer.payloadTitle') }}</b>
          <span class="rd__sp" />
          <el-button size="small" @click="copyJson">{{ t('datacenter.drawer.copy') }}</el-button>
        </div>
        <pre class="rd__json">{{ json }}</pre>
      </div>

      <!-- Normalized -->
      <div v-else-if="active === 'norm'" class="rd__pane">
        <EmptyState v-if="norm.normStatus === 'PENDING'" :title="t('datacenter.drawer.notNormalized')" :description="t('datacenter.drawer.notNormalizedDesc')" />
        <template v-else>
          <div class="rd__wrap">
            <table class="rd__table rd__table--diff">
              <caption class="sr-only">{{ t('datacenter.drawer.tabNorm') }}</caption>
              <thead>
                <tr>
                  <th scope="col">{{ t('datacenter.drawer.diffField') }}</th>
                  <th scope="col">{{ t('datacenter.drawer.diffRaw') }}</th>
                  <th scope="col">{{ t('datacenter.drawer.diffNorm') }}</th>
                  <th scope="col">{{ t('datacenter.drawer.diffRule') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="d in diffRows" :key="d.id" :class="{ 'rd__row--chg': d.changed }">
                  <td class="rd__label">{{ d.label }}</td>
                  <td><span v-if="d.derived" class="rd__muted">{{ t('datacenter.drawer.derived') }}</span><RawValue v-else :value="d.raw" /></td>
                  <td>
                    <template v-if="d.id === 'country' && fields.countryCode">
                      {{ fields.countryName ?? fields.countryCode }} <span class="rd__mono">{{ fields.countryCode }}</span>
                    </template>
                    <template v-else-if="d.id === 'email' && fields.email">
                      <RawValue :value="fields.email" /> <StatusTag :value="fields.emailStatus ?? 'UNCHECKED'" :options="EMAIL_CHECK_OPTIONS" />
                    </template>
                    <template v-else>{{ valueOrDash(d.value) }}</template>
                  </td>
                  <td class="rd__rule">{{ d.rule }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <h4 class="rd__h">{{ t('datacenter.drawer.issuesTitle') }}</h4>
          <IssueList :issues="norm.issues" />
          <dl class="rd__kv rd__kv--sm">
            <dt>{{ t('datacenter.drawer.version') }}</dt>
            <dd>v{{ norm.version }}{{ norm.manual ? ` · ${Object.keys(norm.overrides).join(', ')}` : '' }}</dd>
            <dt>{{ t('datacenter.drawer.ruleSet') }}</dt>
            <dd>{{ norm.ruleVersion }}</dd>
            <dt>{{ t('datacenter.drawer.rulesOn') }}</dt>
            <dd>{{ rulesOn }}</dd>
            <dt>{{ t('datacenter.drawer.completeness') }}</dt>
            <dd>{{ fields.completeness }}%</dd>
            <dt>{{ t('datacenter.drawer.normalizedAt') }}</dt>
            <dd>{{ fmtDateTime(norm.normalizedAt) }}</dd>
          </dl>
          <template v-if="norm.manualHistory.length">
            <h4 class="rd__h">{{ t('datacenter.drawer.manualCorrections') }}</h4>
            <AppTimeline :items="manualItems" />
          </template>
        </template>
      </div>

      <!-- Trace -->
      <div v-else class="rd__pane">
        <dl class="rd__kv">
          <template v-if="links.length">
            <template v-for="l in links" :key="l.label">
              <dt>{{ l.label }}</dt>
              <dd><RouterLink class="rd__mono rd__link" :to="l.to">{{ l.text }}</RouterLink></dd>
            </template>
          </template>
          <template v-else>
            <dt>{{ t('datacenter.drawer.links') }}</dt>
            <dd class="rd__muted">{{ t('datacenter.drawer.noneYet') }}</dd>
          </template>
        </dl>
        <h4 class="rd__h">{{ t('datacenter.drawer.history') }}</h4>
        <AppTimeline v-if="raw.history.length" :items="historyItems" :empty-text="t('datacenter.drawer.noEvents')" />
        <p v-else class="rd__muted">{{ t('datacenter.drawer.noEvents') }}</p>
      </div>
    </template>

    <template #footer>
      <div class="rd__actions">
        <el-button v-if="editable" size="small" @click="emit('clean', rawId)">{{ t('datacenter.drawer.actClean') }}</el-button>
        <el-button v-if="norm?.editable && norm.normStatus !== 'PENDING'" size="small" @click="emit('correct', rawId)">{{ t('datacenter.drawer.actCorrect') }}</el-button>
        <el-button v-if="editable && norm && norm.normStatus !== 'FAILED'" size="small" type="primary" @click="emit('import-record', rawId)">
          {{ t('datacenter.drawer.actImport') }}
        </el-button>
        <el-button v-if="editable" size="small" type="danger" plain @click="emit('reject', rawId)">{{ t('datacenter.drawer.actReject') }}</el-button>
        <el-button v-if="raw?.processingStatus === 'REJECTED'" size="small" @click="emit('reopen', rawId)">{{ t('datacenter.drawer.actReopen') }}</el-button>
        <RouterLink v-if="raw?.companyId" class="rd__foot-link" :to="`/crm/companies/${raw.companyId}`">
          {{ t('datacenter.drawer.actCompany', { id: raw.companyId }) }}
        </RouterLink>
        <RouterLink v-if="raw?.caseId" class="rd__foot-link" :to="`/data-center/duplicates?case=${raw.caseId}`">
          {{ t('datacenter.drawer.actReview', { id: raw.caseId }) }}
        </RouterLink>
      </div>
    </template>
  </DetailDrawer>
</template>

<script setup lang="ts">
/**
 * Raw record drawer (prototype `openRawDetail`, Phase 4 `RawDetailDrawer`): three tabs —
 * Raw (immutable, re-downloadable JSON), Normalized (raw → normalized diff, rules and issues) and
 * Trace (search / task / batch / review / company links plus the processing history). Footer
 * actions mirror the status rules: only RAW / NORMALIZED / FAILED records can still change.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import RawValue from '@/components/common/RawValue.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import IssueList from './IssueList.vue'
import { EMAIL_CHECK_OPTIONS, NORM_STATUS_OPTIONS, isEditableStatus } from './shared'
import { dataCenterApi } from '@/api/modules/datacenter'
import { toApiError, type ApiError } from '@/api/errors'
import { PROCESSING_STATUS_OPTIONS, SOURCE_TYPE_OPTIONS } from '@/utils/constants'
import { DASH, fmtDateTime } from '@/utils/format'
import type { NormalizedRecordDetail, RawOriginal, RawRecordDetail } from '@/types'
import type { TimelineItem } from '@/components/common/types'

const props = defineProps<{ modelValue: boolean; rawId: string }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  clean: [id: string]
  correct: [id: string]
  'import-record': [id: string]
  reject: [id: string]
  reopen: [id: string]
}>()
const { t } = useI18n()

const sourceLabel = computed(() => {
  const opt = SOURCE_TYPE_OPTIONS.find((o) => o.value === raw.value?.sourceType)
  return opt ? t(opt.labelKey) : (raw.value?.sourceType ?? DASH)
})

const TABS = ['raw', 'norm', 'trace'] as const
const TAB_KEY: Record<(typeof TABS)[number], string> = { raw: 'tabRaw', norm: 'tabNorm', trace: 'tabTrace' }

function tabLabel(tab: (typeof TABS)[number]): string {
  return t(`datacenter.drawer.${TAB_KEY[tab]}`)
}
const ORIGINAL_FIELDS: { key: keyof RawOriginal; labelKey: string }[] = [
  { key: 'companyName', labelKey: 'datacenter.drawer.fCompanyName' },
  { key: 'website', labelKey: 'datacenter.drawer.fWebsite' },
  { key: 'email', labelKey: 'datacenter.drawer.fEmail' },
  { key: 'country', labelKey: 'datacenter.drawer.fCountry' },
  { key: 'phone', labelKey: 'datacenter.drawer.fPhone' },
  { key: 'industry', labelKey: 'datacenter.drawer.fIndustry' },
  { key: 'companyType', labelKey: 'datacenter.drawer.fCompanyType' }
]

const active = ref<(typeof TABS)[number]>('norm')
const raw = ref<RawRecordDetail | null>(null)
const norm = ref<NormalizedRecordDetail | null>(null)
const loading = ref(false)
const error = ref<ApiError | null>(null)

const editable = computed(() => (raw.value ? isEditableStatus(raw.value.processingStatus) : false))
const fields = computed(() => norm.value?.fields ?? { companyName: null, countryCode: null, website: null, domain: null, email: null, phone: null, industry: null, companyType: null, completeness: 0 })
const json = computed(() => JSON.stringify(raw.value?.payload ?? {}, null, 2))

function originalOf(key: keyof RawOriginal): unknown {
  return raw.value?.original?.[key] ?? null
}

function valueOrDash(value: string | number | null): string {
  return value === null || value === '' ? DASH : String(value)
}

/** Diff rows of the normalized tab (prototype `normTab`). */
const diffRows = computed(() => {
  const d = norm.value
  if (!d) return []
  const changes = new Map(d.changes.map((c) => [c.field, c]))
  const o = d.original
  const f = d.fields
  const rows = [
    { id: 'companyName', label: t('datacenter.drawer.fCompanyName'), raw: o.companyName, derived: false, value: f?.companyName ?? null, rule: changes.get('companyName')?.rule },
    { id: 'legalForm', label: t('datacenter.drawer.fLegalForm'), raw: null, derived: true, value: f?.legalForm ?? null, rule: changes.get('legalForm')?.rule },
    { id: 'country', label: t('datacenter.drawer.fCountry'), raw: o.country, derived: false, value: f?.countryCode ?? null, rule: changes.get('country')?.rule },
    { id: 'website', label: t('datacenter.drawer.fWebsite'), raw: o.website, derived: false, value: f?.website ?? null, rule: changes.get('website')?.rule },
    { id: 'domain', label: t('datacenter.drawer.domain'), raw: null, derived: true, value: f?.domain ?? null, rule: f?.domain ? t('datacenter.drawer.extracted') : undefined },
    { id: 'email', label: t('datacenter.drawer.fEmail'), raw: o.email, derived: false, value: f?.email ?? null, rule: changes.get('email')?.rule },
    { id: 'phone', label: t('datacenter.drawer.fPhone'), raw: o.phone, derived: false, value: f?.phone ?? null, rule: changes.get('phone')?.rule },
    { id: 'industry', label: t('datacenter.drawer.fIndustry'), raw: o.industry, derived: false, value: f?.industry ?? null, rule: changes.get('industry')?.rule },
    { id: 'companyType', label: t('datacenter.drawer.fCompanyType'), raw: o.companyType, derived: false, value: f?.companyType ?? null, rule: changes.get('companyType')?.rule }
  ]
  return rows.map((r) => ({ ...r, changed: Boolean(r.rule) }))
})

const rulesOn = computed(() => {
  const rules = norm.value?.rules
  if (!rules) return DASH
  const on = Object.entries(rules).filter(([, v]) => v).map(([k]) => k)
  return on.length ? on.join(', ') : DASH
})

const manualItems = computed<TimelineItem[]>(() =>
  (norm.value?.manualHistory ?? []).slice().reverse().map((m, i) => ({
    id: i,
    text: m.note,
    at: m.at,
    meta: m.fields.length ? t('datacenter.drawer.fieldsMeta', { fields: m.fields.join(', ') }) : t('datacenter.drawer.noFieldChanges')
  }))
)

const links = computed(() => {
  const r = raw.value
  if (!r) return []
  const out: { label: string; text: string; to: string }[] = []
  if (r.searchId) out.push({ label: t('datacenter.drawer.search'), text: r.searchId, to: `/lead-generation/search?search=${r.searchId}` })
  if (r.taskId) out.push({ label: t('datacenter.drawer.crawlTask'), text: r.taskId, to: `/lead-generation/tasks?search=${r.searchId ?? ''}` })
  if (r.importId) out.push({ label: t('datacenter.drawer.importBatch'), text: r.importId, to: `/data-center/imports?batch=${r.importId}` })
  if (r.caseId) out.push({ label: t('datacenter.drawer.duplicateReview'), text: r.caseId, to: `/data-center/duplicates?case=${r.caseId}` })
  if (r.companyId) out.push({ label: t('datacenter.drawer.crmCompany'), text: `#${r.companyId}`, to: `/crm/companies/${r.companyId}` })
  return out
})

const historyItems = computed<TimelineItem[]>(() =>
  (raw.value?.history ?? []).slice().reverse().map((h, i) => ({
    id: i,
    text: h.detail ? `${h.event} — ${h.detail}` : h.event,
    at: h.at,
    tone: /fail|Reject/i.test(h.event) ? 'danger' : /review/i.test(h.event) ? 'warning' : /Imported|Linked|Normalized/.test(h.event) ? 'success' : undefined
  }))
)

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const [r, n] = await Promise.all([dataCenterApi.getRawRecordDetail(props.rawId), dataCenterApi.getNormalized(props.rawId)])
    raw.value = r
    norm.value = n
  } catch (e) {
    error.value = toApiError(e)
    raw.value = null
    norm.value = null
  } finally {
    loading.value = false
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open || !props.rawId) return
    active.value = 'norm'
    void load()
  }
)

async function copyJson(): Promise<void> {
  try {
    await navigator.clipboard.writeText(json.value)
    void ElMessage.success(t('datacenter.drawer.copied'))
  } catch {
    void ElMessage.warning(t('datacenter.drawer.copyFailed'))
  }
}

defineExpose({ reload: load })
</script>

<style scoped>
.rd__tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.rd__tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--pcb-border);
  margin: 12px 0;
  flex-wrap: wrap;
}
.rd__tab {
  border: 0;
  background: none;
  padding: 6px 10px;
  font-size: 13px;
  color: var(--pcb-text-secondary);
  cursor: pointer;
  border-bottom: 2px solid transparent;
}
.rd__tab--on {
  color: var(--pcb-primary);
  border-bottom-color: var(--pcb-primary);
  font-weight: 500;
}
.rd__pane {
  min-width: 0;
}
.rd__note {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.rd__kv {
  display: grid;
  grid-template-columns: 160px minmax(0, 1fr);
  gap: 6px 12px;
  margin: 0 0 12px;
  font-size: 12.5px;
}
.rd__kv--sm {
  margin-top: 12px;
  font-size: 12px;
}
.rd__kv dt {
  color: var(--pcb-text-secondary);
}
.rd__kv dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.rd__mono {
  font-family: var(--font-mono);
  font-size: 12px;
}
.rd__link {
  color: var(--pcb-primary);
}
.rd__h {
  margin: 14px 0 6px;
  font-size: 13px;
  font-weight: 600;
}
.rd__wrap {
  overflow-x: auto;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius);
}
.rd__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  background: #fff;
}
.rd__table th {
  background: #f9fafb;
  text-align: left;
  font-weight: 500;
  font-size: 12px;
  color: var(--pcb-text-secondary);
  padding: 8px 10px;
  border-bottom: 1px solid var(--pcb-border);
}
.rd__table td {
  padding: 8px 10px;
  border-bottom: 1px solid #f3f4f6;
  vertical-align: top;
}
.rd__label {
  width: 150px;
  color: var(--pcb-text-secondary);
  white-space: nowrap;
}
.rd__row--chg {
  background: #f0f9ff;
}
.rd__rule {
  font-size: 11.5px;
  color: var(--pcb-text-secondary);
}
.rd__muted {
  color: var(--pcb-text-secondary);
}
.rd__payload-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 14px 0 6px;
  font-size: 12.5px;
}
.rd__sp {
  flex: 1;
}
.rd__json {
  max-height: 260px;
  overflow: auto;
  margin: 0;
  padding: 10px;
  background: #f9fafb;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: 11.5px;
  white-space: pre-wrap;
  word-break: break-word;
}
.rd__actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.rd__foot-link {
  font-size: 12.5px;
  color: var(--pcb-primary);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
