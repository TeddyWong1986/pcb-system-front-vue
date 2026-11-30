/**
 * Shared validators for forms (T05+) and mock handlers (T02+).
 * Ported from the prototype: mock-email.js (`emailOk`, `HOST`, acctFields), mock-crm.js (`normSite`),
 * mock-settings.js (`PRIVATE`, AI base URL) and pages-followup.js (date min = today).
 *
 * `check*` functions return an error code (or null when valid). Forms turn the code into text with
 * `t(VALIDATION_MESSAGE_KEYS[code])`; mocks map it to their own 400 message.
 */

export type ValidationCode =
  | 'required'
  | 'invalidEmail'
  | 'invalidHost'
  | 'privateHost'
  | 'invalidUrl'
  | 'httpsRequired'
  | 'invalidPort'
  | 'invalidDate'
  | 'dateInPast'

export const VALIDATION_MESSAGE_KEYS: Record<ValidationCode, string> = {
  required: 'common.validation.required',
  invalidEmail: 'common.validation.invalidEmail',
  invalidHost: 'common.validation.invalidHost',
  privateHost: 'common.validation.privateHost',
  invalidUrl: 'common.validation.invalidUrl',
  httpsRequired: 'common.validation.httpsRequired',
  invalidPort: 'common.validation.invalidPort',
  invalidDate: 'common.validation.invalidDate',
  dateInPast: 'common.validation.dateInPast'
}

const EMAIL_RE = /^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i
const HOST_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i
const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/
const PRIVATE_SUFFIX_RE = /\.(local|internal|lan|localhost)$/i

function trimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value === null || value === undefined ? '' : String(value).trim()
}

export function isBlank(value: unknown): boolean {
  return trimmed(value) === ''
}

/** Business email syntax check only — addresses are never guessed or repaired. */
export function isValidEmail(value: unknown): boolean {
  return EMAIL_RE.test(trimmed(value))
}

export function checkEmail(value: unknown, required = true): ValidationCode | null {
  if (isBlank(value)) return required ? 'required' : null
  return isValidEmail(value) ? null : 'invalidEmail'
}

/**
 * SSRF guard: IP literals (v4 or v6), localhost and private suffixes (.local / .internal / .lan)
 * are never accepted as a host.
 */
export function isPrivateHost(host: unknown): boolean {
  const h = trimmed(host).toLowerCase().replace(/\.$/, '')
  if (h === '') return false
  if (h === 'localhost') return true
  if (IPV4_RE.test(h)) return true
  if (h.includes(':') || h.startsWith('[')) return true // IPv6 literal
  return PRIVATE_SUFFIX_RE.test(h)
}

/** Host name for SMTP / IMAP etc.: a dotted DNS name, not an IP / private host. */
export function checkHost(value: unknown, required = true): ValidationCode | null {
  const h = trimmed(value).toLowerCase()
  if (h === '') return required ? 'required' : null
  if (isPrivateHost(h)) return 'privateHost'
  return HOST_RE.test(h) ? null : 'invalidHost'
}

export function isValidHost(value: unknown): boolean {
  return checkHost(value) === null
}

/** Absolute https URL whose host is a public DNS name (e.g. AI API base URL). */
export function checkHttpsUrl(value: unknown, required = true): ValidationCode | null {
  const raw = trimmed(value)
  if (raw === '') return required ? 'required' : null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return 'invalidUrl'
  }
  if (url.protocol !== 'https:') return 'httpsRequired'
  const host = url.hostname.toLowerCase()
  if (isPrivateHost(host)) return 'privateHost'
  if (!HOST_RE.test(host)) return 'invalidUrl'
  return null
}

export function isHttpsUrl(value: unknown): boolean {
  return checkHttpsUrl(value) === null
}

/** TCP port 1–65535 (integer). Accepts numeric strings from form inputs. */
export function checkPort(value: unknown, required = true): ValidationCode | null {
  if (isBlank(value)) return required ? 'required' : null
  const s = trimmed(value)
  if (!/^\d+$/.test(s)) return 'invalidPort'
  const n = Number(s)
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? null : 'invalidPort'
}

export function isValidPort(value: unknown): boolean {
  return checkPort(value) === null
}

function startOfLocalDay(d: Date): number {
  const c = new Date(d.getTime())
  c.setHours(0, 0, 0, 0)
  return c.getTime()
}

function parseDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'number') {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const s = trimmed(value)
  if (s === '') return null
  // "YYYY-MM-DD" is a local calendar date (date inputs), not UTC midnight.
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    return d.getMonth() === Number(m[2]) - 1 ? d : null
  }
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Date must be today or later (local calendar day). Used for due dates, validity, reschedule. */
export function checkNotPastDate(value: unknown, now: Date | number = Date.now(), required = true): ValidationCode | null {
  if (isBlank(value) && !(value instanceof Date) && typeof value !== 'number') return required ? 'required' : null
  const d = parseDate(value)
  if (!d) return 'invalidDate'
  const today = startOfLocalDay(now instanceof Date ? now : new Date(now))
  return startOfLocalDay(d) < today ? 'dateInPast' : null
}

export function isNotPastDate(value: unknown, now: Date | number = Date.now()): boolean {
  return checkNotPastDate(value, now) === null
}
