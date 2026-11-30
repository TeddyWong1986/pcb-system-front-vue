/**
 * Storage shapes of the mock database (prototype `PCB_MOCK._raw`). These are the mock's internal
 * records, not API VOs — handlers map them to the response shapes in src/types.
 * Later tasks add their collections to `MockData` (and bump MOCK_SCHEMA_VERSION in db.ts).
 */
import type { FollowupTaskState, InboundKind, LeadGrade, LeadStatus, SmtpStatus, SourceType } from '@/types'

/** Stored grade: null = not graded yet (shown as UNKNOWN). */
export type StoredGrade = Exclude<LeadGrade, 'UNKNOWN'> | null

export interface MockCompany {
  id: number
  companyName: string
  countryCode: string
  countryName: string
  website: string
  domain: string
  companyType: string
  /** Number of contacts (prototype field; T10/T11 derive it from contact records). */
  contacts: number
  leadGrade: StoredGrade
  leadStatus: LeadStatus
  source: SourceType
  createdAt: string
  lastContactAt: string | null
  nextFollowupAt: string | null
  completeness: number
  archivedAt?: string
  archivedBy?: string
}

export interface MockOutboundEmail {
  id: number
  companyId: number
  direction: 'OUTBOUND'
  smtpStatus: SmtpStatus
  bounced: boolean
  /** Epoch ms. */
  at: number
}

export interface MockInboundEmail {
  id: number
  companyId: number
  direction: 'INBOUND'
  handled: boolean
  /** Absent on seed records = REPLY (prototype `!e.kind || e.kind === 'REPLY'`). */
  kind?: InboundKind
  at: number
}

export type MockEmail = MockOutboundEmail | MockInboundEmail

export interface MockTask {
  id: number
  companyId: number
  companyName: string
  contact: string
  type: string
  /** Epoch ms. */
  dueAt: number
  grade: StoredGrade
  countryCode: string
  /** Absent on seed records = PENDING (prototype `!t.state || t.state === 'PENDING'`). */
  state?: FollowupTaskState
}

export interface MockData {
  companies: MockCompany[]
  archived: MockCompany[]
  emails: MockEmail[]
  tasks: MockTask[]
  /** Id counters per entity prefix, so new ids continue after a reload (prototype `M._seq`). */
  seq: Record<string, number>
}
