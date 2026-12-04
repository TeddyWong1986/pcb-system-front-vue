/**
 * T15 AI workspace types (prototype mock-ai.js / pages-ai.js shapes).
 * The demo fixture runs on rules — `model` always says so; results are suggestions only.
 */
import type { CompanyAnalysis, AnalysisFactor } from './crm'

export interface AiSettings {
  provider: string
  model: string
  dataSharing: string
  maxDailyRuns: number
  temperature: number
  promptVersion: string
  runsToday: number
}

export interface AiMeta {
  emailTypes: string[]
  tones: string[]
  thresholds: { A: number; B: number; C: number; minKnown: number }
  settings: AiSettings
}

export interface ScoringConfig {
  weights: Pick<AnalysisFactor, 'key' | 'label' | 'weight'>[]
  thresholds: { A: number; B: number; C: number; minKnown: number }
  note: string
  provider: string
}

export interface AiRun {
  /** "RUN-#####". */
  id: string
  type: 'COMPANY_ANALYSIS' | 'LEAD_SCORE' | 'EMAIL_GENERATION' | 'REPLY_ANALYSIS'
  companyId: number | null
  companyName: string | null
  /** Epoch ms. */
  at: number
  model: string
  promptVersion: string
  result: string
  /** Fields shared with the provider for this run (TBD-23 listing). */
  sharedFields: string[]
}

export interface AiRunPage {
  records: AiRun[]
  total: number
  page: number
  size: number
  settings: AiSettings
}

export interface ApplyGradeResult {
  changed: boolean
  from: 'A' | 'B' | 'C' | 'D' | null
  leadGrade: 'A' | 'B' | 'C' | 'D'
  analysisId: string
}

export interface GenDraft {
  /** "GEN-####". */
  id: string
  companyId: number | null
  contactId: string | null
  emailType: string
  tone: string
  subject: string
  body: string
  chineseExplanation: string
  personalizationEvidence: { text: string; source: string; ref: string }[]
  warnings: string[]
  createdAt: number
  runId: string
}

export interface DraftPage {
  records: GenDraft[]
  total: number
}

export type { CompanyAnalysis }
