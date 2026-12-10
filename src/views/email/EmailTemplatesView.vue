<template>
  <div class="page">
    <PageHeader :title="t('email.templates.title')" :subtitle="t('email.templates.subtitle')">
      <template #actions>
        <el-button type="primary" @click="startNew">
          <Plus :size="15" />
          {{ t('email.templates.new') }}
        </el-button>
      </template>
    </PageHeader>

    <div class="tpl">
      <section class="card tpl__list">
        <div class="card-body">
          <el-input
            v-model="keyword"
            :placeholder="t('email.templates.searchPh')"
            clearable
            :aria-label="t('email.templates.searchPh')"
            class="tpl__search"
          />
          <StatusBar :items="categoryItems" :model-value="category" :label="t('email.templates.category')" @update:model-value="pickCategory" />
          <LoadingState v-if="table.loading && !table.loaded" :rows="5" />
          <ErrorState v-else-if="table.error" :error="table.error" @retry="table.load()" />
          <EmptyState v-else-if="!table.rows.length" :title="t('email.templates.listEmpty')" :description="t('email.templates.listHint')" />
          <ul v-else class="tpl__items">
            <li v-for="row in table.rows" :key="row.id">
              <button type="button" class="tpl__item" :class="{ 'tpl__item--on': row.id === currentId }" @click="select(row)">
                <span class="tpl__item-head">
                  <b>{{ row.templateName }}</b>
                  <el-tag v-if="!row.enabled" size="small" type="info">{{ t('email.accounts.disabled') }}</el-tag>
                  <span class="small muted">v{{ row.version ?? 1 }}</span>
                </span>
                <span class="small muted">{{ categoryLabel(row.category) }} · {{ row.subject }}</span>
              </button>
            </li>
          </ul>
        </div>
      </section>

      <section class="card tpl__editor">
        <div class="card-body">
          <EmptyState v-if="!draft.id && !creating" :title="t('email.templates.editorEmpty')" :description="t('email.templates.editorHint')" />
          <template v-else>
            <div class="tpl__head">
              <div>
                <h3 class="tpl__title">{{ draft.name || t('email.templates.editorNew') }}</h3>
                <p class="small muted">
                  <template v-if="draft.id">
                    {{ t('email.templates.meta', { id: draft.id, version: draft.version, date: fmtDate(draft.updatedAt) }) }}
                  </template>
                  <template v-else>{{ t('email.templates.editorNew') }}</template>
                  <span v-if="draft.usedByCampaigns.length || draft.usedByRules.length">
                    · {{ t('email.templates.usedBy', { campaigns: draft.usedByCampaigns.length, rules: draft.usedByRules.length }) }}
                  </span>
                  <span v-else-if="draft.id">· {{ t('email.templates.notUsed') }}</span>
                </p>
              </div>
              <div class="tpl__actions">
                <el-button type="primary" size="small" :loading="saving" @click="save">{{ t('email.templates.save') }}</el-button>
                <el-button size="small" :disabled="!draft.id" @click="duplicate">{{ t('email.templates.duplicate') }}</el-button>
                <el-button size="small" type="danger" plain :disabled="!draft.id" @click="remove">{{ t('email.templates.delete') }}</el-button>
              </div>
            </div>

            <el-alert v-if="conflict" type="error" show-icon :closable="false" class="tpl__alert" :title="t('email.templates.conflict')">
              <p class="small">{{ conflict }}</p>
              <el-button size="small" @click="reloadLatest">{{ t('email.templates.reload') }}</el-button>
            </el-alert>

            <div class="tpl__grid">
              <label class="tpl__field">
                <span class="tpl__label">{{ t('email.templates.name') }}</span>
                <el-input v-model="draft.name" maxlength="120" :placeholder="t('email.templates.namePh')" />
              </label>
              <label class="tpl__field">
                <span class="tpl__label">{{ t('email.templates.category') }}</span>
                <el-select v-model="draft.category">
                  <el-option v-for="o in TEMPLATE_CATEGORY_OPTIONS" :key="o.value" :value="o.value" :label="t(o.labelKey)" />
                </el-select>
              </label>
              <label class="tpl__field">
                <span class="tpl__label">{{ t('email.templates.language') }}</span>
                <el-select v-model="draft.language">
                  <el-option value="EN" :label="t('email.templates.languageEn')" />
                  <el-option value="ZH" :label="t('email.templates.languageZh')" />
                </el-select>
              </label>
              <label class="tpl__field tpl__field--check">
                <el-checkbox v-model="draft.enabled">{{ t('email.templates.enabled') }}</el-checkbox>
              </label>
            </div>

            <label class="tpl__field">
              <span class="tpl__label">{{ t('email.templates.subject') }}</span>
              <el-input v-model="draft.subject" maxlength="200" :placeholder="t('email.templates.subjectPh')" />
            </label>

            <div class="tpl__field">
              <span class="tpl__label">{{ t('email.templates.body') }}</span>
              <el-input ref="bodyRef" v-model="draft.body" type="textarea" :rows="10" :placeholder="t('email.templates.bodyPh')" />
              <div class="tpl__chips" role="group" :aria-label="t('email.templates.uses')">
                <button v-for="v in TEMPLATE_VARIABLES" :key="v" type="button" class="tpl__chip" @click="insertVar(v)">
                  &#123;&#123;{{ v }}&#125;&#125;
                </button>
              </div>
            </div>

            <div class="tpl__uses">
              <span class="tpl__label">{{ t('email.templates.uses') }}:</span>
              <el-tag v-for="v in usedVars" :key="v" size="small" :type="unknownVars.includes(v) ? 'danger' : 'info'">{{ v }}</el-tag>
              <span v-if="unknownVars.length" class="small tpl__danger">{{ t('email.templates.unknownHint') }}</span>
            </div>

            <div class="tpl__preview">
              <div class="tpl__preview-head">
                <b>{{ t('email.templates.preview') }}</b>
                <span class="small muted">{{ t('email.templates.previewHint') }}</span>
              </div>
              <div class="tpl__preview-ctl">
                <CompanySelector v-model="previewCompanyId" :placeholder="t('common.ui.company')" />
                <ContactSelector v-model="previewContactId" :company-id="previewCompanyId" :label="t('common.ui.contact')" />
              </div>
              <p class="tpl__subject">{{ preview?.subject || draft.subject || DASH }}</p>
              <pre class="tpl__body">{{ preview?.body || draft.body || DASH }}</pre>
              <p v-if="preview?.missing?.length" class="small tpl__danger">
                {{ t('email.templates.missing', { list: preview.missing.join(', ') }) }}
              </p>
              <p v-else-if="!previewCompanyId && usedVars.length" class="small muted">
                {{ t('email.templates.noCompany', { list: usedVars.join(', ') }) }}
              </p>
            </div>

            <details v-if="draft.history.length" class="tpl__history">
              <summary>{{ t('email.templates.history') }}</summary>
              <ul>
                <li v-for="(h, i) in [...draft.history].reverse()" :key="i" class="small">
                  <span class="muted">{{ fmtDateTime(h.at) }}</span> · {{ h.event }}
                  <span v-if="h.detail" class="muted">— {{ h.detail }}</span>
                </li>
              </ul>
            </details>
            <p v-if="error" class="tpl__error" role="alert">{{ error }}</p>
          </template>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Email Templates (T12; prototype `PCB_VIEWS.emailTemplates`).
 *
 * Unknown variables block the save (the API refuses them), a subject/body change bumps the version,
 * a stale version is a 409 the editor surfaces with "reload latest", and a template referenced by a
 * campaign/rule cannot be deleted — templates with send history are disabled instead so sent mail
 * stays traceable.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { Plus } from 'lucide-vue-next'
