/**
 * Settings wire types (T18; prototype mock-settings.js `/settings`, `/backups`, `/exports/*`).
 *
 * Rules carried by these shapes:
 * - Secrets are write-only: only a masked hint (`••••1234`) ever comes back (SECURITY.md).
 * - Human approval of every email cannot be switched off (PRD §11, EMAIL-FLOW §3) — the two
 *   approval fields are literal `true` and the API answers 422 for `false`.
 * - Backups are simulated (TBD-19): `simulated` is always true, no database is dumped.
 */

/** Provider ids of the AI configuration (prototype `PROVIDERS`). */
export type AiProvider = 'NONE' | 'DEMO_FIXTURE' | 'OPENAI_COMPATIBLE' | 'AZURE_OPENAI' | 'OTHER'

/** One audit entry of the settings history (prototype `ST.settingsHistory`). */
export interface SettingsHistoryEntry {
  at: number
  /** General / Follow-up / AI. */
  area: string
  detail: string
  by: string
  version: number
}

/** Result of the AI connection test (prototype `POST /settings/ai/test`). */
export interface AiTestResult {
  at: number
  /** CONFIGURED 是 J10 的旧状态（只回答配置就绪度），仅历史记录里可能出现。 */
  status: 'CONNECTED' | 'CONFIGURED' | 'NOT_CONFIGURED' | 'AUTH_FAILED' | 'TIMEOUT' | 'UNREACHABLE'
  message: string
}

export interface AiSettingsView {
  provider: AiProvider
  /** null for NONE / DEMO_FIXTURE. */
  baseUrl: string | null
  /** Masked hint of the stored key, null when no key is stored. */
  apiKeyHint: string | null
  model: string
  temperature: number
  maxTokens: number
  maxDailyRuns: number
  dataSharing: string
  promptVersion: string
  lastTest: AiTestResult | null
}

export interface FollowupSettingsView {
  defaultIntervalDays: number
  defaultDailyLimit: number
  workingHours: { start: string; end: string; days: number[]; timezone: string }
  autoCreateTasks: boolean
  /** PRD §11 — always true, the API rejects `false` with 422. */
  requireApprovalTemplates: true
  requireApprovalAI: true
  /** Why the two approval switches are locked (shown as the tooltip / note). */
  approvalLocked: string
}

/** GET /settings — one object for all five settings pages. */
export interface SettingsView {
  /** Optimistic lock of the follow-up form (409 on a stale value). */
  version: number
  general: { productName: string }
  followup: FollowupSettingsView
  ai: AiSettingsView
  /** Newest first, capped at 15 entries. */
  history: SettingsHistoryEntry[]
}

export interface GeneralSettingsPayload {
  productName: string
}

export interface FollowupSettingsPayload {
  version: number
  defaultIntervalDays: number
  defaultDailyLimit: number
  workingHours: { start: string; end: string; days: number[]; timezone: string }
  autoCreateTasks: boolean
  /** Sending `false` answers 422 (PRD §11). */
  requireApprovalTemplates?: boolean
  requireApprovalAI?: boolean
}

export interface AiSettingsPayload {
  /** 乐观锁：必须回传 GET /settings 的 version，否则 409 STALE_VERSION。 */
  version: number
  provider: AiProvider
  baseUrl?: string
  /** Write-only; blank keeps the stored key. */
  apiKey?: string
  model?: string
  temperature: number
  maxTokens: number
  maxDailyRuns: number
}

/** A save that lists which fields changed (prototype `changed`). */
export interface SettingsSaveResult extends SettingsView {
  changed: string[]
}

export type BackupType = 'SCHEDULED' | 'MANUAL'
export type BackupStatus = 'RUNNING' | 'COMPLETED' | 'FAILED'

/** One database backup record (prototype `R.backups`, simulated). */
export interface BackupRecord {
  /** "BK-0001". */
  id: string
  type: BackupType
  startedAt: number
  finishedAt: number | null
  status: BackupStatus
  sizeMb: number | null
  error: string | null
  checksum: string | null
  retentionDays: number
  by: string
  note: string
}

/** GET /backups (prototype `GET /backups`). */
export interface BackupsView {
  /** Newest first. */
  records: BackupRecord[]
  lastSuccessful: number | null
  schedule: string
  retentionDays: number
  target: string
  /** TBD-19: backups are simulated, no database exists in the demo. */
  simulated: true
}

/** Datasets of GET /exports/{dataset} (prototype `SETS`). */
export type ExportDataset =
  | 'companies'
  | 'contacts'
  | 'emails'
  | 'followups'
  | 'opportunities'
  | 'suppressions'

/** One export row — the column set is fixed per dataset (prototype `rows[k]`). */
export type ExportRow = Record<string, string | number | boolean | null>

export interface ExportResult {
  dataset: ExportDataset
  records: ExportRow[]
  total: number
  /** Never contains credentials or secrets (SECURITY.md). */
  note: string
}
