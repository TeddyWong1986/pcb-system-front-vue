/**
 * Core mock endpoints needed by the app shell (T03): `GET /companies` (global search) and
 * `GET /notifications` (header badge). Ported from prototype mock.js `request()`.
 * T07 adds the dashboard endpoints; T10 extends /companies (create / update / archive / detail).
 */
import type { CompanyListItem, NotificationItem } from '@/types'
import type { MockRouter } from '../adapter'
import { getMockDb } from '../db'
import { visible } from '../state'
import type { MockCompany, MockInboundEmail } from '../types'
import { clean, ok, paginate, sod } from '../util'

function toListItem(c: MockCompany): CompanyListItem {
  return {
    id: c.id,
    companyName: c.companyName,
    countryCode: c.countryCode,
    countryName: c.countryName,
    website: c.website,
    domain: c.domain,
    companyType: c.companyType,
    contacts: c.contacts,
    leadGrade: c.leadGrade,
    leadStatus: c.leadStatus,
    source: c.source,
    createdAt: c.createdAt,
    lastContactAt: c.lastContactAt,
    nextFollowupAt: c.nextFollowupAt,
    completeness: c.completeness
  }
}

function sortValue(c: CompanyListItem, field: string): string | number {
  const v: unknown = (c as unknown as Record<string, unknown>)[field]
  return typeof v === 'number' || typeof v === 'string' ? v : ''
}

/** Prototype: only REPLY counts as a reply; auto-replies and bounces never do. */
export function isPendingReply(e: { direction: string; handled?: boolean; kind?: string }): boolean {
  return e.direction === 'INBOUND' && (!e.kind || e.kind === 'REPLY') && !e.handled
}

export function registerCoreHandlers(router: MockRouter): void {
  router.register('GET', '/companies', ({ query }) => {
    let rows = visible(getMockDb().data.companies).map(toListItem)
    const keyword = clean(query.keyword).toLowerCase()
    if (keyword) rows = rows.filter((r) => r.companyName.toLowerCase().includes(keyword) || r.domain.includes(keyword))
    const country = clean(query.country)
    if (country) rows = rows.filter((r) => r.countryCode === country)
    const grade = clean(query.grade)
    if (grade) rows = rows.filter((r) => (grade === 'UNKNOWN' ? !r.leadGrade : r.leadGrade === grade))
    const status = clean(query.status)
    if (status) rows = rows.filter((r) => r.leadStatus === status)
    const source = clean(query.source)
    if (source) rows = rows.filter((r) => r.source === source)
    const sort = clean(query.sort)
    if (sort) {
      const [field, dir] = sort.split(',')
      const sign = dir === 'desc' ? -1 : 1
      rows.sort((a, b) => {
        const x = sortValue(a, field)
        const y = sortValue(b, field)
        return (x > y ? 1 : x < y ? -1 : 0) * sign
      })
    }
    return ok(paginate(rows, query.page, query.size, 10))
  })

  router.register('GET', '/notifications', () => {
    const db = getMockDb().data
    const today0 = sod(Date.now())
    const pending = visible(db.emails).filter((e): e is MockInboundEmail => isPendingReply(e)).length
    const overdue = visible(db.tasks).filter((t) => (!t.state || t.state === 'PENDING') && t.dueAt < today0).length
    const items: NotificationItem[] = []
    if (pending) {
      items.push({
        id: 1,
        kind: 'PENDING_REPLIES',
        count: pending,
        title: `${pending} customer repl${pending > 1 ? 'ies' : 'y'} pending`,
        sub: 'Inbox · demo data',
        route: '/email/inbox',
        tone: 'warning'
      })
    }
    // T08: sources now exist in the mock database (prototype mock.js /notifications handler).
    const notUsable = getMockDb().data.leadgen.sources.filter(
      (s) => s.capability === 'NOT_CONFIGURED' || s.capability === 'BLOCKED'
    ).length
    if (notUsable) {
      items.push({
        id: 2,
        kind: 'SOURCES_UNUSABLE',
        count: notUsable,
        title: `${notUsable} data source${notUsable > 1 ? 's' : ''} not usable (not configured / blocked)`,
        sub: 'Data Sources',
        route: '/lead-generation/sources',
        tone: 'danger'
      })
    }
    if (overdue) {
      items.push({
        id: 3,
        kind: 'OVERDUE_FOLLOWUPS',
        count: overdue,
        title: `${overdue} follow-up${overdue > 1 ? 's' : ''} overdue`,
        sub: 'Follow-up',
        route: '/followup/overdue',
        tone: 'info'
      })
    }
    return ok(items)
  })
}
