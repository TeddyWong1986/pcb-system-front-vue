import { createI18n } from 'vue-i18n'
// Messages are composed from per-module files under locales/{en,zh-CN}/ (VUE-IMPLEMENTATION-TASKS §1.6).
// Each module file exports an object whose top-level key is the module namespace.
import enCommon from './locales/en/common'
import enMenu from './locales/en/menu'
import enDashboard from './locales/en/dashboard'
import enLeadgen from './locales/en/leadgen'
import enDatacenter from './locales/en/datacenter'
import enCrm from './locales/en/crm'
import enEmail from './locales/en/email'
import enFollowup from './locales/en/followup'
import enAi from './locales/en/ai'
import enSales from './locales/en/sales'
import enAnalytics from './locales/en/analytics'
import enSettings from './locales/en/settings'
import zhCNCommon from './locales/zh-CN/common'
import zhCNMenu from './locales/zh-CN/menu'
import zhCNDashboard from './locales/zh-CN/dashboard'
import zhCNLeadgen from './locales/zh-CN/leadgen'
import zhCNDatacenter from './locales/zh-CN/datacenter'
import zhCNCrm from './locales/zh-CN/crm'
import zhCNEmail from './locales/zh-CN/email'
import zhCNFollowup from './locales/zh-CN/followup'
import zhCNAi from './locales/zh-CN/ai'
import zhCNSales from './locales/zh-CN/sales'
import zhCNAnalytics from './locales/zh-CN/analytics'
import zhCNSettings from './locales/zh-CN/settings'

export const SUPPORTED_LOCALES = [
  { value: 'en', label: 'English' },
  { value: 'zh-CN', label: '简体中文' }
] as const

export type AppLocale = (typeof SUPPORTED_LOCALES)[number]['value']

function storedLocale(): AppLocale {
  try {
    return localStorage.getItem('pcb.language') === 'zh-CN' ? 'zh-CN' : 'en'
  } catch {
    return 'en'
  }
}

export const messages = {
  en: { ...enCommon, ...enMenu, ...enDashboard, ...enLeadgen, ...enDatacenter, ...enCrm, ...enEmail, ...enFollowup, ...enAi, ...enSales, ...enAnalytics, ...enSettings },
  'zh-CN': {
    ...zhCNCommon,
    ...zhCNMenu,
    ...zhCNDashboard,
    ...zhCNLeadgen,
    ...zhCNDatacenter,
    ...zhCNCrm,
    ...zhCNEmail,
    ...zhCNFollowup,
    ...zhCNAi,
    ...zhCNSales,
    ...zhCNAnalytics,
    ...zhCNSettings
  }
}

const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: storedLocale(),
  fallbackLocale: 'en',
  missingWarn: false,
  fallbackWarn: false,
  messages
})

export default i18n
