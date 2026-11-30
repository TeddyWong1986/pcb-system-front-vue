/** Shared mounting helper for component tests (T05): i18n (English), Element Plus, Pinia. */
import { mount, type ComponentMountingOptions } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ElementPlus from 'element-plus'
import type { Component } from 'vue'
import i18n from '@/i18n'

export function mountWith<C extends Component>(component: C, options: ComponentMountingOptions<C> = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  i18n.global.locale.value = 'en'
  const global = options.global ?? {}
  return mount(component, {
    ...options,
    global: { ...global, plugins: [pinia, i18n, ElementPlus, ...(global.plugins ?? [])] }
  } as ComponentMountingOptions<C>)
}

/** Wait for timers / promises chains of a few ticks. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}
