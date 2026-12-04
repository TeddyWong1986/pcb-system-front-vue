/**
 * T18 SMTP / IMAP form rules (prototype pages-settings.js `smtpImap`).
 * Kept beside the view so `SmtpImapView.vue` stays under the 400-line component limit.
 */
import type { FormItemRule, FormRules } from 'element-plus'
import { checkEmail, checkHost, checkPort, VALIDATION_MESSAGE_KEYS } from '@/utils/validators'

export interface MailAccountForm {
  email: string
  authType: string
  smtpHost: string
  smtpPort: number
  smtpSecurity: string
  smtpUser: string
  imapHost: string
  imapPort: number
  imapSecurity: string
  imapUser: string
  password: string
}

type Translate = (key: string) => string

export function accountRules(t: Translate): FormRules<MailAccountForm> {
  const required = (message: string): FormItemRule => ({
    validator: (_rule, value: string, callback) => callback(value.trim() ? undefined : new Error(message))
  })
  const host = (): FormItemRule => ({
    validator: (_rule, value: string, callback) => {
      const code = checkHost(value)
      callback(code ? new Error(t(VALIDATION_MESSAGE_KEYS[code])) : undefined)
    }
  })
  const port = (): FormItemRule => ({
    validator: (_rule, value: number, callback) => {
      const code = checkPort(value)
      callback(code ? new Error(t(VALIDATION_MESSAGE_KEYS[code])) : undefined)
    }
  })

  return {
    email: [
      {
        validator: (_rule, value: string, callback) => {
          const code = checkEmail(value)
          callback(code ? new Error(t(VALIDATION_MESSAGE_KEYS[code])) : undefined)
        }
      }
    ],
    smtpHost: [host()],
    imapHost: [host()],
    smtpPort: [port()],
    imapPort: [port()],
    smtpUser: [required(t('common.validation.required'))],
    imapUser: [required(t('common.validation.required'))],
    // Write-only: only validated when the operator types a new password.
    password: [
      {
        validator: (_rule, value: string, callback) =>
          callback(value && value.length < 8 ? new Error(t('settings.smtp.passwordMin')) : undefined)
      }
    ]
  }
}
