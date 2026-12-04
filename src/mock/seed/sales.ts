/**
 * T16: sales seed — opportunities / RFQs / quotations derived from the CRM lead statuses
 * (port of prototype mock-sales.js seed). Runs after the CRM + email seeds so contacts exist.
 *
 * Amounts in different currencies are never added together; quotations are record keeping only
 * (unit price × quantity, no PCB cost formula). All demo values are fixtures.
 */
import type { MockData, MockOpportunity, MockQuotation, MockRfq } from '../types'

interface Rng {
  next(): number
}

/** Deterministic xorshift from a string (same as prototype `hrand`). */
function hrand(str: string): Rng {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  let x = h || 99
  return {
    next: (): number => {
      x ^= x << 13
      x >>>= 0
      x ^= x >>> 17
      x ^= x << 5
      x >>>= 0
      return (x % 1000003) / 1000003
    }
  }
}

const DAY = 86_400_000

/** Lead status → opportunity stage (prototype `MAP`); SAMPLE splits into two sample stages. */
const MAP: Record<string, MockOpportunity['stage'] | null> = {
  REPLIED: 'REPLIED',
  QUALIFIED: 'QUALIFIED',
  INTERESTED: 'RFQ_RECEIVED',
  QUOTATION: 'QUOTATION_SENT',
  SAMPLE: null,
  NEGOTIATION: 'NEGOTIATION',
  WON: 'WON',
  LOST: 'LOST'
}

const STAGE_LABEL: Record<string, string> = {
  NEW_LEAD: 'New Lead',
  CONTACTED: 'Contacted',
  REPLIED: 'Replied',
  QUALIFIED: 'Qualified',
  RFQ_RECEIVED: 'RFQ Received',
  QUOTATION_SENT: 'Quotation Sent',
  SAMPLE_REQUESTED: 'Sample Requested',
  SAMPLE_SENT: 'Sample Sent',
  NEGOTIATION: 'Negotiation',
  WON: 'Won',
  LOST: 'Lost'
}

const PRODUCTS = ['Multilayer PCB', 'HDI boards', 'PCBA box build', 'Quick-turn prototypes', 'Aluminium PCB']
const EU = ['DE', 'FR', 'NL', 'IT', 'ES', 'PL', 'AT', 'BE', 'SE', 'DK', 'FI', 'CZ']
const LOST_REASONS = ['Price above target', 'Chose existing supplier', 'Project cancelled']
const FINISHES = ['ENIG', 'HASL lead-free', 'OSP']
const QTY = [500, 1000, 2000, 5000, 10000]

export function currencyOf(countryCode: string): 'USD' | 'EUR' | 'GBP' | 'JPY' {
  return countryCode === 'GB' ? 'GBP' : EU.includes(countryCode) ? 'EUR' : countryCode === 'JP' ? 'JPY' : 'USD'
}

/** "1.6 mm · FR-4 …" one-line spec (prototype `specText`). */
export function specText(s: MockRfq['spec'] | null | undefined): string {
  if (!s) return ''
  return [s.layers && `${s.layers}L`, s.material, s.thickness, s.copper && `${s.copper} Cu`, s.finish, s.size, s.minTrace && `min ${s.minTrace}`]
    .filter(Boolean)
    .join(' · ')
}

