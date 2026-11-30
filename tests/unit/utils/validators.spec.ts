import { describe, it, expect } from 'vitest'
import {
  VALIDATION_MESSAGE_KEYS,
  checkEmail,
  checkHost,
  checkHttpsUrl,
  checkNotPastDate,
  checkPort,
  isPrivateHost,
  isValidEmail
} from '@/utils/validators'
import en from '@/i18n/locales/en/common'
import zh from '@/i18n/locales/zh-CN/common'

describe('utils/validators (T01)', () => {
  it('email syntax', () => {
    expect(isValidEmail('buyer@sample-electronics.example')).toBe(true)
    expect(isValidEmail('  sales@demo.example  ')).toBe(true)
    expect(isValidEmail('no-at-sign.example')).toBe(false)
    expect(isValidEmail('a@b')).toBe(false)
    expect(checkEmail('')).toBe('required')
    expect(checkEmail('', false)).toBeNull()
  })

  it('rejects IP literals, localhost and private suffixes as hosts (SSRF)', () => {
    expect(isPrivateHost('localhost')).toBe(true)
    expect(isPrivateHost('127.0.0.1')).toBe(true)
    expect(isPrivateHost('8.8.8.8')).toBe(true)
    expect(isPrivateHost('::1')).toBe(true)
    expect(isPrivateHost('mail.corp.local')).toBe(true)
    expect(isPrivateHost('db.internal')).toBe(true)
    expect(isPrivateHost('nas.lan')).toBe(true)
    expect(isPrivateHost('smtp.example.com')).toBe(false)
    expect(checkHost('192.168.1.10')).toBe('privateHost')
    expect(checkHost('smtp.internal')).toBe('privateHost')
    expect(checkHost('smtp')).toBe('invalidHost')
    expect(checkHost('SMTP.Example.com')).toBeNull()
    expect(checkHost('')).toBe('required')
  })

  it('https URL: scheme, syntax and private hosts', () => {
    expect(checkHttpsUrl('https://api.provider.example/v1')).toBeNull()
    expect(checkHttpsUrl('http://api.provider.example')).toBe('httpsRequired')
    expect(checkHttpsUrl('not a url')).toBe('invalidUrl')
    expect(checkHttpsUrl('https://localhost:8443')).toBe('privateHost')
    expect(checkHttpsUrl('https://10.0.0.5/v1')).toBe('privateHost')
    expect(checkHttpsUrl('https://[::1]/')).toBe('privateHost')
    expect(checkHttpsUrl('https://llm.internal/')).toBe('privateHost')
  })

  it('port range 1–65535', () => {
    expect(checkPort(587)).toBeNull()
    expect(checkPort('993')).toBeNull()
    expect(checkPort(0)).toBe('invalidPort')
    expect(checkPort(65536)).toBe('invalidPort')
    expect(checkPort('25.5')).toBe('invalidPort')
    expect(checkPort('')).toBe('required')
  })

  it('date must not be in the past (local day, today allowed)', () => {
    const now = new Date(2026, 10, 25, 15, 30)
    expect(checkNotPastDate('2026-11-25', now)).toBeNull()
    expect(checkNotPastDate('2026-11-26', now)).toBeNull()
    expect(checkNotPastDate('2026-11-24', now)).toBe('dateInPast')
    expect(checkNotPastDate(new Date(2026, 10, 25, 0, 1), now)).toBeNull()
    expect(checkNotPastDate('2026-02-30', now)).toBe('invalidDate')
    expect(checkNotPastDate('', now)).toBe('required')
  })

  it('every validation code has an en and zh-CN message', () => {
    for (const key of Object.values(VALIDATION_MESSAGE_KEYS)) {
      const leaf = key.replace('common.validation.', '') as keyof typeof en.common.validation
      expect(en.common.validation[leaf]).toBeTruthy()
      expect(zh.common.validation[leaf]).toBeTruthy()
    }
  })
})
