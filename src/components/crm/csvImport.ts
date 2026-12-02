/**
 * CSV import configuration of the T11 pages (prototype `UI.importDialog` options + the payload the
 * preview / import endpoints expect). Kept together so Contacts and Trade Records share the same
 * header aliases and template, and the two views stay small.
 */
import type { ImportContext } from '@/components/common/types'
import type { ContactImportPayload, TradeImportPayload } from '@/types'

export const CONTACT_IMPORT_REQUIRED = ['company_domain', 'full_name']
export const CONTACT_IMPORT_COLUMNS = ['company_domain', 'full_name', 'first_name', 'last_name', 'job_title', 'department', 'email', 'phone']
export const CONTACT_IMPORT_ALIASES: Record<string, string> = {
  name: 'full_name',
  fullname: 'full_name',
  domain: 'company_domain',
  website: 'company_domain',
  company_website: 'company_domain',
  title: 'job_title',
  position: 'job_title',
  mail: 'email',
  e_mail: 'email'
}
export const CONTACT_IMPORT_TEMPLATE = [
  {
    company_domain: 'demo01.example',
    full_name: '[DEMO] Example Buyer',
    first_name: '',
    last_name: '',
    job_title: 'Purchasing Manager',
    department: 'Purchasing',
    email: 'purchasing@demo01.example',
    phone: ''
  }
]

export const TRADE_IMPORT_REQUIRED = ['importer', 'hs_code', 'shipment_date']
export const TRADE_IMPORT_COLUMNS = [
  'record_id',
  'importer',
  'importer_domain',
  'exporter',
  'hs_code',
  'product_description',
  'shipment_date',
  'quantity',
  'quantity_unit',
  'trade_value',
  'currency',
  'origin_country',
  'destination_country'
]
export const TRADE_IMPORT_ALIASES: Record<string, string> = {
  buyer: 'importer',
  supplier: 'exporter',
  hs: 'hs_code',
  date: 'shipment_date',
  product: 'product_description',
  description: 'product_description',
  value: 'trade_value',
  importer_website: 'importer_domain'
}
export const TRADE_IMPORT_TEMPLATE = [
  {
    record_id: 'V-0001',
    importer: '[DEMO] Example Circuits GmbH',
    importer_domain: 'example-circuits.example',
    exporter: '[DEMO] Example PCB Co., Ltd',
    hs_code: '853400',
    product_description: 'Printed circuit boards, multilayer',
    shipment_date: '2026-10-15',
    quantity: '5000',
    quantity_unit: 'PCS',
    trade_value: '12500',
    currency: 'USD',
    origin_country: 'CN',
    destination_country: 'DE'
  }
]

function base(ctx: ImportContext) {
  return {
    fileName: ctx.fileName,
    headers: ctx.headers,
    rows: ctx.rows,
    delimiter: ctx.delimiter,
    source: ctx.source,
    license: ctx.license,
    idempotencyKey: ctx.key
  }
}

export const contactImportPayload = (ctx: ImportContext): ContactImportPayload => base(ctx)
export const tradeImportPayload = (ctx: ImportContext): TradeImportPayload => base(ctx)
