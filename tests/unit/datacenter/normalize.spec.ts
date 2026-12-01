/**
 * T09: normalization rules (prototype mock-datacenter.js `normName` / `normCountry` / `normUrl` /
 * `normEmail`). Business rules verified: names are cleaned but never invented, countries map to
 * ISO codes or fail with a suggestion, URLs are SSRF-checked, invalid emails are dropped (never
 * repaired) and every formula-like value is rejected before it reaches CRM.
 */
import { describe, it, expect } from 'vitest'
import {
  isFormulaLike,
  normKey,
  normalizeCompanyName,
  normalizeCountry,
  normalizeEmail,
  normalizeFields,
  normalizeUrl
} from '@/mock/datacenter'

describe('Data Center — company name (T09)', () => {
  it('V-T09-001: trims, collapses spaces and title-cases ALL-CAPS words', () => {
    expect(normalizeCompanyName('  ACME   CIRCUITS  ')).toEqual({ value: 'Acme Circuits', legal: null })
    expect(normalizeCompanyName('Acme Circuits')).toEqual({ value: 'Acme Circuits', legal: null })
  })

  it('V-T09-002: splits the legal form out of the name', () => {
    expect(normalizeCompanyName('ACME CIRCUITS GMBH')).toEqual({ value: 'Acme Circuits', legal: 'GmbH' })
    expect(normalizeCompanyName('Vector PCB Co., Ltd')).toEqual({ value: 'Vector PCB Co', legal: 'Ltd' })
  })

  it('V-T09-003: with the rule disabled only trimming happens (no legal form split)', () => {
    expect(normalizeCompanyName('  ACME CIRCUITS GMBH ', false)).toEqual({ value: 'ACME CIRCUITS GMBH', legal: null })
  })

  it('V-T09-004: normKey drops the [DEMO] prefix, legal form and punctuation', () => {
    expect(normKey('[DEMO] Acme Circuits GmbH')).toBe('acme circuits')
    expect(normKey('Acme  Circuits, Ltd.')).toBe('acme circuits')
  })
})

describe('Data Center — country (T09)', () => {
  it('V-T09-005: maps names, aliases and ISO codes', () => {
    expect(normalizeCountry('Deutschland')).toEqual({ code: 'DE' })
    expect(normalizeCountry('germany')).toEqual({ code: 'DE' })
    expect(normalizeCountry('de')).toEqual({ code: 'DE' })
    expect(normalizeCountry('USA')).toEqual({ code: 'US' })
  })

  it('V-T09-006: an unknown value fails and only suggests — it is never corrected automatically', () => {
    const r = normalizeCountry('Germnay')
    expect(r.code).toBeUndefined()
    expect(r.error).toContain('Unrecognized country')
    expect(r.suggestion).toContain('Germany (DE)')
    expect(r.suggestion).toContain('Not applied automatically')
  })

  it('V-T09-007: a missing country fails without a suggestion', () => {
    expect(normalizeCountry('')).toEqual({ error: 'Country missing' })
  })

  it('V-T09-008: with the rule disabled only ISO codes pass', () => {
    expect(normalizeCountry('DE', false)).toEqual({ code: 'DE' })
    expect(normalizeCountry('Germany', false).code).toBeUndefined()
  })
})

describe('Data Center — URL / domain (T09)', () => {
  it('V-T09-009: adds https, lower-cases the host and strips www / path / query', () => {
    expect(normalizeUrl('WWW.Example-PCB.DE/products?a=1#x')).toEqual({ website: 'https://example-pcb.de', domain: 'example-pcb.de' })
    expect(normalizeUrl('http://example-pcb.de/')).toEqual({ website: 'https://example-pcb.de', domain: 'example-pcb.de' })
  })

  it('V-T09-010: IPs and private hosts are rejected (SSRF protection)', () => {
    expect(normalizeUrl('192.168.10.20').error).toContain('SSRF')
    expect(normalizeUrl('http://localhost/admin').error).toContain('SSRF')
  })

  it('V-T09-011: an unsupported scheme or a host without a dot is dropped with a warning', () => {
    expect(normalizeUrl('ftp://example-pcb.de').warning).toContain('Unsupported scheme')
    expect(normalizeUrl('example').warning).toContain('no valid domain')
  })

  it('V-T09-012: with the rule disabled the raw value is kept and no domain is extracted', () => {
    const r = normalizeUrl('WWW.Example-PCB.DE/x', false)
    expect(r.website).toBe('WWW.Example-PCB.DE/x')
    expect(r.domain).toBeNull()
    expect(r.warning).toContain('disabled')
  })
})

describe('Data Center — email (T09)', () => {
  it('V-T09-013: lower-cases and marks a matching domain as VALID', () => {
    expect(normalizeEmail('INFO@Example-PCB.DE', true, 'example-pcb.de')).toEqual({ email: 'info@example-pcb.de', status: 'VALID' })
  })

  it('V-T09-014: invalid addresses are dropped, never repaired', () => {
    expect(normalizeEmail('sales@example')).toEqual({ email: null, status: 'INVALID', warning: expect.stringContaining('never guessed') })
    expect(normalizeEmail('not-an-email').email).toBeNull()
  })

  it('V-T09-015: free-mail is kept but flagged, a foreign domain is a mismatch', () => {
    expect(normalizeEmail('buyer@gmail.com', true, 'example-pcb.de').status).toBe('FREEMAIL')
    expect(normalizeEmail('buyer@other-shop.de', true, 'example-pcb.de').status).toBe('DOMAIN_MISMATCH')
  })
})

describe('Data Center — formula injection + full record (T09)', () => {
  it('V-T09-016: formula-like values are detected', () => {
    expect(isFormulaLike('=HYPERLINK("http://x")')).toBe(true)
    expect(isFormulaLike('@SUM(A1)')).toBe(true)
    expect(isFormulaLike('-2+3')).toBe(false)
    expect(isFormulaLike('Acme Circuits')).toBe(false)
  })

  it('V-T09-017: a record with a formula-like cell fails with an error, so it can never be imported', () => {
    const r = normalizeFields({ companyName: '=cmd|calc', country: 'DE' })
    expect(r.status).toBe('FAILED')
    expect(r.issues).toContainEqual(expect.objectContaining({ field: 'companyName', level: 'error' }))
  })

  it('V-T09-018: a clean record is CLEANED, keeps its country and reports completeness', () => {
    const r = normalizeFields({
      companyName: 'ACME CIRCUITS GMBH',
      website: 'www.acme.example',
      email: 'info@acme.example',
      country: 'Germany',
      phone: '+49 30 1234567',
      industry: 'Electronics Manufacturing'
    })
    expect(r.status).toBe('CLEANED')
    expect(r.fields).toMatchObject({
      companyName: 'Acme Circuits',
      legalForm: 'GmbH',
      countryCode: 'DE',
      domain: 'acme.example',
      emailStatus: 'VALID',
      phone: '+49301234567'
    })
    expect(r.fields.completeness).toBeGreaterThan(0)
  })

  it('V-T09-019: an unrecognized country fails and carries the suggestion as a hint only', () => {
    const r = normalizeFields({ companyName: 'Acme Circuits', country: 'Germnay' })
    expect(r.status).toBe('FAILED')
    const issue = r.issues.find((i) => i.field === 'country')
    expect(issue?.level).toBe('error')
    expect(issue?.suggestion).toContain('Germany')
    expect(r.fields.countryCode).toBeNull()
  })
})
