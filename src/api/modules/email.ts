/**
 * Email Marketing API (T12; UI-PAGE-MAP Email Accounts + Email Templates, API-SPEC §11 candidates).
 * Paths follow prototype mock-email.js; candidate endpoints are commented per §1.5.
 */
import { api, type ApiClient } from '@/api/http'
import type {
  Campaign,
  CampaignCheckResult,
  CampaignDetail,
  CampaignStats,
  EmailAccountView,
  EmailPreviewResult,
  EmailSendResult,
  EmailSendPayload,
  EmailTemplateView,
  InboxAnalysis,
  InboxMailDetail,
  InboxMessage,
  InboxStats,
  PageResult,
  PrecheckResult,
  SendJob,
  SendJobEvent,
  SendJobStats,
  SuppressionItem,
  SuppressionStats
} from '@/types'

export interface EmailAccountQuery {
  page?: number
  size?: number
}

export interface EmailTemplateQuery {
  category?: string
  keyword?: string
  page?: number
  size?: number
}

export interface EmailTemplateCategoryCount {
  key: string
  count: number
}

export interface EmailTemplatesPage {
  records: EmailTemplateView[]
  total: number
  page: number
  size: number
  categories: EmailTemplateCategoryCount[]
  variables: string[]
}

export interface TemplateHistoryEntry {
  at: number
  event: string
  detail?: string
}

export interface TemplateSaveResult {
  id: string
  version?: number
  changed?: string[]
  contentChanged?: boolean
  affectedCampaigns?: number[]
}

export interface AccountSaveResult extends EmailAccountView {
  retestRequired?: boolean
}

export interface AccountTestResult {
  protocol: 'SMTP' | 'IMAP'
  status: string
  message: string
  account: EmailAccountView
}

export interface AccountEnabledResult extends EmailAccountView {
  enabled: boolean
  pausedJobs: number
}

export interface EmailSyncTask {
  id: number
  accountId: number
  status: string
  startedAt: number
  finishedAt: number | null
  folder: string
  fromUid: number
  found: number
  new: number
  matched: number
  unmatched: number
  auto: number
  bounces: number
  duplicates: number
}

// ---------- T13: campaigns / sent emails / inbox / suppression ----------

export interface CampaignListPage extends PageResult<Campaign> {
  stats: CampaignStats
}

export interface CampaignActionResult extends Campaign {
  pausedJobs?: number
  requeued?: number
  blocked?: number
  cancelledJobs?: number
}

export interface SendJobDetail extends SendJob {
  events: SendJobEvent[]
  workerChecks: SendJob['workerChecks']
  email: unknown
}

export interface SendJobListPage extends PageResult<SendJob> {
  stats: SendJobStats
}

export interface InboxListPage extends PageResult<InboxMessage> {
  stats: InboxStats
}

export interface SuppressionListPage extends PageResult<SuppressionItem> {
  stats: SuppressionStats
}

