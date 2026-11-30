<template>
  <section class="pcb-card gsec" aria-labelledby="g-overlays">
    <h2 id="g-overlays" class="pcb-card-title">{{ t('common.gallery.overlays') }}</h2>

    <h3 class="gsec__h">ConfirmDialog · useConfirm</h3>
    <div class="gsec__row">
      <el-button @click="ask(false)">{{ t('common.gallery.openConfirm') }}</el-button>
      <el-button type="danger" plain @click="ask(true)">{{ t('common.gallery.openDanger') }}</el-button>
      <span class="gsec__note" aria-live="polite">{{ confirmResult }}</span>
    </div>

    <h3 class="gsec__h">DetailDrawer</h3>
    <el-button @click="drawer = true">{{ t('common.gallery.openDrawer') }}</el-button>
    <DetailDrawer v-model="drawer" title="[DEMO] Sample Electronics 01">
      <AppTimeline :items="[{ id: 1, text: '[DEMO] company added', at: Date.now() }]" />
      <template #footer>
        <el-button @click="drawer = false">{{ t('common.ui.close') }}</el-button>
      </template>
    </DetailDrawer>

    <h3 class="gsec__h">ImportDialog · ExportDialog</h3>
    <div class="gsec__row">
      <el-button @click="importOpen = true">{{ t('common.gallery.openImport') }}</el-button>
      <el-button @click="exportOpen = true">{{ t('common.gallery.openExport') }}</el-button>
    </div>
    <ImportDialog
      v-model="importOpen"
      :header-aliases="{ company: 'company_name', country: 'country_code' }"
      :template-columns="['company_name', 'website', 'country_code']"
      :template-rows="[{ company_name: '[DEMO] Template Electronics', website: 'https://template.example', country_code: 'DE' }]"
    />
    <ExportDialog v-model="exportOpen" :columns="exportColumns" :get-rows="exportRows" filename="gallery-demo.csv" />

    <h3 class="gsec__h">CompanySelector · ContactSelector</h3>
    <div class="gsec__states">
      <div class="gsec__field">
        <label :for="companyId">{{ t('common.ui.company') }}</label>
        <CompanySelector :id="companyId" v-model="company" />
        <span class="gsec__note">{{ t('common.gallery.selectedValue', { value: company ?? '—' }) }}</span>
      </div>
      <div class="gsec__field">
        <label :for="contactId">{{ t('common.ui.contact') }}</label>
        <ContactSelector :id="contactId" v-model="contact" :company-id="company" :loader="demoContacts" />
        <span class="gsec__note">{{ t('common.gallery.selectedValue', { value: contact ?? '—' }) }}</span>
      </div>
      <div class="gsec__field">
        <label :for="contactId2">{{ t('common.ui.contact') }} · API</label>
        <ContactSelector :id="contactId2" v-model="contact2" :company-id="company" />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfirm } from '@/composables/useConfirm'
import AppTimeline from '@/components/common/AppTimeline.vue'
import CompanySelector from '@/components/common/CompanySelector.vue'
import ContactSelector from '@/components/common/ContactSelector.vue'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import ExportDialog from '@/components/common/ExportDialog.vue'
import ImportDialog from '@/components/common/ImportDialog.vue'
import type { ContactOption, ExportColumn } from '@/components/common/types'

const { t } = useI18n()
const confirm = useConfirm()
const companyId = useId()
const contactId = useId()
const contactId2 = useId()

const confirmResult = ref('')
async function ask(danger: boolean): Promise<void> {
  const ok = await confirm({
    title: danger ? t('common.gallery.openDanger') : t('common.ui.confirmTitle'),
    message: '[DEMO] Archive “Sample Electronics 01”?',
    detail: danger ? '[DEMO] History is kept; the company can be restored.' : undefined,
    confirmText: danger ? t('common.ui.confirm') : undefined,
    danger
  })
  confirmResult.value = t('common.gallery.confirmResult', { result: String(ok) })
}

const drawer = ref(false)
const importOpen = ref(false)
const exportOpen = ref(false)

const exportColumns = computed<ExportColumn[]>(() => [
  { key: 'name', label: t('menu.page.companies') },
  { key: 'note', label: t('common.gallery.sample') }
])
function exportRows(): Promise<{ name: string; note: string }[]> {
  return Promise.resolve([
    { name: '[DEMO] Sample Electronics 01', note: '=1+1' },
    { name: '[DEMO] Sample Electronics 02', note: 'plain' }
  ])
}

const company = ref<number | null>(null)
const contact = ref<number | null>(null)
const contact2 = ref<number | null>(null)

function demoContacts(id: number): Promise<ContactOption[]> {
  return new Promise((resolve) =>
    setTimeout(
      () =>
        resolve([
          { id: id * 10 + 1, name: '[DEMO] Anna Buyer', email: 'anna@demo.example' },
          { id: id * 10 + 2, name: '[DEMO] Ben Engineer', email: null },
          { id: id * 10 + 3, name: '[DEMO] Carla Former', email: 'carla@demo.example', disabledReason: 'UNSUBSCRIBED' }
        ]),
      300
    )
  )
}
</script>

<style scoped src="./gallery.css"></style>
