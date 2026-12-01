/**
 * Company import (T09; prototype `PCB_SHARED.openCompanyImport`, UI-COMPONENTS Phase 4 `CompanyImport`).
 * Shared by the Raw Data header, Import History and — later — the Companies page.
 *
 * Flow: source + licence basis (required, DATA-SOURCE §10) → client pre-check (utils/csv) →
 * server preview `POST /companies/import-preview` → confirm → `POST /companies/batch-import` with an
 * idempotency key → toast with created / duplicate / failed counts → Import History.
 * Preview only: nothing is written before the confirmation (TBD-24 partial-failure policy).
 */
import { ref, shallowRef, type Ref, type ShallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { dataCenterApi } from '@/api/modules/datacenter'
import { errMsg, idem } from '@/components/leadgen/helpers'
import type { ImportContext, ImportPreview } from '@/components/common/types'
import type { ImportPreviewResult } from '@/types'

/** Columns of the import template and the required set (prototype `TPL_COLS`). */
export const IMPORT_COLUMNS = ['company_name', 'website', 'country_code', 'email', 'phone', 'industry', 'company_type']
export const IMPORT_REQUIRED_COLUMNS = ['company_name', 'country_code']
export const IMPORT_ALIASES: Record<string, string> = {
  country: 'country_code',
  name: 'company_name',
  company: 'company_name',
  url: 'website',
  domain: 'website',
  type: 'company_type'
}
export const IMPORT_TEMPLATE_NAME = 'company-import-template.csv'
export const IMPORT_TEMPLATE_ROWS: Record<string, string>[] = [
  {
    company_name: '[DEMO] Example Circuits GmbH',
    website: 'https://example-circuits.example',
    country_code: 'DE',
    email: 'info@example-circuits.example',
    phone: '',
    industry: 'Electronics Manufacturing',
    company_type: 'PCB Manufacturer'
  }
]

export interface CompanyImport {
  /** Dialog visibility (v-model on ImportDialog). */
  open: Ref<boolean>
  /** Latest server preview, rendered next to the dialog. */
  preview: ShallowRef<ImportPreviewResult | null>
  onPreview(ctx: ImportContext): Promise<ImportPreview>
  onConfirm(ctx: ImportContext): Promise<boolean>
}

export function useCompanyImport(): CompanyImport {
  const { t } = useI18n()
  const router = useRouter()
  const open = ref(false)
  const preview = shallowRef<ImportPreviewResult | null>(null)
  let key = ''

  async function onPreview(ctx: ImportContext): Promise<ImportPreview> {
    key = ctx.key
    const result = await dataCenterApi.previewCompanyImport({
      fileName: ctx.fileName,
      headers: ctx.headers,
      rows: ctx.rows,
      delimiter: ctx.delimiter,
      source: ctx.source,
      license: ctx.license,
      idempotencyKey: ctx.key
    })
    preview.value = result
    const c = result.counts
    const total = c.create + c.link + c.review
    return {
      canImport: total > 0,
      message: t('datacenter.importer.rows', { count: result.rows }),
      tone: total > 0 ? 'success' : 'warning'
    }
  }

  async function onConfirm(ctx: ImportContext): Promise<boolean> {
    try {
      const batch = await dataCenterApi.importCompanies({
        fileName: ctx.fileName,
        headers: ctx.headers,
        rows: ctx.rows,
        delimiter: ctx.delimiter,
        source: ctx.source,
        license: ctx.license,
        idempotencyKey: key || ctx.key || idem()
      })
      void ElMessage({
        type: batch.failed ? 'warning' : 'success',
        message: t('datacenter.importer.done', { id: batch.id, success: batch.success, duplicates: batch.duplicates, failed: batch.failed })
      })
      open.value = false
      preview.value = null
      await router.push(`/data-center/imports?batch=${batch.id}`)
      return true
    } catch (e) {
      void ElMessage.error(errMsg(e))
      return false
    }
  }

  return { open, preview, onPreview, onConfirm }
}