export interface EmailApi {
  /** Prototype returns the full array (two accounts, no paging). */
  listAccounts(query?: EmailAccountQuery): Promise<EmailAccountView[]>
  createAccount(payload: Record<string, unknown>): Promise<AccountSaveResult>
  updateAccount(id: number | string, payload: Record<string, unknown>): Promise<AccountSaveResult>
  testAccount(id: number | string, protocol: 'SMTP' | 'IMAP'): Promise<AccountTestResult>
  setAccountEnabled(id: number | string, enabled: boolean): Promise<AccountEnabledResult>
  deleteAccount(id: number | string): Promise<{ deleted: boolean; disabled: boolean }>
  /** candidate endpoint (API-SPEC §11) — preview renders variables against company/contact context */
  previewEmail(payload: {
    templateId?: number | string | null
    subject: string
    body: string
    companyId?: number | string | null
    contactId?: string | null
    accountId?: number | string | null
    productName?: string
  }): Promise<EmailPreviewResult>
  /** candidate endpoint (API-SPEC §11) — 9 pre-send checks; blocking/warnings returned */
  precheckEmail(payload: Record<string, unknown>): Promise<PrecheckResult>
  /** Human approval of the exact recipient/subject/body is mandatory (EMAIL-FLOW §3). */
  sendEmail(payload: EmailSendPayload): Promise<EmailSendResult>
  /** candidate endpoint (API-SPEC §11) — sync INBOX; returns the sync tasks started */
  syncInbox(accountId?: number | string): Promise<EmailSyncTask[]>
  /** candidate endpoint (API-SPEC §11) — poll a sync task until status !== 'RUNNING' */
  getSyncTask(id: number | string): Promise<EmailSyncTask>
  listTemplates(query?: EmailTemplateQuery): Promise<EmailTemplatesPage>
  getTemplate(id: number | string): Promise<EmailTemplateView & { history?: TemplateHistoryEntry[] }>
  createTemplate(payload: Record<string, unknown>): Promise<TemplateSaveResult>
  updateTemplate(id: number | string, payload: Record<string, unknown>): Promise<TemplateSaveResult>
  /** Duplicate a template with a new id and version 1. */
  duplicateTemplate(id: number | string): Promise<TemplateSaveResult>
  /** API-SPEC has no DELETE /email-templates: used templates 409; templates with send history are disabled instead. */
  deleteTemplate(id: number | string): Promise<{ deleted: boolean; disabled: boolean }>

  // ---------- T13 ----------
  listCampaigns(query?: Record<string, unknown>): Promise<CampaignListPage>
  getCampaign(id: number | string): Promise<CampaignDetail>
  createCampaign(payload: Record<string, unknown>): Promise<Campaign>
  updateCampaign(id: number | string, payload: Record<string, unknown>): Promise<Campaign>
  /** candidate endpoint (API-SPEC §11) — pre-flight check of every recipient */
  checkCampaign(payload: Record<string, unknown>): Promise<CampaignCheckResult>
  pauseCampaign(id: number | string): Promise<CampaignActionResult>
  resumeCampaign(id: number | string): Promise<CampaignActionResult>
  cancelCampaign(id: number | string): Promise<CampaignActionResult>

  listSendJobs(query?: Record<string, unknown>): Promise<SendJobListPage>
  getSendJob(id: number | string): Promise<SendJobDetail>
  cancelSendJob(id: number | string): Promise<SendJob>
  reconcileSendJob(id: number | string, payload: { result: 'SENT' | 'NOT_SENT'; note: string }): Promise<SendJob>
  retrySendJob(id: number | string, approved: boolean): Promise<SendJob>

  listInbox(query?: Record<string, unknown>): Promise<InboxListPage>
  getInboxMail(id: number | string): Promise<InboxMailDetail>
  markInboxRead(id: number | string): Promise<{ id: number; read: boolean }>
  markInboxHandled(id: number | string, payload: { handled?: boolean; note?: string }): Promise<InboxMessage>
  resolveInboxAssociation(
    id: number | string,
    payload: { companyId: number | string; contactId?: string | null; note: string }
  ): Promise<InboxMessage>
  analyzeInboxEmail(payload: { emailId?: number | string; text?: string }): Promise<InboxAnalysis>

  listSuppressions(query?: Record<string, unknown>): Promise<SuppressionListPage>
  createSuppression(payload: Record<string, unknown>): Promise<SuppressionItem & { affectedContacts: number }>
  removeSuppression(id: number | string, payload: { evidence: string; consentConfirmed?: boolean }): Promise<{ id: number | string; removed: boolean }>
}

