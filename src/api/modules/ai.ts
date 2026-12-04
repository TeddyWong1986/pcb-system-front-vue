/**
 * AI Workspace API (T15; prototype mock-ai.js).
 * All results are demo-fixture suggestions — the UI never lets them change a record silently.
 */
import { api, type ApiClient } from '@/api/http'
import type {
  AiMeta,
  AiRunPage,
  ApplyGradeResult,
  CompanyAnalysis,
  DraftPage,
  GenDraft,
  ScoringConfig,
} from '@/types/ai'

export interface AnalyzePayload {
  description?: string
  products?: string
  includeTrades?: boolean
}

export interface ScorePayload {
  description?: string
  products?: string
  includeTrades?: boolean
}

export interface GenerateEmailPayload {
  companyId?: number
  contactId?: string | null
  product?: string
  emailType: string
  tone: string
  background?: string
}

export interface ReplyAnalyzePayload {
  emailId?: number
  text?: string
}

export interface AiRunQuery {
  type?: string
  companyId?: number
  page?: number
  size?: number
}

export interface AiApi {
  getMeta: () => Promise<AiMeta>
  analyzeCompany: (companyId: number, payload: AnalyzePayload) => Promise<CompanyAnalysis>
  scoreCompany: (companyId: number, payload: ScorePayload) => Promise<CompanyAnalysis>
  listCompanyAnalyses: (companyId: number, query?: { type?: string; size?: number }) => Promise<{ records: CompanyAnalysis[]; total: number }>
  getAnalysis: (id: string) => Promise<CompanyAnalysis>
  applyGrade: (companyId: number, analysisId: string) => Promise<ApplyGradeResult>
  getScoringConfig: () => Promise<ScoringConfig>
  listRuns: (query?: AiRunQuery) => Promise<AiRunPage>
  generateEmail: (payload: GenerateEmailPayload) => Promise<GenDraft>
  listDrafts: (query?: { companyId?: number }) => Promise<DraftPage>
  analyzeReply: (payload: ReplyAnalyzePayload) => Promise<InboxAnalysisLike>
}

/** Shape of POST /ai/emails/analyze (rule-based reply classification, same as the Inbox tool). */
export interface InboxAnalysisLike {
  model: string
  summary: string
  intent: string
  sentiment: 'Positive' | 'Negative' | 'Neutral'
  rfqDetected: boolean
  productRequirements: Record<string, string>
  unsubscribeIntent: string
  autoReply: boolean
  recommendedResponse: string
  evidence: string[]
  createdAt: number
  emailId: number | null
  run?: string
}

export function createAiApi(client: ApiClient): AiApi {
  return {
    getMeta: () => client.get<AiMeta>('/ai/meta'),

    analyzeCompany: (companyId, payload) => client.post<CompanyAnalysis>(`/ai/companies/${companyId}/analyze`, payload),

    scoreCompany: (companyId, payload) => client.post<CompanyAnalysis>(`/ai/companies/${companyId}/score`, payload),

    listCompanyAnalyses: (companyId, query = {}) =>
      client.get<{ records: CompanyAnalysis[]; total: number }>(`/ai/companies/${companyId}/history`, query),

    getAnalysis: (id) => client.get<CompanyAnalysis>(`/ai/analysis/${id}`),

    applyGrade: (companyId, analysisId) =>
      client.post<ApplyGradeResult>(`/ai/companies/${companyId}/apply-grade`, { analysisId, confirmed: true }),

    getScoringConfig: () => client.get<ScoringConfig>('/ai/scoring-config'),

    listRuns: (query = {}) => client.get<AiRunPage>('/ai/runs', query),

    generateEmail: (payload) => client.post<GenDraft>('/ai/emails/generate', payload),

    listDrafts: (query = {}) => client.get<DraftPage>('/ai/emails/drafts', query),

    analyzeReply: (payload) => client.post<InboxAnalysisLike>('/ai/emails/analyze', payload)
  }
}

export const aiApi: AiApi = createAiApi(api)
