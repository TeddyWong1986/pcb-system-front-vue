import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { ElCheckbox, ElDrawer, ElInput, ElSelect } from 'element-plus'
import { ApiError } from '@/api/errors'
import { useAppStore } from '@/stores/app'
import CompanySelector from '@/components/common/CompanySelector.vue'
import ContactSelector from '@/components/common/ContactSelector.vue'
import DetailDrawer from '@/components/common/DetailDrawer.vue'
import ExportDialog from '@/components/common/ExportDialog.vue'
import ImportDialog from '@/components/common/ImportDialog.vue'
import { mountWith } from '../helpers'

const list = vi.fn()
vi.mock('@/api/modules/companies', () => ({
  companiesApi: { list: (...args: unknown[]) => list(...args), listContacts: vi.fn() }
}))
const downloadCsv = vi.fn()
vi.mock('@/utils/export', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/export')>()
  return { ...actual, downloadCsv: (...args: unknown[]) => downloadCsv(...args) }
})

beforeEach(() => {
  list.mockReset()
  downloadCsv.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('DetailDrawer', () => {
  it('renders title and body when open; closing emits update:modelValue false', async () => {
    const w = mountWith(DetailDrawer, { props: { modelValue: true, title: '[DEMO] Sample 01' }, slots: { default: '<p class="body">Details</p>' }, attachTo: document.body })
    await flushPromises()
    expect(document.body.textContent).toContain('[DEMO] Sample 01')
    expect(document.body.querySelector('.body')?.textContent).toBe('Details')
    w.findComponent(ElDrawer).vm.$emit('update:modelValue', false)
    expect(w.emitted('update:modelValue')?.[0]).toEqual([false])
  })
  it('is full width on narrow screens', async () => {
    const w = mountWith(DetailDrawer, { props: { modelValue: false, title: 'X' } })
    expect(w.findComponent(ElDrawer).props('size')).toBe('520px')
    useAppStore().setViewportWidth(390)
    await w.vm.$nextTick()
    expect(w.findComponent(ElDrawer).props('size')).toBe('100%')
  })
})

describe('ExportDialog', () => {
  const columns = [
    { key: 'name', label: 'Company' },
    { key: 'note', label: 'Note' }
  ]
  it('exports the selected columns of the current rows and closes', async () => {
    const getRows = vi.fn(() => Promise.resolve([{ name: '[DEMO] A', note: '=1+1' }]))
    const w = mountWith(ExportDialog, { props: { modelValue: true, columns, getRows, filename: 'companies.csv' }, attachTo: document.body })
    await flushPromises()
    expect(document.body.textContent).toContain('TBD-24')
    expect(w.findAllComponents(ElCheckbox)).toHaveLength(2)
    const exportBtn = [...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes('Export'))
    exportBtn?.click()
    await flushPromises()
    expect(getRows).toHaveBeenCalledTimes(1)
    expect(downloadCsv).toHaveBeenCalledWith('companies.csv', [{ key: 'name', label: 'Company' }, { key: 'note', label: 'Note' }], [{ name: '[DEMO] A', note: '=1+1' }])
    expect(w.emitted('exported')?.[0]).toEqual([1])
    expect(w.emitted('update:modelValue')?.[0]).toEqual([false])
  })
  it('refuses to export without a column', async () => {
    const getRows = vi.fn(() => Promise.resolve([]))
    const w = mountWith(ExportDialog, { props: { modelValue: true, columns, getRows }, attachTo: document.body })
    await flushPromises()
    for (const c of w.findAllComponents(ElCheckbox)) c.vm.$emit('update:modelValue', false)
    w.findComponent({ name: 'ElCheckboxGroup' }).vm.$emit('update:modelValue', [])
    await flushPromises()
    ;[...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes('Export'))?.click()
    await flushPromises()
    expect(document.body.textContent).toContain('Select at least one column')
    expect(getRows).not.toHaveBeenCalled()
  })
})

describe('ImportDialog', () => {
  function setFile(content: string, name = 'companies.csv'): void {
    const input = document.body.querySelector<HTMLInputElement>('input[type=file]')
    if (!input) throw new Error('no file input')
    const file = new File([content], name, { type: 'text/csv' })
    Object.defineProperty(input, 'files', { configurable: true, value: [file] })
    input.dispatchEvent(new Event('change'))
  }
  async function fill(w: ReturnType<typeof mountWith>): Promise<void> {
    w.findComponent(ElInput).vm.$emit('update:modelValue', 'Trade show 2026')
    w.findAllComponents(ElSelect)[0].vm.$emit('update:modelValue', 'Own records')
    await flushPromises()
  }
  it('shows the legal-source warning and required columns', async () => {
    mountWith(ImportDialog, { props: { modelValue: true }, attachTo: document.body })
    await flushPromises()
    expect(document.body.textContent).toContain('Only import data with a legal source')
    expect(document.body.textContent).toContain('company_name, website, country_code')
  })
  it('pre-check requires source, licence and file', async () => {
    const w = mountWith(ImportDialog, { props: { modelValue: true }, attachTo: document.body })
    await flushPromises()
    await (w.vm as unknown as { precheck: () => Promise<void> }).precheck()
    await flushPromises()
    const text = document.body.textContent ?? ''
    expect(text).toContain('Enter where the data comes from')
    expect(text).toContain('Select the licence basis')
    expect(text).toContain('Choose a file')
  })
  it('accepts a valid semicolon CSV with aliases; rejects a non-UTF-8 file', async () => {
    const w = mountWith(ImportDialog, { props: { modelValue: true, headerAliases: { company: 'company_name' } }, attachTo: document.body })
    await flushPromises()
    await fill(w)
    setFile('\uFEFFCompany;Website;Country Code\n[DEMO] A;https://a.example;DE\n[DEMO] B;=cmd;FR')
    await (w.vm as unknown as { precheck: () => Promise<void> }).precheck()
    await flushPromises()
    expect(document.body.textContent).toContain('Rows: 2 · Columns: 3 · Delimiter “;”')
    expect(document.body.textContent).toContain('1 row(s) contain formula-like values')

    setFile('company_name,website,country_code\nM\uFFFDller,https://m.example,DE')
    await (w.vm as unknown as { precheck: () => Promise<void> }).precheck()
    await flushPromises()
    expect(document.body.textContent).toContain('File rejected — nothing was imported.')
    expect(document.body.textContent).toContain('not valid UTF-8')
  })
})

describe('CompanySelector', () => {
  const company = { id: 1001, companyName: '[DEMO] Sample Electronics 01', domain: 'demo01.example', countryCode: 'DE' }
  it('debounces the remote search (250 ms) and only sends the last term', async () => {
    vi.useFakeTimers()
    list.mockResolvedValue({ records: [company], total: 1, page: 1, size: 10 })
    const w = mountWith(CompanySelector, { props: { modelValue: null } })
    const vm = w.vm as unknown as { search: (q: string) => void; options: unknown[]; state: string }
    vm.search('sam')
    vm.search('sample')
    await vi.advanceTimersByTimeAsync(249)
    expect(list).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await flushPromises()
    expect(list).toHaveBeenCalledTimes(1)
    expect(list.mock.calls[0][0]).toEqual({ keyword: 'sample', size: 10 })
    expect(vm.options).toHaveLength(1)
    expect(vm.state).toBe('done')
  })
  it('selecting emits the id and the company; empty term does not search; errors are shown', async () => {
    vi.useFakeTimers()
    list.mockResolvedValueOnce({ records: [company], total: 1, page: 1, size: 10 }).mockRejectedValueOnce(new ApiError({ code: 503, message: 'down' }))
    const w = mountWith(CompanySelector, { props: { modelValue: null } })
    const vm = w.vm as unknown as { search: (q: string) => void; state: string }
    vm.search('   ')
    await vi.advanceTimersByTimeAsync(300)
    expect(list).not.toHaveBeenCalled()
    vm.search('demo')
    await vi.advanceTimersByTimeAsync(250)
    await flushPromises()
    w.findComponent(ElSelect).vm.$emit('update:modelValue', 1001)
    expect(w.emitted('update:modelValue')?.[0]).toEqual([1001])
    expect(w.emitted('select')?.[0]).toEqual([company])
    vm.search('fail')
    await vi.advanceTimersByTimeAsync(250)
    await flushPromises()
    expect(vm.state).toBe('error')
  })
})

describe('ContactSelector', () => {
  const contacts = [
    { id: 1, name: '[DEMO] Anna', email: 'anna@demo.example' },
    { id: 2, name: '[DEMO] Ben', email: null }
  ]
  it('is disabled without a company and loads contacts once a company is set', async () => {
    const loader = vi.fn(() => Promise.resolve(contacts))
    const w = mountWith(ContactSelector, { props: { companyId: null, modelValue: null, loader } })
    expect(w.findComponent(ElSelect).props('disabled')).toBe(true)
    expect(w.findComponent(ElSelect).props('placeholder')).toBe('Select a company first')
    expect(loader).not.toHaveBeenCalled()
    await w.setProps({ companyId: 1001 })
    await flushPromises()
    expect(loader).toHaveBeenCalledWith(1001)
    expect((w.vm as unknown as { options: unknown[] }).options).toHaveLength(2)
    expect(w.findComponent(ElSelect).props('disabled')).toBe(false)
  })
  it('changing the company clears the selection; a failed load is reported', async () => {
    const loader = vi.fn().mockResolvedValueOnce(contacts).mockRejectedValueOnce(new ApiError({ code: 501, message: 'no handler' }))
    const w = mountWith(ContactSelector, { props: { companyId: 1001, modelValue: 1, loader } })
    await flushPromises()
    await w.setProps({ companyId: 1002 })
    await flushPromises()
    expect(w.emitted('update:modelValue')?.[0]).toEqual([null])
    expect((w.vm as unknown as { state: string }).state).toBe('error')
  })
})
