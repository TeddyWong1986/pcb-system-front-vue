import { createI18n } from 'vue-i18n'
// T00: messages composed from per-module files under locales/{en,zh-CN}/.
// Later tasks add more module files (menu, dashboard, ...) and spread them here.
import enCommon from './locales/en/common'
import zhCNCommon from './locales/zh-CN/common'

export const SUPPORTED_LOCALES = [
  { value: 'en', label: 'English' },
  { value: 'zh-CN', label: '简体中文' }
] as const

export type AppLocale = (typeof SUPPORTED_LOCALES)[number]['value']

const storedLocale = (localStorage.getItem('pcb.language') as AppLocale) || 'en'

const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: storedLocale,
  fallbackLocale: 'en',
  missingWarn: false,
  fallbackWarn: false,
  messages: {
    en: {
      ...enCommon
    },
    'zh-CN': {
      ...zhCNCommon
    }
  }
})

export default i18n
