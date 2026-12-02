<template>
  <div class="crm-tab">
    <div class="crm-tab__bar">
      <span class="small muted">{{ t('crm.contacts.summary', { n: table.total }) }}</span>
      <span class="crm-tab__sp" />
      <el-button v-if="!company.archived" type="primary" size="small" @click="openCreate">
        <Plus :size="14" aria-hidden="true" /> {{ t('crm.contacts.add') }}
      </el-button>
      <el-button size="small" @click="openAll">{{ t('crm.contacts.openAll') }}</el-button>
    </div>

    <DataTable
      :table="table"
      :columns="columns"
      :caption="t('crm.enum.tab.contacts')"
      :empty-text="t('crm.contacts.emptyTitle')"
      :empty-hint="t('crm.contacts.emptyDesc')"
      row-key="id"
    >
      <template #cell-fullName="{ row }">
        <b>{{ row.fullName }}</b>
        <div class="small muted">{{ row.department ?? '—' }} · {{ row.sourceLabel }}</div>
      </template>
      <template #cell-email="{ row }">
        <template v-if="row.email">
          <span class="mono">{{ row.email }}</span>
          <span v-if="row.crossCompanyEmail.length" :title="t('crm.contacts.sharedTitle', { ids: row.crossCompanyEmail.join(', #') })">
            <StatusTag value="SHARED" :label="t('crm.contacts.shared')" tone="warning" />
          </span>
        </template>
        <span v-else class="muted">—</span>
      </template>
      <template #cell-linkedinUrl="{ row }">
        <a v-if="row.linkedinUrl" class="link small" :href="row.linkedinUrl" target="_blank" rel="noopener noreferrer">
          {{ t('crm.contacts.profile') }}
        </a>
        <span v-else class="muted">—</span>
      </template>
      <template #cell-emailStatus="{ row }">
        <StatusTag :value="row.emailStatus" :options="EMAIL_VERIFICATION_OPTIONS" />
      </template>
      <template #cell-contactability="{ row }">
        <span :title="row.contactability.reason">
          <StatusTag
            :value="row.contactability.state"
            :label="t(`crm.enum.contactability.${row.contactability.state}`)"
            :tone="CONTACTABILITY_TONE[row.contactability.state]"
          />
        </span>
      </template>
      <template #cell-actions="{ row }">
        <div class="acts">
          <template v-if="!company.archived">
            <el-button link size="small" @click="openEdit(row)">{{ t('crm.common.edit') }}</el-button>
            <el-button link size="small" type="danger" @click="askArchive(row)">{{ t('crm.common.archive') }}</el-button>
          </template>
          <span v-else class="small muted">{{ t('crm.common.readOnly') }}</span>
        </div>
      </template>
    </DataTable>

    <ContactFormDialog
      v-model="formOpen"
      :company-id="company.id"
      :company-name="company.companyName"
      :contact="editing"
      @saved="afterSave"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * Contacts tab of the company detail (T10; prototype `PANE.contacts`).
 * Contactability is computed by the backend and only displayed here; emails are never generated.
 * Archived companies are read-only (no add / edit / archive).
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus } from 'lucide-vue-next'
import DataTable from '@/components/common/DataTable.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import ContactFormDialog from './ContactFormDialog.vue'
import { CONTACTABILITY_TONE } from './shared'
import { useTable } from '@/composables/useTable'
import { useConfirm } from '@/composables/useConfirm'
import { companiesApi } from '@/api/modules/companies'
import { contactsApi } from '@/api/modules/contacts'
import { toApiError } from '@/api/errors'
import { EMAIL_VERIFICATION_OPTIONS } from '@/utils/constants'
import type { TableColumn } from '@/components/common/types'
import type { CompanyDetail, ContactRow } from '@/types'

const props = defineProps<{ company: CompanyDetail }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const router = useRouter()
const confirm = useConfirm()

const table = useTable<ContactRow>((query) => companiesApi.listContacts(props.company.id, query), { size: 10 })

const columns = computed<TableColumn[]>(() => [
  { key: 'fullName', label: t('crm.contacts.colName'), sortable: true },
  { key: 'jobTitle', label: t('crm.contacts.colJobTitle') },
  { key: 'email', label: t('crm.contacts.colEmail') },
  { key: 'phone', label: t('crm.contacts.colPhone'), nowrap: true },
  { key: 'linkedinUrl', label: t('crm.contacts.colLinkedin'), nowrap: true },
  { key: 'emailStatus', label: t('crm.contacts.colEmailStatus'), nowrap: true },
  { key: 'contactability', label: t('crm.contacts.colContactability'), nowrap: true },
  { key: 'actions', label: t('crm.contacts.colActions'), align: 'right' }
])

const formOpen = ref(false)
const editing = ref<ContactRow | null>(null)

function openCreate(): void {
  editing.value = null
  formOpen.value = true
}
function openEdit(row: ContactRow): void {
  editing.value = row
  formOpen.value = true
}
function openAll(): void {
  void router.push(`/crm/contacts?companyId=${props.company.id}`)
}
function afterSave(): void {
  void table.reload({ silent: true })
  emit('changed')
}

async function askArchive(row: ContactRow): Promise<void> {
  const okToArchive = await confirm({
    title: t('crm.contacts.archiveTitle'),
    message: t('crm.contacts.archiveMessage', { name: row.fullName }),
    detail: t('crm.contacts.archiveDetail'),
    danger: true,
    confirmText: t('crm.contacts.archiveConfirm')
  })
  if (!okToArchive) return
  try {
    await contactsApi.archive(row.id)
    ElMessage.success(t('crm.contacts.archived', { name: row.fullName }))
    await table.reload({ silent: true })
    emit('changed')
  } catch (e: unknown) {
    ElMessage.error(toApiError(e).message)
  }
}
</script>

<style scoped>
.acts {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 6px;
  justify-content: flex-end;
}
.acts :deep(.el-button + .el-button) {
  margin-left: 0;
}
</style>
