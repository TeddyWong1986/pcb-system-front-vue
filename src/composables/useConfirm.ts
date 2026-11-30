/**
 * Promise-based confirmation (VUE-IMPLEMENTATION-TASKS T05; prototype components.js `UI.confirm`).
 *
 *   const confirm = useConfirm()
 *   if (await confirm({ message: 'Archive this company?', danger: true, confirmText: 'Archive' })) …
 *
 * Resolves `true` only on the confirm button; Cancel, the close button, Esc and a click on the mask
 * resolve `false`. One dialog at a time: opening a new one cancels the pending one.
 * Rendered by components/common/ConfirmDialog.vue (mounted once in App.vue).
 */
import { shallowRef } from 'vue'

export interface ConfirmOptions {
  title?: string
  message: string
  /** Secondary text under the message (plain text). */
  detail?: string
  confirmText?: string
  cancelText?: string
  /** Red confirm button + danger icon (delete / archive / cancel / merge). */
  danger?: boolean
}

export interface PendingConfirm {
  id: number
  options: ConfirmOptions
  resolve: (value: boolean) => void
}

let nextId = 0

/** The dialog currently shown (null = none). */
export const pendingConfirm = shallowRef<PendingConfirm | null>(null)

export function settleConfirm(id: number, value: boolean): void {
  const current = pendingConfirm.value
  if (!current || current.id !== id) return
  pendingConfirm.value = null
  current.resolve(value)
}

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  if (pendingConfirm.value) settleConfirm(pendingConfirm.value.id, false)
  return new Promise<boolean>((resolve) => {
    pendingConfirm.value = { id: ++nextId, options, resolve }
  })
}

export function useConfirm(): (options: ConfirmOptions) => Promise<boolean> {
  return confirmDialog
}
