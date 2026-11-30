import { describe, it, expect } from 'vitest'
import {
  applyAliases,
  buildTemplateCsv,
  detectDelimiter,
  isFormulaLike,
  looksLikeNonUtf8,
  normalizeHeader,
  parseCsv,
  precheckCsv
} from '@/utils/csv'

const REQ = { requiredColumns: ['company_name', 'website', 'country_code'], maxRows: 1000 }

describe('utils/csv — parser (T05)', () => {
  it('strips a UTF-8 BOM and normalises headers', () => {
    const p = parseCsv('\uFEFFCompany Name,Web-Site,country_code\r\nA,https://a.example,DE\r\n')
    expect(p.headers).toEqual(['company_name', 'web_site', 'country_code'])
    expect(p.rows).toEqual([{ company_name: 'A', web_site: 'https://a.example', country_code: 'DE' }])
    expect(normalizeHeader('  Country  Code ')).toBe('country_code')
  })

  it('detects ";" and TAB delimiters (Excel DE / FR exports)', () => {
    expect(detectDelimiter('a;b;c')).toBe(';')
    expect(detectDelimiter('a\tb\tc')).toBe('\t')
    expect(detectDelimiter('a,b;c,d')).toBe(',')
    const p = parseCsv('company_name;website;country_code\nMüller GmbH;https://m.example;DE')
    expect(p.delimiter).toBe(';')
    expect(p.rows[0].company_name).toBe('Müller GmbH')
  })

  it('handles quoted fields with delimiters, escaped quotes and line breaks', () => {
    const p = parseCsv('name,note\n"Acme, Inc.","line 1\nline 2 ""quoted"""\n')
    expect(p.rows).toEqual([{ name: 'Acme, Inc.', note: 'line 1\nline 2 "quoted"' }])
  })

  it('skips blank lines and fills missing trailing cells with ""', () => {
    const p = parseCsv('a,b,c\n\n1,2\n   \n')
    expect(p.rows).toEqual([{ a: '1', b: '2', c: '' }])
  })

  it('maps column aliases (case / spacing insensitive)', () => {
    const p = applyAliases(parseCsv('Company,Country\nX,DE'), { company: 'company_name', COUNTRY: 'Country Code' })
    expect(p.headers).toEqual(['company_name', 'country_code'])
    expect(p.rows[0]).toEqual({ company_name: 'X', country_code: 'DE' })
  })
})

describe('utils/csv — pre-check (T05)', () => {
  it('flags non-UTF-8 text (replacement character)', () => {
    expect(looksLikeNonUtf8('M\uFFFDller')).toBe(true)
    expect(looksLikeNonUtf8('Müller')).toBe(false)
    expect(precheckCsv('company_name\nM\uFFFDller', REQ)).toEqual({ code: 'notUtf8' })
  })

  it('reports missing required columns with what was found', () => {
    expect(precheckCsv('company_name,city\nA,Berlin', REQ)).toEqual({
      code: 'missingColumns',
      missing: ['website', 'country_code'],
      found: ['company_name', 'city']
    })
  })

  it('rejects a header-only file and too many rows', () => {
    expect(precheckCsv('company_name,website,country_code\n', REQ)).toEqual({ code: 'noRows' })
    const text = 'company_name,website,country_code\n' + 'A,https://a.example,DE\n'.repeat(3)
    expect(precheckCsv(text, { ...REQ, maxRows: 2 })).toEqual({ code: 'tooManyRows', rows: 3, limit: 2 })
  })

  it('accepts a valid file, applies aliases and counts formula-like rows', () => {
    const res = precheckCsv('Company;Website;Country\nA;=HYPERLINK("x");DE\nB;https://b.example;FR', {
      ...REQ,
      headerAliases: { company: 'company_name', country: 'country_code' }
    })
    expect(res.code).toBe('ok')
    if (res.code !== 'ok') return
    expect(res.delimiterLabel).toBe(';')
    expect(res.parsed.rows).toHaveLength(2)
    expect(res.formulaRows).toBe(1)
  })

  it('formula heuristic follows the prototype (negative numbers are not formulas)', () => {
    expect(isFormulaLike('=1+1')).toBe(true)
    expect(isFormulaLike('@SUM(A1)')).toBe(true)
    expect(isFormulaLike('+cmd')).toBe(true)
    expect(isFormulaLike('-12.5')).toBe(false)
    expect(isFormulaLike('plain')).toBe(false)
  })

  it('builds the import template with a BOM and the guard applied', () => {
    const csv = buildTemplateCsv(['company_name', 'note'], [{ company_name: '[DEMO] A', note: '=1' }])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('"company_name","note"')
    expect(csv).toContain('"\'=1"')
  })
})