export function seedSales(data: MockData, now: number): void {
  const r = hrand('sales')
  const y = new Date(now).getFullYear()
  const pad = (n: number, w: number): string => String(n).padStart(w, '0')
  const bestContact = (cid: number): string | null => {
    const xs = data.crm.contacts.filter((x) => x.companyId === cid && !x.archived)
    return (xs.find((x) => x.emailStatus === 'VALID') ?? xs[0])?.id ?? null
  }

  for (const c of data.companies) {
    let st = MAP[c.leadStatus]
    if (st === undefined) continue
    if (c.leadStatus === 'REPLIED' && r.next() >= 0.3) continue
    if (st === null) st = r.next() < 0.5 ? 'SAMPLE_REQUESTED' : 'SAMPLE_SENT'
    const contactId = bestContact(c.id)
    const currency = currencyOf(c.countryCode)
    const idx = Object.keys(STAGE_LABEL).indexOf(st)
    const val =
      idx >= 4 ? Math.round((8 + r.next() * 120)) * 500 : r.next() < 0.4 ? Math.round((5 + r.next() * 50)) * 500 : null
    const created = now - Math.floor(20 + r.next() * 90) * DAY
    const o: MockOpportunity = {
      id: `OPP-${pad(++data.seq.OPP, 4)}`,
      companyId: c.id,
      contactId,
      name: `[DEMO] ${PRODUCTS[Math.floor(r.next() * PRODUCTS.length)]} · ${c.companyName.replace('[DEMO] ', '')}`,
      value: val,
      currency,
      stage: st,
      expectedCloseDate: st === 'WON' || st === 'LOST' ? null : new Date(now + Math.floor(10 + r.next() * 120) * DAY).toISOString().slice(0, 10),
      createdAt: created,
      updatedAt: created + 5 * DAY,
      closedAt: st === 'WON' || st === 'LOST' ? now - Math.floor(r.next() * 20) * DAY : null,
      lostReason: st === 'LOST' ? LOST_REASONS[Math.floor(r.next() * LOST_REASONS.length)] : null,
      version: 1,
      history: [{ at: created, event: 'Created', detail: `From lead status ${c.leadStatus} (demo seed)`, by: 'System' }]
    }
    data.sales.opps.push(o)
    if ((idx >= 4 && st !== 'LOST') || (st === 'LOST' && r.next() < 0.5)) {
      const spec = {
        layers: [2, 4, 6, 8][Math.floor(r.next() * 4)],
        material: 'FR-4',
        thickness: '1.6 mm',
        copper: '1 oz',
        finish: FINISHES[Math.floor(r.next() * FINISHES.length)],
        size: `${60 + Math.floor(r.next() * 120)} x ${40 + Math.floor(r.next() * 100)} mm`,
        minTrace: '0.1 mm'
      }
      const rf: MockRfq = {
        id: `RFQ-${y}-${pad(++data.seq.RFQ, 4)}`,
        companyId: c.id,
        contactId: o.contactId,
        opportunityId: o.id,
        product: r.next() < 0.7 ? 'PCB' : 'PCBA',
        spec,
        quantity: QTY[Math.floor(r.next() * QTY.length)],
        deliveryDate: new Date(now + Math.floor(20 + r.next() * 70) * DAY).toISOString().slice(0, 10),
        status: st === 'WON' ? 'WON' : st === 'LOST' ? 'LOST' : idx >= 5 ? 'QUOTED' : 'REVIEWING',
        receivedAt: created + 3 * DAY,
        sourceEmailId: null,
        note: '[DEMO] Gerber files are not stored in the prototype',
        history: [{ at: created + 3 * DAY, event: 'Received', detail: 'Demo seed', by: 'System' }]
      }
      data.sales.rfqs.push(rf)
      if (idx >= 5) {
        const up = Math.round((0.4 + r.next() * 6) * 100) / 100
        const qt: MockQuotation = {
          id: `QT-${y}-${pad(++data.seq.QT, 4)}`,
          rfqId: rf.id,
          companyId: c.id,
          opportunityId: o.id,
          product: `${rf.product} · ${specText(spec)}`,
          quantity: rf.quantity,
          unitPrice: up,
          currency,
          totalAmount: Math.round(up * rf.quantity * 100) / 100,
          validUntil: new Date(now + Math.floor(-10 + r.next() * 40) * DAY).toISOString().slice(0, 10),
          status: st === 'WON' ? 'ACCEPTED' : st === 'LOST' ? 'REJECTED' : 'SENT',
          sentAt: created + 8 * DAY,
          jobId: null,
          createdAt: created + 7 * DAY,
          note: '[DEMO] prices are fixtures',
          version: 1,
          history: [
            { at: created + 7 * DAY, event: 'Created', detail: 'Demo seed', by: 'System' },
            { at: created + 8 * DAY, event: 'Marked sent', detail: 'Demo seed', by: 'System' }
          ]
        }
        data.sales.quotes.push(qt)
      }
    }
  }
}
