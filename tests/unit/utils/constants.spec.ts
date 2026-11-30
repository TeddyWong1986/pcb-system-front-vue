import { describe, it, expect } from 'vitest'
import * as C from '@/utils/constants'
import type { EnumOption } from '@/utils/constants'
import en from '@/i18n/locales/en/common'
import zh from '@/i18n/locales/zh-CN/common'

function resolve(messages: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, seg) => {
    if (node !== null && typeof node === 'object') return (node as Record<string, unknown>)[seg]
    return undefined
  }, messages)
}

function isEnumOptionList(v: unknown): v is EnumOption<string>[] {
  return (
    Array.isArray(v) &&
    v.length > 0 &&
    v.every((o) => o !== null && typeof o === 'object' && 'value' in o && 'labelKey' in o && 'tagType' in o)
  )
}

const TONES = ['success', 'info', 'warning', 'danger', 'neutral', 'outline']

describe('utils/constants — enum metadata (T01)', () => {
  const lists = Object.entries(C).filter(([, v]) => isEnumOptionList(v)) as [string, EnumOption<string>[]][]

  it('exposes the enum option lists', () => {
    expect(lists.length).toBeGreaterThanOrEqual(24)
  })

  it('every labelKey exists in en and zh-CN; every tone is a prototype tone', () => {
    for (const [name, list] of lists) {
      for (const o of list) {
        expect(typeof resolve(en, o.labelKey), `${name}:${o.labelKey} (en)`).toBe('string')
        expect(typeof resolve(zh, o.labelKey), `${name}:${o.labelKey} (zh-CN)`).toBe('string')
        expect(TONES, `${name}:${o.value}`).toContain(o.tagType)
      }
      expect(new Set(list.map((o) => o.value)).size, `${name} has duplicate values`).toBe(list.length)
    }
    for (const col of C.PIPELINE_COLUMNS) {
      expect(typeof resolve(en, col.labelKey)).toBe('string')
      expect(typeof resolve(zh, col.labelKey)).toBe('string')
    }
    for (const s of C.SOURCE_TYPE_OPTIONS) {
      expect(typeof resolve(zh, s.labelKey)).toBe('string')
    }
  })

  it('lead status is the PRD 13-value list (no disqualified status)', () => {
    expect(C.LEAD_STATUSES).toEqual([
      'NEW', 'VERIFIED', 'QUALIFIED', 'CONTACTED', 'REPLIED', 'INTERESTED', 'QUOTATION',
      'SAMPLE', 'NEGOTIATION', 'WON', 'LOST', 'NURTURE', 'DO_NOT_CONTACT'
    ])
    const disq = C.PIPELINE_COLUMNS.find((c) => c.key === 'disqualified')
    expect(disq?.statuses).toEqual(['LOST', 'NURTURE', 'DO_NOT_CONTACT'])
    expect(C.PIPELINE_COLUMNS.find((c) => c.key === 'replied')?.target).toBeNull()
  })

  it('enum value sets match the task table', () => {
    expect(C.valuesOf(C.EMAIL_VERIFICATION_OPTIONS)).toEqual(['VALID', 'UNVERIFIED', 'INVALID', 'BOUNCED', 'UNSUBSCRIBED'])
    expect(C.MANUAL_EMAIL_STATUSES).not.toContain('BOUNCED')
    expect(C.MANUAL_EMAIL_STATUSES).not.toContain('UNSUBSCRIBED')
    expect(C.valuesOf(C.SEND_JOB_STATUS_OPTIONS)).toEqual([
      'QUEUED', 'SENDING', 'ACCEPTED', 'FAILED', 'UNKNOWN', 'BLOCKED', 'PAUSED', 'CANCELLED'
    ])
    expect(C.valuesOf(C.SMTP_STATUS_OPTIONS)).toEqual(['ACCEPTED', 'FAILED'])
    expect(C.valuesOf(C.FOLLOWUP_STATE_OPTIONS)).toEqual(['PENDING', 'PAUSED', 'COMPLETED', 'CANCELLED'])
    expect(C.valuesOf(C.RFQ_STATUS_OPTIONS)).toEqual(['NEW', 'REVIEWING', 'QUOTED', 'WON', 'LOST', 'CANCELLED'])
    expect(C.valuesOf(C.QUOTATION_STATUS_OPTIONS)).toEqual(['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED'])
    expect(C.valuesOf(C.SUPPRESSION_REASON_OPTIONS)).toEqual(['UNSUBSCRIBED', 'BOUNCED', 'INVALID', 'MANUAL'])
    expect(C.valuesOf(C.SUPPRESSION_TYPE_OPTIONS)).toEqual(['EMAIL', 'DOMAIN'])
    expect(C.valuesOf(C.INBOUND_KIND_OPTIONS)).toEqual(['REPLY', 'AUTO_REPLY', 'BOUNCE'])
    expect(C.valuesOf(C.ASSOCIATION_OPTIONS)).toEqual(['MATCHED', 'MANUAL', 'UNMATCHED'])
    expect(C.TEMPLATE_CATEGORY_OPTIONS).toHaveLength(6)
    expect(C.CURRENCIES).toEqual(['USD', 'EUR', 'GBP', 'CNY', 'JPY'])
    expect(C.USABLE_CAPABILITIES).toEqual(['CONFIGURED', 'CONNECTED', 'VERIFIED'])
  })

  it('raw-data processing status is the prototype 7-value list (PROC)', () => {
    expect(C.valuesOf(C.PROCESSING_STATUS_OPTIONS)).toEqual([
      'RAW', 'NORMALIZED', 'FAILED', 'IN_REVIEW', 'IMPORTED', 'LINKED', 'REJECTED'
    ])
    expect(C.toneOf(C.PROCESSING_STATUS_OPTIONS, 'RAW')).toBe('outline')
    expect(C.toneOf(C.PROCESSING_STATUS_OPTIONS, 'IN_REVIEW')).toBe('warning')
    expect(C.SOURCE_TYPE_OPTIONS.map((s) => s.value)).toContain('MANUAL')
  })

  it('every CRM activity type maps to a timeline category with an icon', () => {
    for (const [type, meta] of Object.entries(C.ACTIVITY_TYPE_META)) {
      expect(C.TIMELINE_CATEGORY_ICONS[meta.category], type).toBe(meta.icon)
    }
  })

  it('tones follow the prototype', () => {
    expect(C.toneOf(C.LEAD_STATUS_OPTIONS, 'REPLIED')).toBe('warning')
    expect(C.toneOf(C.SEND_JOB_STATUS_OPTIONS, 'UNKNOWN')).toBe('warning')
    expect(C.toneOf(C.SOURCE_CAPABILITY_OPTIONS, 'BLOCKED')).toBe('danger')
    expect(C.toneOf(C.CONNECTION_TEST_OPTIONS, 'NOT_TESTED')).toBe('outline')
    expect(C.toneOf(C.LEAD_STATUS_OPTIONS, null)).toBe('neutral')
    expect(C.findOption(C.LEAD_STATUS_OPTIONS, 'NOPE')).toBeUndefined()
  })

  it('derives DUE / OVERDUE / UPCOMING only for PENDING tasks (TBD-26)', () => {
    const now = new Date(2026, 10, 25, 14, 0)
    expect(C.deriveFollowupStatus('PENDING', new Date(2026, 10, 25, 23, 59), now)).toBe('DUE')
    expect(C.deriveFollowupStatus('PENDING', new Date(2026, 10, 24, 9, 0), now)).toBe('OVERDUE')
    expect(C.deriveFollowupStatus('PENDING', new Date(2026, 10, 26, 0, 0), now)).toBe('UPCOMING')
    expect(C.deriveFollowupStatus('PAUSED', new Date(2026, 10, 20), now)).toBe('PAUSED')
    expect(C.deriveFollowupStatus('COMPLETED', new Date(2026, 10, 20), now)).toBe('COMPLETED')
  })
})
