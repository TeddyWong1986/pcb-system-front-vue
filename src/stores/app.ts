import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import i18n, { type AppLocale } from '@/i18n'

export const useAppStore = defineStore('app', () => {
  // ----- Sidebar -----
  const storedCollapsed = localStorage.getItem('pcb.sidebarCollapsed') === '1'
  const sidebarCollapsed = ref(storedCollapsed)
  const autoCollapsed = ref(false)

  function toggleSidebar(): void {
    sidebarCollapsed.value = !sidebarCollapsed.value
    localStorage.setItem('pcb.sidebarCollapsed', sidebarCollapsed.value ? '1' : '0')
  }

  function setSidebarCollapsed(value: boolean, persistent = true): void {
    sidebarCollapsed.value = value
    if (persistent) localStorage.setItem('pcb.sidebarCollapsed', value ? '1' : '0')
  }

  // ----- Language -----
  const language = ref<AppLocale>((localStorage.getItem('pcb.language') as AppLocale) || 'en')

  function setLanguage(locale: AppLocale): void {
    language.value = locale
    localStorage.setItem('pcb.language', locale)
    i18n.global.locale.value = locale
  }

  watch(language, (v) => {
    localStorage.setItem('pcb.language', v)
  })

  return {
    sidebarCollapsed,
    autoCollapsed,
    toggleSidebar,
    setSidebarCollapsed,
    language,
    setLanguage
  }
})
