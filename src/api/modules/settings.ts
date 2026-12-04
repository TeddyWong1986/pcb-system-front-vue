/**
 * Settings API (T18) — prototype mock-settings.js.
 * SMTP / IMAP reuses the T12 email-account endpoints (`emailApi`), not this module.
 */
import { api, type ApiClient } from '@/api/http'
import type {
  AiSettingsPayload,
  AiTestResult,
  BackupsView,
  BackupRecord,
  ExportDataset,
  ExportResult,
  FollowupSettingsPayload,
  GeneralSettingsPayload,
  SettingsSaveResult,
  SettingsView,
} from '@/types'

export interface SettingsApi {
  /** GET /settings — one object for AI / follow-up / general. */
  get(): Promise<SettingsView>
  /** PUT /settings/general */
  saveGeneral(payload: GeneralSettingsPayload): Promise<SettingsView>
  /** PUT /settings/followup — 409 on a stale `version`, 422 when an approval switch is false. */
  saveFollowup(payload: FollowupSettingsPayload): Promise<SettingsSaveResult>
  /** PUT /settings/ai */
  saveAi(payload: AiSettingsPayload): Promise<SettingsSaveResult>
  /** POST /settings/ai/test */
  testAi(): Promise<AiTestResult>
  /** GET /backups */
  listBackups(): Promise<BackupsView>
  /** POST /backups — 409 while another backup is running. */
  startBackup(note?: string): Promise<BackupRecord>
  /** GET /exports/{dataset} — never contains credentials or secrets. */
  exportDataset(dataset: ExportDataset): Promise<ExportResult>
}

export function createSettingsApi(client: ApiClient): SettingsApi {
  return {
    get() {
      return client.get<SettingsView>('/settings')
    },
    saveGeneral(payload) {
      return client.put<SettingsView>('/settings/general', payload)
    },
    saveFollowup(payload) {
      return client.put<SettingsSaveResult>('/settings/followup', payload)
    },
    saveAi(payload) {
      return client.put<SettingsSaveResult>('/settings/ai', payload)
    },
    testAi() {
      return client.post<AiTestResult>('/settings/ai/test')
    },
    listBackups() {
      return client.get<BackupsView>('/backups')
    },
    startBackup(note) {
      return client.post<BackupRecord>('/backups', note ? { note } : {})
    },
    exportDataset(dataset) {
      return client.get<ExportResult>(`/exports/${dataset}`)
    },
  }
}

export const settingsApi: SettingsApi = createSettingsApi(api)