export function createEmailApi(client: ApiClient): EmailApi {
  return {
    listAccounts: (query = {}) => client.get<EmailAccountView[]>('/email-accounts', query),
    createAccount: (payload) => client.post<AccountSaveResult>('/email-accounts', payload),
    updateAccount: (id, payload) => client.put<AccountSaveResult>(`/email-accounts/${id}`, payload),
    testAccount: (id, protocol) =>
      client.post<AccountTestResult>(`/email-accounts/${id}/test`, { protocol }),
    setAccountEnabled: (id, enabled) =>
      client.put<AccountEnabledResult>(`/email-accounts/${id}/enabled`, { enabled }),
    deleteAccount: (id) => client.delete<{ deleted: boolean; disabled: boolean }>(`/email-accounts/${id}`),
    previewEmail: (payload) => client.post<EmailPreviewResult>('/emails/preview', payload),
    precheckEmail: (payload) => client.post<PrecheckResult>('/emails/precheck', payload),
    sendEmail: (payload) => client.post<EmailSendResult>('/emails/send', payload),
    syncInbox: (accountId) =>
      client.post<EmailSyncTask[]>('/emails/sync', accountId === undefined ? {} : { accountId }),
    getSyncTask: (id) => client.get<EmailSyncTask>(`/email-sync-tasks/${id}`),
    listTemplates: (query = {}) => client.get<EmailTemplatesPage>('/email-templates', query),
    getTemplate: (id) => client.get<EmailTemplateView & { history?: TemplateHistoryEntry[] }>(`/email-templates/${id}`),
    createTemplate: (payload) => client.post<TemplateSaveResult>('/email-templates', payload),
    updateTemplate: (id, payload) => client.put<TemplateSaveResult>(`/email-templates/${id}`, payload),
    duplicateTemplate: (id) => client.post<TemplateSaveResult>(`/email-templates/${id}/duplicate`),
    deleteTemplate: (id) => client.delete<{ deleted: boolean; disabled: boolean }>(`/email-templates/${id}`),

    listCampaigns: (query = {}) => client.get<CampaignListPage>('/email-campaigns', query),
    getCampaign: (id) => client.get<CampaignDetail>(`/email-campaigns/${id}`),
    createCampaign: (payload) => client.post<Campaign>('/email-campaigns', payload),
    updateCampaign: (id, payload) => client.put<Campaign>(`/email-campaigns/${id}`, payload),
    checkCampaign: (payload) => client.post<CampaignCheckResult>('/email-campaigns/check', payload),
    pauseCampaign: (id) => client.post<CampaignActionResult>(`/email-campaigns/${id}/pause`),
    resumeCampaign: (id) => client.post<CampaignActionResult>(`/email-campaigns/${id}/resume`),
    cancelCampaign: (id) => client.post<CampaignActionResult>(`/email-campaigns/${id}/cancel`),

    listSendJobs: (query = {}) => client.get<SendJobListPage>('/email-send-jobs', query),
    getSendJob: (id) => client.get<SendJobDetail>(`/email-send-jobs/${id}`),
    cancelSendJob: (id) => client.post<SendJob>(`/email-send-jobs/${id}/cancel`),
    reconcileSendJob: (id, payload) => client.post<SendJob>(`/email-send-jobs/${id}/reconcile`, payload),
    retrySendJob: (id, approved) => client.post<SendJob>(`/email-send-jobs/${id}/retry`, { approved }),

    listInbox: (query = {}) => client.get<InboxListPage>('/emails', query),
    getInboxMail: (id) => client.get<InboxMailDetail>(`/emails/${id}`),
    markInboxRead: (id) => client.post<{ id: number; read: boolean }>(`/emails/${id}/read`),
    markInboxHandled: (id, payload) => client.post<InboxMessage>(`/emails/${id}/mark-handled`, payload),
    resolveInboxAssociation: (id, payload) => client.post<InboxMessage>(`/emails/${id}/resolve-association`, payload),
    analyzeInboxEmail: (payload) => client.post<InboxAnalysis>('/ai/emails/analyze', payload),

    listSuppressions: (query = {}) => client.get<SuppressionListPage>('/suppressions', query),
    createSuppression: (payload) =>
      client.post<SuppressionItem & { affectedContacts: number }>('/suppressions', payload),
    removeSuppression: (id, payload) =>
      client.delete<{ id: number; removed: boolean }>(`/suppressions/${id}`, payload)
  }
}

export const emailApi: EmailApi = createEmailApi(api)
