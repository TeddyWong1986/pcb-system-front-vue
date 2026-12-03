/**
 * Follow-up API (T14; prototype mock-followup.js endpoints).
 */
import { api, type ApiClient } from '@/api/http'
import type {
  BulkResult,
  FollowupCalendar,
  FollowupHistoryResponse,
  FollowupListResponse,
  FollowupRulesResponse,
  FollowupTask,
  FollowupTaskFull,
  NewFollowupTaskPayload
} from '@/types'

export interface FollowupQuery extends Record<string, unknown> {
  page?: number
  size?: number
}

export interface CompletePayload {
  outcome: string
  note?: string
  scheduleNext?: boolean
}

export interface PausePayload {
  reason: string
}

export interface CancelPayload {
  reason: string
}

export interface ResumeResult {
  task: FollowupTaskFull
  movedToToday: boolean
}

export interface ScheduleNextResult {
  task: FollowupTaskFull
  next: { id: number; ruleId: string; ruleName: string; dueAt: number } | null
}

export interface FollowupActionApi {
  listTasks(query?: FollowupQuery): Promise<FollowupListResponse>
  listToday(query?: FollowupQuery): Promise<FollowupListResponse>
  listOverdue(query?: FollowupQuery): Promise<FollowupListResponse>
  getCalendar(month: string): Promise<FollowupCalendar>
  getTask(id: number): Promise<FollowupTaskFull>
  createTask(payload: NewFollowupTaskPayload): Promise<FollowupTaskFull>
  rescheduleTask(id: number, payload: { dueAt: string; reason?: string }): Promise<FollowupTaskFull>
  completeTask(id: number, payload: CompletePayload): Promise<ScheduleNextResult>
  pauseTask(id: number, payload: PausePayload): Promise<FollowupTaskFull>
  resumeTask(id: number): Promise<ResumeResult>
  cancelTask(id: number, payload: CancelPayload): Promise<FollowupTaskFull>
  bulkAction(payload: { ids: number[]; action: 'reschedule' | 'pause'; dueAt?: string; reason?: string }): Promise<BulkResult>
  listHistory(query?: Record<string, unknown>): Promise<FollowupHistoryResponse>
  listRules(): Promise<FollowupRulesResponse>
  createRules(payload: { steps: Record<string, unknown>[] }): Promise<FollowupRulesResponse>
  updateRule(id: string, payload: Record<string, unknown>): Promise<FollowupRulesResponse>
  deleteRule(id: string): Promise<FollowupRulesResponse>
}

export function createFollowupApi(client: ApiClient): FollowupActionApi {
  return {
    listTasks: (query = {}) => client.get<FollowupListResponse>('/followups', query),
    listToday: (query = {}) => client.get<FollowupListResponse>('/followups/today', query),
    listOverdue: (query = {}) => client.get<FollowupListResponse>('/followups/overdue', query),
    getCalendar: (month) => client.get<FollowupCalendar>('/followups/calendar', { month }),
    getTask: (id) => client.get<FollowupTaskFull>(`/followups/${id}`),
    createTask: (payload) => client.post<FollowupTaskFull>('/followups', payload),
    rescheduleTask: (id, payload) => client.put<FollowupTaskFull>(`/followups/${id}`, payload),
    completeTask: (id, payload) => client.post<ScheduleNextResult>(`/followups/${id}/complete`, payload),
    pauseTask: (id, payload) => client.post<FollowupTaskFull>(`/followups/${id}/pause`, payload),
    resumeTask: (id) => client.post<ResumeResult>(`/followups/${id}/resume`),
    cancelTask: (id, payload) => client.post<FollowupTaskFull>(`/followups/${id}/cancel`, payload),
    bulkAction: (payload) => client.post<BulkResult>('/followups/bulk', payload),
    listHistory: (query = {}) => client.get<FollowupHistoryResponse>('/followup-history', query),
    listRules: () => client.get<FollowupRulesResponse>('/followup-rules'),
    createRules: (payload) => client.post<FollowupRulesResponse>('/followup-rules', payload),
    updateRule: (id, payload) => client.put<FollowupRulesResponse>(`/followup-rules/${id}`, payload),
    deleteRule: (id) => client.delete<FollowupRulesResponse>(`/followup-rules/${id}`)
  }
}

export const followupApi: FollowupActionApi = createFollowupApi(api)
