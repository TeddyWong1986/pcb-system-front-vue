/**
 * Global email composer state (VUE-IMPLEMENTATION-TASKS T12).
 *
 * The composer is a singleton dialog mounted once in the app shell, so any page (company detail,
 * company email tab, future sent-emails page) can open it with `useEmailComposer().open(opts)`.
 * Prefill carries ids only — the composer loads accounts, contacts and templates itself.
 */
import { reactive } from 'vue'

export interface ComposerOptions {
  companyId?: number | string | null
  contactId?: string | null
  accountId?: number | null
  templateId?: number | null
  subject?: string
  body?: string
  /** Lock the company selector (opened from a company page). */
  lockCompany?: boolean
  /** Inbound email being replied to (marks it handled when the reply is queued). */
  replyToEmailId?: string | null
  replyFrom?: string | null
  /** AI-generated draft: the composer shows the mandatory review notice. */
  aiGenerated?: boolean
  followupTaskId?: number | null
  onSent?: () => void
}

interface ComposerState {
  open: boolean
  options: ComposerOptions
}

const state = reactive<ComposerState>({ open: false, options: {} })

export function useEmailComposer() {
  function open(options: ComposerOptions = {}): void {
    state.options = { ...options }
    state.open = true
  }

  function close(): void {
    state.open = false
  }

  return { state, open, close }
}
