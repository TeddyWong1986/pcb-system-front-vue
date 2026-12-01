/**
 * T08: component tests for the Lead Generation shared components:
 * SourceChips (unusable sources cannot be selected), TaskProgress (no fabricated percentage
 * when the source cannot report a total) and the shared helpers.
 */
import { describe, it, expect } from 'vitest'
import { nextTick } from 'vue'
import SourceChips from '@/components/leadgen/SourceChips.vue'
import TaskProgress from '@/components/leadgen/TaskProgress.vue'
import { mountWith } from '../helpers'
import { dur, errMsg, idem, isRunning } from '@/components/leadgen/helpers'
import type { DataSourceView, CrawlTaskView } from '@/types'

function source(partial: Partial<DataSourceView>): DataSourceView {
  return {
    id: 'GOOGLE',
    name: 'Google',
    type: 'Search API via authorized provider',
    capability: 'CONNECTED',
    provider: null,
    license: null,
    credentialRef: null,
    credentialHint: null,
    rateLimit: null,
    scope: '',
    lastTestAt: null,
    lastTestResult: null,
    lastTestMessage: null,
    reason: null,
    note: '',
    enabled: true,
    usable: true,
    lastRunAt: null,
    lastRunStatus: null,
    taskCount: 0,
    ...partial
  }
}

function task(partial: Partial<CrawlTaskView>): CrawlTaskView {
  return {
    id: 'T-0001',
    searchId: 'S-0001',
    source: 'GOOGLE',
    sourceName: 'Google',
    keyword: 'PCB Manufacturer',
    countryCode: 'DE',
    countryName: 'Germany',
    limit: 100,
    status: 'RUNNING',
    attempt: 1,
    found: 0,
    stored: 0,
    duplicates: 0,
    failed: 0,
    filtered: 0,
    knowsTotal: true,
    target: 50,
    progress: 40,
    createdAt: Date.now(),
    startedAt: Date.now(),
    finishedAt: null,
    error: null,
    cancelRequested: false,
    ...partial
  }
}

describe('SourceChips (T08)', () => {
  it('renders all sources with capability tags; unusable ones are disabled with a reason title', async () => {
    const sources = [
      source({ id: 'GOOGLE', name: 'Google' }),
      source({ id: 'CUSTOMS', name: 'Customs Data', capability: 'NOT_CONFIGURED', usable: false, reason: 'No customs data vendor selected yet (TBD-14).' }),
      source({ id: 'WEBSITE', name: 'Company Website', capability: 'CONFIGURED' })
    ]
    const w = mountWith(SourceChips, { props: { sources, modelValue: [] }, global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
    await nextTick()
    const boxes = w.findAll('input[type="checkbox"]')
    expect(boxes).toHaveLength(3)
    expect((boxes[0].element as HTMLInputElement).disabled).toBe(false)
    expect((boxes[1].element as HTMLInputElement).disabled).toBe(true)
    const labels = w.findAll('.chip')
    expect(labels[1].attributes('title')).toContain('TBD-14')
    expect(w.text()).toContain('Manage data sources')
  })

  it('toggling a usable source updates the model; an unusable one cannot be checked', async () => {
    const sources = [source({}), source({ id: 'LINKEDIN', name: 'LinkedIn', capability: 'BLOCKED', usable: false })]
    const w = mountWith(SourceChips, { props: { sources, modelValue: [] }, global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
    const boxes = w.findAll('input[type="checkbox"]')
    await boxes[0].setValue(true)
    expect(w.emitted('update:modelValue')?.[0]).toEqual([['GOOGLE']])
    await boxes[1].setValue(true)
    // still only the first toggle emitted — the disabled box cannot change
    expect(w.emitted('update:modelValue')).toHaveLength(1)
  })
})

describe('TaskProgress (T08)', () => {
  it('shows the known percentage with the reported counter', () => {
    const w = mountWith(TaskProgress, { props: { task: task({ progress: 40, found: 20, target: 50 }) } })
    expect(w.text()).toContain('40%')
    expect(w.text()).toContain('20 / 50')
    expect(w.find('.tprog__indet').exists()).toBe(false)
  })

  it('uses an indeterminate bar when the source cannot report a total — never a fake percent', () => {
    const w = mountWith(TaskProgress, { props: { task: task({ knowsTotal: false, progress: null, target: null, found: 7 }) } })
    expect(w.find('.tprog__indet').exists()).toBe(true)
    expect(w.text()).toContain('7')
    expect(w.text()).not.toContain('%')
  })

  it('shows "Queued" for pending tasks', () => {
    const w = mountWith(TaskProgress, { props: { task: task({ status: 'PENDING', progress: 0 }) } })
    expect(w.text()).toContain('Queued')
  })
})

describe('Leadgen helpers (T08)', () => {
  it('dur formats elapsed seconds / minutes / hours and returns "—" without a start', () => {
    const start = 1_000_000
    expect(dur(null)).toBe('—')
    expect(dur(start, start + 45_000)).toBe('45s')
    expect(dur(start, start + 90_000)).toBe('1m 30s')
    expect(dur(start, start + 3_600_000 + 120_000)).toBe('1h 2m')
  })

  it('errMsg prefixes the code; isRunning covers PENDING and RUNNING', () => {
    expect(errMsg({ code: 409, message: 'conflict' })).toBe('[409] conflict')
    expect(errMsg(new Error('boom'))).toContain('boom')
    expect(isRunning({ status: 'PENDING' })).toBe(true)
    expect(isRunning({ status: 'RUNNING' })).toBe(true)
    expect(isRunning({ status: 'COMPLETED' })).toBe(false)
  })

  it('idem keys are unique per call', () => {
    expect(idem()).not.toBe(idem())
  })
})
