/**
 * Data Center demo seed (T09; port of the prototype mock-datacenter.js seed block).
 *
 * Runs after the core + leadgen seeds:
 *   1. two CRM-internal duplicate pairs (existing demo companies are renamed, no new company)
 *   2. a scheduled CRM scan → review cases
 *   3. an earlier cleaning run on ~55 % of the search raw records
 *   4. IMP-0001 (messy CSV, partial success) · IMP-0002 (Global Search import)
 *      IMP-0003 (in-file duplicate) · IMP-0004 (rejected: not UTF-8)
 *
 * Every value is demo data: `[DEMO]` names and RFC 2606 `*.example` domains.
 */
import type { MockData } from '../types'
import { DAY } from '../util'
import {
  RULES_DEFAULT,
  decorateAll,
  decorateCompany,
  hrand,
  importFile,
  importRaw,
  newBatch,
  normalizeRaw,
  rawById,
  scanCompanies
} from '../datacenter'

export function seedDatacenter(data: MockData, now: number = Date.now()): void {
  data.companies.forEach(decorateCompany)
  decorateAll(data)

  // Two CRM-internal duplicate pairs (renames existing demo records — no new companies).
  const de = data.companies.filter((c) => c.countryCode === 'DE')
  const us = data.companies.filter((c) => c.countryCode === 'US')
  if (de.length > 3) {
    const a = de[1]
    const b = de[3]
    b.companyName = a.companyName
    b.domain = a.domain.replace('.example', '-holding.example')
    b.website = `https://${b.domain}`
  }
  if (us.length > 3) {
    const a = us[0]
    const b = us[2]
    b.email = `sales@${a.domain}`
  }
  scanCompanies(data, 'Scheduled CRM scan (demo)', now - 4 * DAY)

  // Earlier cleaning runs on ~55 % of the search raw records.
  data.leadgen.raws.forEach((raw) => {
    if (raw.processingStatus === 'RAW' && hrand(`${raw.id}n`)() < 0.55) {
      normalizeRaw(data, raw, RULES_DEFAULT, raw.collectedAt + 3_600_000, 'Scheduled cleaning run')
    }
  })

  // IMP-0001 — trade-show CSV, 18 days ago: created / linked / review / skipped / failed rows.
  const t1 = now - 18 * DAY
  const cos = data.companies
  importFile(
    data,
    { fileName: 'trade-show-exhibitors-2026.csv', source: 'Trade show exhibitor list (demo)', license: 'Exhibitor directory terms permit reuse', delimiter: ';' },
    [
      { company_name: '[DEMO] EXPO CIRCUITS NORD GmbH', website: 'http://www.expo-circuits-nord.example/aussteller?id=17', country_code: 'Deutschland', email: 'Info@Expo-Circuits-Nord.example', phone: '+00 555 0101', industry: 'Electronics Manufacturing', company_type: 'PCB Manufacturer' },
      { company_name: '[DEMO] Lumen Assembly SAS', website: 'lumen-assembly.example', country_code: 'France', email: 'contact@lumen-assembly.example', phone: '', industry: 'EMS / Contract Manufacturing', company_type: 'EMS Provider' },
      { company_name: '  [DEMO] Atlas Boards   Italia S.r.l.', website: 'https://atlas-boards.example', country_code: 'IT', email: '', phone: '', industry: '', company_type: 'PCBA Manufacturer' },
      { company_name: '[DEMO] Orbit Interconnect B.V.', website: 'WWW.ORBIT-INTERCONNECT.EXAMPLE', country_code: 'NL', email: 'sales[at]orbit-interconnect.example', phone: '', industry: 'Industrial Electronics', company_type: 'oem' },
      { company_name: '[DEMO] Nordic Smt Ab', website: 'https://nordic-smt.example', country_code: 'Sverige', email: 'info@nordic-smt.example', phone: '', industry: 'Electronics Manufacturing', company_type: 'EMS Provider' },
      { company_name: '[DEMO] Pioneer Electronics Sp. z o.o.', website: 'https://pioneer-electronics-pl.example', country_code: 'PL', email: '', phone: '', industry: '', company_type: 'Electronics Manufacturer' },
      { company_name: cos[5].companyName.toUpperCase(), website: `http://${cos[5].domain}/en`, country_code: cos[5].countryCode, email: '', phone: '', industry: '', company_type: '' },
      { company_name: cos[9].companyName, website: `https://www.${cos[9].domain}`, country_code: cos[9].countryName, email: '', phone: '', industry: '', company_type: '' },
      { company_name: `${cos[12].companyName} GmbH`, website: `https://${cos[12].domain.replace('.example', '-group.example')}`, country_code: cos[12].countryCode, email: '', phone: '', industry: '', company_type: '' },
      { company_name: '[DEMO] Vector Fab', website: 'https://vector-fab.example', country_code: '', email: '', phone: '', industry: '', company_type: 'PCB Manufacturer' },
      { company_name: '[DEMO] Helix Proto', website: 'http://192.168.10.20/catalog', country_code: 'DE', email: '', phone: '', industry: '', company_type: '' },
      { company_name: '[DEMO] Quanta Leiterplatten', website: 'https://quanta-lp.example', country_code: 'Germnay', email: '', phone: '', industry: '', company_type: 'PCB Manufacturer' },
      { company_name: '=HYPERLINK("https://evil.example","Click")', website: 'https://evil.example', country_code: 'DE', email: '', phone: '', industry: '', company_type: '' }
    ],
    t1
  )

  // IMP-0002 — Global Search import, 11 days ago (links + reviews + one failure).
  const t2 = now - 11 * DAY
  const s1 = data.leadgen.results.filter((r) => r.searchId === 'S-0001')
  const pick = s1
    .filter((r) => r.status === 'IN_CRM')
    .slice(0, 3)
    .concat(s1.filter((r) => r.status === 'SUSPECTED').slice(0, 2))
  const bad = s1.find((r) => r.status === 'NEW' && rawById(data, r.rawId)?.processingStatus === 'RAW')
  if (bad) {
    const rr = rawById(data, bad.rawId)
    if (rr) {
      if (rr.original) rr.original.companyName = ''
      if ('title' in rr.payload) rr.payload.title = ''
      pick.push(bad)
    }
  }
  const b2 = newBatch(data, { type: 'SEARCH_RESULTS', label: `Global Search S-0001 · ${pick.length} selected rows`, total: pick.length }, t2)
  pick.forEach((r) => {
    const raw = rawById(data, r.rawId)
    if (!raw) return
    try {
      importRaw(data, raw, { at: t2, batch: b2, via: 'Global Search S-0001' })
    } catch {
      /* the failure is already recorded as a batch row */
    }
  })

  // IMP-0003 — distributor list, 5 days ago (completed, one in-file duplicate).
  importFile(
    data,
    { fileName: 'distributor-list-q3.csv', source: 'Own distributor records (demo)', license: 'Own records', delimiter: ',' },
    [
      { company_name: '[DEMO] Cobalt Components Ltd', website: 'https://cobalt-components.example', country_code: 'GB', email: 'sales@cobalt-components.example', phone: '', industry: 'Electronics Distribution', company_type: 'Electronics Distributor' },
      { company_name: '[DEMO] Summit Electronic Supply', website: 'https://summit-supply.example', country_code: 'US', email: '', phone: '', industry: 'Electronics Distribution', company_type: 'Electronics Distributor' },
      { company_name: '[DEMO] Zenith Parts GmbH', website: 'https://zenith-parts.example', country_code: 'DE', email: 'info@zenith-parts.example', phone: '', industry: '', company_type: 'Electronics Distributor' },
      { company_name: '[DEMO] Summit Electronic Supply Inc.', website: 'http://www.summit-supply.example/contact', country_code: 'USA', email: '', phone: '', industry: '', company_type: 'Electronics Distributor' }
    ],
    now - 5 * DAY
  )

  // IMP-0004 — rejected file, 2 days ago (nothing was imported).
  newBatch(
    data,
    {
      type: 'FILE_CSV',
      fileName: 'exhibitors-gbk.csv',
      label: 'exhibitors-gbk.csv',
      source: 'Exhibitor list (demo)',
      license: 'Exhibitor directory terms permit reuse',
      total: 0,
      fileError: 'File is not valid UTF-8 (replacement characters found at line 1). Re-save as “CSV UTF-8”. Nothing was imported.'
    },
    now - 2 * DAY
  )
}