import PageHeader from '@/components/common/PageHeader.vue'
import StatusBar from '@/components/common/StatusBar.vue'
import CompanySelector from '@/components/common/CompanySelector.vue'
import ContactSelector from '@/components/common/ContactSelector.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { useTable } from '@/composables/useTable'
import { useConfirm } from '@/composables/useConfirm'
import { emailApi } from '@/api/modules/email'
import { toApiError, type ApiError } from '@/api/errors'
import { TEMPLATE_CATEGORY_OPTIONS, TEMPLATE_VARIABLES } from '@/utils/constants'
import { DASH, fmtDate, fmtDateTime } from '@/utils/format'
import type { StatusBarItem } from '@/components/common/types'
import type { EmailPreviewResult, EmailTemplateView, TemplateCategory } from '@/types'

const { t } = useI18n()
const confirm = useConfirm()

const keyword = ref('')
const category = ref('')
const saving = ref(false)
const error = ref('')
const conflict = ref('')
const bodyRef = ref<{ textarea?: HTMLTextAreaElement } | null>(null)
const previewCompanyId = ref<number | string | null>(null)
const previewContactId = ref<string | null>(null)
const preview = ref<EmailPreviewResult | null>(null)
const currentId = ref<string | null>(null)
const creating = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | null = null
let previewSeq = 0

interface Draft {
  id: string | null
  name: string
  category: TemplateCategory
  language: string
  subject: string
  body: string
  enabled: boolean
  version: number
  updatedAt: string
  history: { at: number; event: string; detail?: string }[]
  usedByCampaigns: number[]
  usedByRules: number[]
}

