<template>
  <section class="page">
    <header class="page__head">
      <div>
        <h1 class="page__title">{{ t('followup.rules.title') }}</h1>
        <p class="page__sub">{{ t('followup.rules.subtitle') }}</p>
      </div>
      <div class="page__btns">
        <el-button type="primary" :disabled="rules.length >= 12" :title="rules.length >= 12 ? t('followup.rules.maxSteps') : undefined" @click="openAdd">
          <Plus :size="15" aria-hidden="true" class="btn-icon" />{{ t('followup.rules.addStep') }}
        </el-button>
      </div>
    </header>

    <el-alert type="warning" :closable="false" show-icon :title="t('followup.rules.warn')" class="page__alert" />

    <p v-if="meta" class="rules__meta">
      <strong>{{ t('followup.rules.versionLabel', { v: meta.version, at: fmtDate(meta.updatedAt) }) }}</strong>
      <span class="rules__overview">{{ t('followup.rules.planOverview', { steps: overview }) }}</span>
    </p>

    <DataTable :table="table" :columns="columns" :caption="t('followup.rules.title')" :empty-text="t('common.ui.noData')">
      <template #cell-order="{ row }">{{ row.order }}</template>
      <template #cell-name="{ row }">
        <template v-if="editingId === row.id">
          <el-input v-model="draft.name" size="small" :aria-label="t('followup.rules.name')" maxlength="80" />
        </template>
        <template v-else>
          {{ row.name }}
          <div v-if="row.kind === 'TASK'" class="cellsub">{{ t('followup.rules.manualTask') }}</div>
        </template>
      </template>
      <template #cell-delayDays="{ row }">
        <template v-if="editingId === row.id">
          <el-input-number v-model="draft.delayDays" size="small" :min="0" :max="365" :aria-label="t('followup.rules.delayDays')" />
        </template>
        <template v-else>
          <span class="rules__day" :class="{ 'rules__day--zero': row.delayDays === 0 }">{{ t('followup.rules.day', { n: row.delayDays }) }}</span>
        </template>
      </template>
      <template #cell-kind="{ row }">
        <StatusTag :value="row.kind" :options="FOLLOWUP_KIND_OPTIONS" />
      </template>
      <template #cell-templateName="{ row }">
        <template v-if="editingId === row.id && row.kind === 'EMAIL'">
          <el-select v-model="draft.templateId" size="small" :aria-label="t('followup.rules.template')" class="w-full">
            <el-option v-for="tpl in templates" :key="tpl.id" :value="tpl.id" :label="tpl.name" :disabled="!tplEnabled(tpl.id)">
              {{ tpl.name }}{{ tplEnabled(tpl.id) ? '' : ` (${t('followup.rules.templateDisabled')})` }}
            </el-option>
          </el-select>
        </template>
        <template v-else>
          {{ row.templateName ?? t('followup.rules.noTemplate') }}
          <div v-if="row.templateId && row.templateEnabled === false" class="cellsub cellsub--warn">{{ t('followup.rules.templateDisabled') }}</div>
        </template>
      </template>
      <template #cell-enabled="{ row }">
        <el-checkbox v-if="editingId === row.id" v-model="draft.enabled" :aria-label="t('followup.rules.colEnabled')" />
        <el-checkbox v-else :model-value="row.enabled" :aria-label="t('followup.rules.colEnabled')" @change="(v: unknown) => toggleEnabled(row, v === true)" />
      </template>
      <template #cell-openTasks="{ row }">{{ row.openTasks }}</template>
      <template #cell-completedTasks="{ row }">{{ row.completedTasks }}</template>
      <template #cell-actions="{ row }">
        <template v-if="editingId === row.id">
          <el-button size="small" type="primary" :loading="busy" @click="saveRow(row)">{{ t('followup.rules.save') }}</el-button>
          <el-button size="small" @click="editingId = null">{{ t('common.ui.cancel') }}</el-button>
        </template>
        <template v-else>
          <el-button size="small" @click="startEdit(row)">{{ t('followup.rules.edit') }}</el-button>
          <el-button v-if="row.delayDays !== 0" size="small" type="danger" @click="removeRow(row)">{{ t('followup.rules.delete') }}</el-button>
        </template>
      </template>
    </DataTable>

    <section class="rules__stop" :aria-label="t('followup.rules.stopTitle')">
      <h2 class="rules__h">{{ t('followup.rules.stopTitle') }}</h2>
      <table class="stoptable">
        <thead>
          <tr>
            <th scope="col">{{ t('followup.rules.stopCondition') }}</th>
            <th scope="col">{{ t('followup.rules.stopEffect') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="sc in stopConditions" :key="sc.condition">
            <td>{{ sc.condition }}</td>
            <td>{{ sc.effect }}<span v-if="sc.tbd" class="cellsub"> ({{ sc.tbd }})</span></td>
          </tr>
        </tbody>
      </table>
    </section>

    <section v-if="meta && meta.history.length" class="rules__stop" :aria-label="t('followup.rules.planHistory')">
      <h2 class="rules__h">{{ t('followup.rules.planHistory') }}</h2>
      <AppTimeline :items="planHistory" />
    </section>

    <el-dialog v-model="addOpen" :title="t('followup.rules.addTitle')" width="min(520px, calc(100vw - 32px))" append-to-body>
      <el-form label-position="top" @submit.prevent="submitAdd">
        <el-form-item :label="t('followup.rules.name')" required>
          <el-input v-model="addForm.name" maxlength="80" />
        </el-form-item>
        <el-form-item :label="t('followup.rules.delayDays')" required>
          <el-input-number v-model="addForm.delayDays" :min="0" :max="365" />
        </el-form-item>
        <el-form-item :label="t('followup.rules.kind')" required>
          <el-radio-group v-model="addForm.kind">
            <el-radio value="EMAIL">{{ t('followup.rules.kindEmail') }}</el-radio>
            <el-radio value="TASK">{{ t('followup.rules.manualTask') }}</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="addForm.kind === 'EMAIL'" :label="t('followup.rules.template')" required>
          <el-select v-model="addForm.templateId" class="w-full">
            <el-option v-for="tpl in templates" :key="tpl.id" :value="tpl.id" :label="tpl.name" :disabled="!tplEnabled(tpl.id)" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addOpen = false">{{ t('common.ui.cancel') }}</el-button>
        <el-button type="primary" :loading="busy" @click="submitAdd">{{ t('followup.rules.save') }}</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
/**
 * Follow-up Plan (T14; prototype pages-followup.js `rules`): inline-editable steps (Day 0 cannot
 * move or be deleted — disable instead), enabled checkbox, open/completed counters, stop-condition
 * matrix and the plan-change timeline. Version conflicts (another tab saved first) show 409 text.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import { Plus } from 'lucide-vue-next'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import AppTimeline from '@/components/common/AppTimeline.vue'
import { useTable } from '@/composables/useTable'
import { followupApi } from '@/api/modules/followup'
import { toApiError } from '@/api/errors'
import { fmtDate } from '@/utils/format'
import { FOLLOWUP_KIND_OPTIONS } from '@/utils/constants'
import type { FollowupRule, FollowupStopCondition } from '@/types'
import type { TableColumn, TimelineItem } from '@/components/common/types'

const { t } = useI18n()

const table = useTable<FollowupRule>(async (): Promise<{ records: FollowupRule[]; total: number; page: number; size: number }> => {
  await load()
  return { records: rules.value, total: rules.value.length, page: 1, size: rules.value.length || 1 }
})

const rules = ref<FollowupRule[]>([])
const stopConditions = ref<FollowupStopCondition[]>([])
const templates = ref<{ id: number; name: string; category: string; version: number }[]>([])
const meta = ref<{ version: number; updatedAt: string | null; history: { at: string | null; event: string; detail: string | null }[] } | null>(null)
const editingId = ref<string | null>(null)
const addOpen = ref(false)
const busy = ref(false)
const draft = ref({ name: '', delayDays: 0, templateId: 0, enabled: true })
const addForm = ref({ name: '', delayDays: 3, kind: 'EMAIL', templateId: 0 })

const columns = computed<TableColumn[]>(() => [
  { key: 'order', label: t('followup.rules.colOrder'), width: '44px' },
  { key: 'name', label: t('followup.rules.colName') },
  { key: 'delayDays', label: t('followup.rules.colDelay'), width: '120px', sortable: true },
  { key: 'kind', label: t('followup.rules.colKind'), width: '90px' },
  { key: 'templateName', label: t('followup.rules.colTemplate') },
  { key: 'enabled', label: t('followup.rules.colEnabled'), width: '90px', align: 'center' },
  { key: 'openTasks', label: t('followup.rules.colOpen'), width: '100px', align: 'center' },
  { key: 'completedTasks', label: t('followup.rules.colDone'), width: '100px', align: 'center' },
  { key: 'actions', label: t('followup.rules.colActions'), width: '180px' }
])

const overview = computed(() => rules.value.map((r) => `D${r.delayDays}`).join(' → '))
const enabledTemplateIds = computed(() => new Set(templates.value.filter((x) => x.version > 0).map((x) => x.id)))

const planHistory = computed<TimelineItem[]>(() =>
  (meta.value?.history ?? []).map((h) => ({
    text: h.event,
    at: h.at ?? '',
    meta: h.detail ?? undefined,
    tone: 'info'
  }))
)

function tplEnabled(id: number): boolean {
  return enabledTemplateIds.value.has(id)
}

async function load(): Promise<void> {
  const res = await followupApi.listRules()
  rules.value = res.records
  stopConditions.value = res.stopConditions
  templates.value = res.templates
  meta.value = { version: res.version, updatedAt: res.updatedAt, history: res.history }
}

function startEdit(row: FollowupRule): void {
  editingId.value = row.id
  draft.value = { name: row.name, delayDays: row.delayDays, templateId: row.templateId ?? 0, enabled: row.enabled }
}

async function saveRow(row: FollowupRule): Promise<void> {
  const d = draft.value
  if (!d.name.trim()) {
    ElMessage.error(t('followup.rules.errName'))
    return
  }
  if (!Number.isInteger(d.delayDays) || d.delayDays < 0 || d.delayDays > 365) {
    ElMessage.error(t('followup.rules.errDelay'))
    return
  }
  if (row.kind === 'EMAIL' && (!d.templateId || !tplEnabled(d.templateId))) {
    ElMessage.error(t('followup.rules.errTemplate'))
    return
  }
  if (row.delayDays === 0 && d.delayDays !== 0) {
    ElMessage.error(t('followup.rules.errMoveDay0'))
    return
  }
  busy.value = true
  try {
    const res = await followupApi.updateRule(row.id, {
      name: d.name.trim(),
      delayDays: d.delayDays,
      kind: row.kind,
      templateId: row.kind === 'EMAIL' ? d.templateId : null,
      enabled: d.enabled,
      version: meta.value?.version ?? 1
    })
    applyRules(res)
    ElMessage.success(t('followup.rules.saved', { v: res.version }))
    editingId.value = null
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}

async function toggleEnabled(row: FollowupRule, enabled: boolean): Promise<void> {
  busy.value = true
  try {
    const res = await followupApi.updateRule(row.id, {
      name: row.name,
      delayDays: row.delayDays,
      kind: row.kind,
      templateId: row.templateId,
      enabled,
      version: meta.value?.version ?? 1
    })
    applyRules(res)
    ElMessage.success(t('followup.rules.saved', { v: res.version }))
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}

async function removeRow(row: FollowupRule): Promise<void> {
  const { confirmDialog } = await import('@/composables/useConfirm')
  const okGo = await confirmDialog({
    title: t('followup.rules.delete'),
    message: t('followup.rules.deleteConfirm', { name: row.name }),
    detail: t('followup.rules.deleteDetail'),
    danger: true,
    confirmText: t('followup.rules.delete')
  })
  if (!okGo) return
  busy.value = true
  try {
    const res = await followupApi.deleteRule(row.id)
    applyRules(res)
    if (res.disabled) ElMessage.warning(t('followup.rules.disabled'))
    else ElMessage.success(t('followup.rules.deleted'))
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}

function openAdd(): void {
  addForm.value = { name: '', delayDays: 3, kind: 'EMAIL', templateId: templates.value[0]?.id ?? 0 }
  addOpen.value = true
}

async function submitAdd(): Promise<void> {
  const f = addForm.value
  if (!f.name.trim()) {
    ElMessage.error(t('followup.rules.errName'))
    return
  }
  if (!Number.isInteger(f.delayDays) || f.delayDays < 0 || f.delayDays > 365) {
    ElMessage.error(t('followup.rules.errDelay'))
    return
  }
  if (rules.value.length >= 12) {
    ElMessage.error(t('followup.rules.maxSteps'))
    return
  }
  if (rules.value.some((r) => r.delayDays === f.delayDays)) {
    ElMessage.error(t('followup.rules.duplicateDay'))
    return
  }
  if (f.kind === 'EMAIL' && (!f.templateId || !tplEnabled(f.templateId))) {
    ElMessage.error(t('followup.rules.errTemplate'))
    return
  }
  busy.value = true
  try {
    const res = await followupApi.createRules({
      steps: [
        {
          name: f.name.trim(),
          delayDays: f.delayDays,
          kind: f.kind,
          templateId: f.kind === 'EMAIL' ? f.templateId : null,
          enabled: true
        }
      ]
    })
    applyRules(res)
    ElMessage.success(t('followup.rules.saved', { v: res.version }))
    addOpen.value = false
  } catch (e) {
    ElMessage.error(toApiError(e).message)
  } finally {
    busy.value = false
  }
}

function applyRules(res: { records: FollowupRule[]; version: number; updatedAt: string | null; history: { at: string | null; event: string; detail: string | null }[] }): void {
  rules.value = res.records
  meta.value = { version: res.version, updatedAt: res.updatedAt, history: res.history }
  void table.reload({ silent: true })
}

onMounted(() => {
  void load()
})
</script>

<style scoped>
.rules__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: baseline;
  margin: 0 0 10px;
}
.rules__overview {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.rules__day {
  font-weight: 600;
}
.rules__day--zero {
  color: var(--el-color-primary);
}
.rules__h {
  font-size: 15px;
  margin: 18px 0 8px;
}
.rules__stop {
  max-width: 760px;
}
.cellsub {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.cellsub--warn {
  color: var(--el-color-warning);
}
.stoptable {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.stoptable th,
.stoptable td {
  border: 1px solid var(--el-border-color-lighter);
  padding: 6px 10px;
  text-align: left;
}
.stoptable th {
  background: var(--el-fill-color-light);
}
</style>
