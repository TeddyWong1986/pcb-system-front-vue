import { describe, it, expect, afterEach } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { confirmDialog, pendingConfirm, settleConfirm, useConfirm } from '@/composables/useConfirm'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import { mountWith } from '../helpers'

afterEach(() => {
  if (pendingConfirm.value) settleConfirm(pendingConfirm.value.id, false)
  document.body.innerHTML = ''
})

describe('composables/useConfirm (T05)', () => {
  it('resolves with the settled value', async () => {
    const p = useConfirm()({ message: 'Archive?' })
    const id = pendingConfirm.value?.id ?? -1
    settleConfirm(id, true)
    await expect(p).resolves.toBe(true)
    expect(pendingConfirm.value).toBeNull()
  })

  it('opening a second dialog cancels the first; settling an old id is ignored', async () => {
    const first = confirmDialog({ message: 'one' })
    const firstId = pendingConfirm.value?.id ?? -1
    const second = confirmDialog({ message: 'two' })
    await expect(first).resolves.toBe(false)
    settleConfirm(firstId, true)
    expect(pendingConfirm.value?.options.message).toBe('two')
    settleConfirm(pendingConfirm.value?.id ?? -1, true)
    await expect(second).resolves.toBe(true)
  })
})

describe('components/common/ConfirmDialog (T05)', () => {
  it('renders the message as text and resolves true on Confirm', async () => {
    mountWith(ConfirmDialog, { attachTo: document.body })
    const p = confirmDialog({ message: '<b>Archive</b> [DEMO] Sample 01?', detail: 'History is kept', danger: true, confirmText: 'Archive' })
    await nextTick()
    await flushPromises()
    expect(document.body.textContent).toContain('<b>Archive</b> [DEMO] Sample 01?')
    expect(document.body.querySelector('.confirm b')).toBeNull()
    expect(document.body.textContent).toContain('History is kept')
    const ok = document.body.querySelector<HTMLButtonElement>('.confirm__ok')
    expect(ok?.textContent).toContain('Archive')
    expect(ok?.className).toContain('el-button--danger')
    ok?.click()
    await expect(p).resolves.toBe(true)
  })

  it('Cancel resolves false; × / Esc close the dialog as cancel', async () => {
    mountWith(ConfirmDialog, { attachTo: document.body })
    const p1 = confirmDialog({ message: 'Cancel me' })
    await nextTick()
    await flushPromises()
    document.body.querySelector<HTMLButtonElement>('.confirm__cancel')?.click()
    await expect(p1).resolves.toBe(false)
  })

  it('× / Esc close the dialog as cancel', async () => {
    const w = mountWith(ConfirmDialog, { attachTo: document.body })
    const p2 = confirmDialog({ message: 'Escape me' })
    await nextTick()
    await flushPromises()
    // Esc / × / mask all end in el-dialog's handleClose; happy-dom does not route Esc to it, so ask it directly.
    w.findComponent({ name: 'ElDialog' }).vm.handleClose()
    await expect(p2).resolves.toBe(false)
  })
})