function blankDraft(): Draft {
  return {
    id: null,
    name: '',
    category: 'First Outreach',
    language: 'EN',
    subject: '',
    body: '',
    enabled: true,
    version: 1,
    updatedAt: new Date().toISOString(),
    history: [],
    usedByCampaigns: [],
    usedByRules: []
  }
}

const draft = reactive<Draft>(blankDraft())

const table = useTable<EmailTemplateView>(async () => {
  const page = await emailApi.listTemplates({ size: 100, keyword: keyword.value || undefined, category: category.value || undefined })
  categories.value = page.categories
  return page
})

const categories = ref<{ key: string; count: number }[]>([])

const categoryItems = computed<StatusBarItem[]>(() => [
  { value: '', label: t('email.templates.all'), count: table.total },
  ...TEMPLATE_CATEGORY_OPTIONS.map((o) => ({
    value: o.value,
    label: t(o.labelKey),
    count: categories.value.find((c) => c.key === o.value)?.count ?? 0
  }))
])

function categoryLabel(value: string): string {
  const o = TEMPLATE_CATEGORY_OPTIONS.find((x) => x.value === value)
  return o ? t(o.labelKey) : value
}

function pickCategory(value: string): void {
  category.value = value
  void table.load()
}

watch(keyword, () => {
  if (searchTimer !== null) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void table.load(), 250)
})

const usedVars = computed(() => {
  const re = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g
  const found = new Set<string>()
  for (const m of `${draft.subject}\n${draft.body}`.matchAll(re)) found.add(m[1])
  return [...found]
})

const unknownVars = computed(() => usedVars.value.filter((v) => !(TEMPLATE_VARIABLES as readonly string[]).includes(v)))

watch([() => draft.subject, () => draft.body, previewCompanyId, previewContactId], () => {
  void loadPreview()
})

async function loadPreview(): Promise<void> {
  if (!draft.subject && !draft.body) {
    preview.value = null
    return
  }
  const mine = ++previewSeq
  try {
    const res = await emailApi.previewEmail({
      subject: draft.subject,
      body: draft.body,
      companyId: previewCompanyId.value,
      contactId: previewContactId.value
    })
    if (mine === previewSeq) preview.value = res
  } catch (e: unknown) {
    if (mine === previewSeq) preview.value = null
  }
}

function fill(t: EmailTemplateView): void {
  draft.id = t.id
  draft.name = t.templateName
  draft.category = t.category
  draft.language = t.language
  draft.subject = t.subject
  draft.body = t.body
  draft.enabled = t.enabled
  draft.version = t.version ?? 1
  draft.updatedAt = t.updatedAt
  draft.history = t.history ?? []
  draft.usedByCampaigns = t.usedByCampaigns ?? []
  draft.usedByRules = t.usedByRules ?? []
}

function select(row: EmailTemplateView): void {
  currentId.value = row.id
  creating.value = false
  error.value = ''
  conflict.value = ''
  fill(row)
}

function startNew(): void {
  currentId.value = null
  creating.value = true
  error.value = ''
  conflict.value = ''
  Object.assign(draft, blankDraft())
}

function insertVar(name: string): void {
  const text = `{{${name}}}`
  const el = bodyRef.value?.textarea
  if (!el) {
    draft.body += text
    return
  }
  const start = el.selectionStart ?? draft.body.length
  const end = el.selectionEnd ?? start
  draft.body = draft.body.slice(0, start) + text + draft.body.slice(end)
}

async function save(): Promise<void> {
  if (!draft.name.trim()) return void ElMessage.warning(t('email.templates.errName'))
  if (!draft.category) return void ElMessage.warning(t('email.templates.errCategory'))
  if (!draft.subject.trim()) return void ElMessage.warning(t('email.templates.errSubject'))
  if (!draft.body.trim()) return void ElMessage.warning(t('email.templates.errBody'))
  saving.value = true
  error.value = ''
  conflict.value = ''
  try {
    const payload = {
      name: draft.name.trim(),
      category: draft.category,
      language: draft.language,
      subject: draft.subject,
      body: draft.body,
      enabled: draft.enabled
    }
    if (draft.id) {
      const res = await emailApi.updateTemplate(draft.id, { ...payload, version: draft.version })
      const changed = res.changed ?? []
      if (!changed.length) ElMessage.info(t('email.templates.noChanges'))
      else if (res.contentChanged) ElMessage.success(t('email.templates.savedVersion', { version: res.version ?? draft.version + 1 }))
      else ElMessage.success(t('email.templates.saved'))
      if (res.affectedCampaigns?.length) {
        ElMessage.info(
          t('email.templates.affected', { ids: res.affectedCampaigns.join(', '), version: res.version ?? draft.version })
        )
      }
      await refreshOne(draft.id)
    } else {
      const res = await emailApi.createTemplate(payload)
      ElMessage.success(t('email.templates.created'))
      creating.value = false
      currentId.value = res.id
      await refreshOne(res.id)
    }
    await table.load()
  } catch (e: unknown) {
    const err: ApiError = toApiError(e)
    if (err.status === 409) conflict.value = err.message
    else error.value = err.message
  } finally {
    saving.value = false
  }
}

