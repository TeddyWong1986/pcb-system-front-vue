/**
 * Header notifications (T03). Loaded when the shell mounts, when the dropdown opens and after a
 * demo-data reset. A failed load keeps the error for the dropdown (with Retry); the badge is hidden
 * rather than showing a stale or invented number.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { dashboardApi } from '@/api/modules/dashboard'
import { toApiError, type ApiError } from '@/api/errors'
import type { NotificationItem } from '@/types'

export const useNotificationsStore = defineStore('notifications', () => {
  const items = ref<NotificationItem[]>([])
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  const loaded = ref(false)
  let inflight: Promise<void> | null = null

  /** Number on the bell badge (one per notification entry, like the prototype). */
  const count = computed(() => (error.value ? 0 : items.value.length))

  function load(): Promise<void> {
    if (inflight) return inflight
    loading.value = true
    inflight = dashboardApi
      .listNotifications()
      .then((data) => {
        items.value = data
        error.value = null
        loaded.value = true
      })
      .catch((e: unknown) => {
        error.value = toApiError(e)
      })
      .finally(() => {
        loading.value = false
        inflight = null
      })
    return inflight
  }

  return { items, loading, error, loaded, count, load }
})
