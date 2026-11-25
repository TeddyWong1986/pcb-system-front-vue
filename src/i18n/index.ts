import { createI18n } from 'vue-i18n'
import en from './en'
import zhCN from './zh-CN'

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
    en,
    'zh-CN': zhCN
  }
})

export default i18n