async function refreshOne(id: string): Promise<void> {
  const full = await emailApi.getTemplate(id)
  currentId.value = id
  fill(full)
}

async function reloadLatest(): Promise<void> {
  if (draft.id) await refreshOne(draft.id)
  conflict.value = ''
  ElMessage.success(t('email.templates.saved'))
}

async function duplicate(): Promise<void> {
  if (!draft.id) return
  try {
    const res = await emailApi.duplicateTemplate(draft.id)
    await table.load()
    await refreshOne(res.id)
    ElMessage.success(t('email.templates.duplicated', { name: draft.name }))
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

async function remove(): Promise<void> {
  if (!draft.id) return
  const ok = await confirm({
    title: t('email.templates.deleteTitle', { name: draft.name }),
    message: t('email.templates.deleteDetail'),
    danger: true
  })
  if (!ok) return
  try {
    const res = await emailApi.deleteTemplate(draft.id)
    ElMessage.success(res.disabled ? t('email.templates.disabledInstead') : t('email.templates.deleted'))
    currentId.value = null
    creating.value = false
    Object.assign(draft, blankDraft())
    await table.load()
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}

void table.load()
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.tpl {
  display: grid;
  grid-template-columns: minmax(260px, 0.85fr) minmax(0, 2fr);
  gap: 16px;
  align-items: start;
}
.card {
  background: var(--pcb-card-bg);
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  overflow: hidden;
}
.card-body {
  padding: 16px 20px 20px;
}
.tpl__search {
  margin-bottom: 10px;
}
.tpl__items {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 62vh;
  overflow: auto;
}
.tpl__item {
  width: 100%;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 7px 9px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
  color: inherit;
}
.tpl__item:hover {
  background: var(--pcb-hover-bg, rgba(0, 0, 0, 0.03));
}
.tpl__item--on {
  border-color: var(--pcb-primary);
  background: var(--pcb-primary-soft, rgba(64, 128, 255, 0.08));
}
.tpl__item-head {
  display: flex;
  align-items: center;
  gap: 6px;
}
.tpl__head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.tpl__title {
  margin: 0;
  font-size: 15px;
}
.tpl__actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.tpl__alert {
  margin-bottom: 10px;
}
.tpl__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0 12px;
}
.tpl__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 10px;
  min-width: 0;
}
.tpl__field--check {
  justify-content: flex-end;
  padding-bottom: 6px;
}
.tpl__label {
  font-size: 12px;
  color: var(--pcb-text-secondary);
}
.tpl__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.tpl__chip {
  font-family: var(--pcb-font-mono, monospace);
  font-size: 11px;
  padding: 2px 7px;
  border: 1px solid var(--pcb-border);
  border-radius: 10px;
  background: var(--pcb-card-bg);
  color: var(--pcb-text-secondary);
  cursor: pointer;
}
.tpl__chip:hover {
  border-color: var(--pcb-primary);
  color: var(--pcb-primary);
}
.tpl__uses {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 4px 0 12px;
}
.tpl__preview {
  border: 1px solid var(--pcb-border);
  border-radius: var(--pcb-radius);
  padding: 10px 12px;
}
.tpl__preview-head {
  display: flex;
  gap: 8px;
  align-items: baseline;
  margin-bottom: 8px;
}
.tpl__preview-ctl {
  display: grid;
  grid-template-columns: minmax(180px, 240px) minmax(180px, 1fr);
  gap: 8px;
  margin-bottom: 10px;
}
.tpl__subject {
  font-weight: 600;
  margin: 0 0 8px;
  overflow-wrap: anywhere;
}
.tpl__body {
  margin: 0 0 8px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: inherit;
  font-size: 13px;
  max-height: 240px;
  overflow: auto;
}
.tpl__history {
  margin-top: 12px;
  font-size: 12px;
}
.tpl__history ul {
  margin: 6px 0 0;
  padding-left: 18px;
}
.tpl__danger {
  color: var(--pcb-danger);
}
.tpl__error {
  margin: 10px 0 0;
  color: var(--pcb-danger);
  font-size: 13px;
}
.small {
  font-size: 12px;
}
.muted {
  color: var(--pcb-text-secondary);
}
@media (max-width: 1100px) {
  .tpl {
    grid-template-columns: minmax(0, 1fr);
  }
  .tpl__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .tpl__grid,
  .tpl__preview-ctl {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
