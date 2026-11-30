<template>
  <div class="gsearch" :class="{ 'gsearch--open': open }">
    <Search class="gsearch__icon" :size="14" aria-hidden="true" />
    <input
      ref="inputEl"
      v-model="term"
      class="gsearch__input"
      type="search"
      role="combobox"
      autocomplete="off"
      :placeholder="t('common.layout.searchPlaceholder')"
      :aria-label="t('common.layout.searchLabel')"
      :aria-expanded="open"
      aria-controls="gsearch-listbox"
      aria-autocomplete="list"
      :aria-activedescendant="activeId"
      @focus="open = term.trim() !== ''"
      @blur="onBlur"
      @keydown="onKeydown"
    />
    <kbd class="gsearch__kbd" aria-hidden="true">Ctrl K</kbd>

    <div v-show="open" id="gsearch-listbox" class="gsearch__dropdown" role="listbox" :aria-label="t('common.layout.searchLabel')">
      <template v-if="pages.length">
        <div class="gsearch__title" role="presentation">{{ t('common.layout.searchPages') }}</div>
        <button
          v-for="(r, i) in pages"
          :id="r.id"
          :key="r.id"
          type="button"
          role="option"
          tabindex="-1"
          class="gsearch__item"
          :class="{ hl: i === highlight }"
          :aria-selected="i === highlight"
          @mousedown.prevent="pick(i)"
        >
          <ChevronRight :size="14" aria-hidden="true" />
          <span class="gsearch__text">{{ r.label }}<small>{{ r.sub }}</small></span>
        </button>
      </template>

      <div class="gsearch__title" role="presentation">
        {{ t('common.layout.searchCompanies') }}<template v-if="mockMode"> · {{ t('common.layout.searchDemo') }}</template>
      </div>
      <div v-if="companyState === 'loading'" class="gsearch__state" role="status">{{ t('common.layout.searchLoading') }}</div>
      <div v-else-if="companyState === 'error'" class="gsearch__state gsearch__state--error" role="alert">
        {{ t('common.layout.searchError') }}<template v-if="companyError">: {{ companyError }}</template>
        <button type="button" class="gsearch__retry" @mousedown.prevent="runCompanySearch">{{ t('common.layout.retry') }}</button>
      </div>
      <template v-else>
        <button
          v-for="(r, i) in companies"
          :id="r.id"
          :key="r.id"
          type="button"
          role="option"
          tabindex="-1"
          class="gsearch__item"
          :class="{ hl: i + pages.length === highlight }"
          :aria-selected="i + pages.length === highlight"
          @mousedown.prevent="pick(i + pages.length)"
        >
          <Building2 :size="14" aria-hidden="true" />
          <span class="gsearch__text">{{ r.label }}<small>{{ r.sub }}</small></span>
        </button>
      </template>
      <div v-if="companyState === 'done' && results.length === 0" class="gsearch__state">
        {{ t('common.layout.searchNoResults', { term: term.trim() }) }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Global search (prototype app.js `bindGlobalSearch`): Ctrl/⌘+K focuses, pages are matched locally,
 * companies via GET /companies?keyword= (debounced 250 ms), ↑ / ↓ / Enter / Esc.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Building2, ChevronRight, Search } from 'lucide-vue-next'
import { companiesApi } from '@/api/modules/companies'
import { toApiError } from '@/api/errors'
import {
  MAX_COMPANY_RESULTS,
  SEARCH_DEBOUNCE_MS,
  isSearchShortcut,
  moveHighlight,
  searchPages,
  type SearchResult
} from './globalSearch'

const { t } = useI18n()
const router = useRouter()
const mockMode = import.meta.env.VITE_USE_MOCK === 'true'

const inputEl = ref<HTMLInputElement | null>(null)
const term = ref('')
const open = ref(false)
const highlight = ref(0)
const companies = ref<SearchResult[]>([])
const companyState = ref<'idle' | 'loading' | 'done' | 'error'>('idle')
const companyError = ref('')

const pages = computed(() => searchPages(term.value, (k) => t(k)))
const results = computed(() => [...pages.value, ...(companyState.value === 'done' ? companies.value : [])])
const activeId = computed(() => (open.value ? results.value[highlight.value]?.id : undefined))

let timer: ReturnType<typeof setTimeout> | null = null
let controller: AbortController | null = null

function cancelPending(): void {
  if (timer !== null) clearTimeout(timer)
  timer = null
  controller?.abort()
  controller = null
}

async function runCompanySearch(): Promise<void> {
  const q = term.value.trim()
  cancelPending()
  if (!q) return
  const ctl = new AbortController()
  controller = ctl
  companyState.value = 'loading'
  try {
    const page = await companiesApi.list({ keyword: q, size: MAX_COMPANY_RESULTS }, { signal: ctl.signal })
    if (ctl.signal.aborted) return
    companies.value = page.records.map((c): SearchResult => ({
      id: `gs-company-${c.id}`,
      kind: 'company',
      label: c.companyName,
      sub: c.domain,
      to: `/crm/companies/${c.id}`
    }))
    companyState.value = 'done'
  } catch (e: unknown) {
    if (ctl.signal.aborted) return
    companyError.value = toApiError(e).message
    companyState.value = 'error'
  }
}

watch(term, (value) => {
  highlight.value = 0
  cancelPending()
  if (!value.trim()) {
    open.value = false
    companies.value = []
    companyState.value = 'idle'
    return
  }
  open.value = true
  companyState.value = 'loading'
  timer = setTimeout(() => void runCompanySearch(), SEARCH_DEBOUNCE_MS)
})

function close(): void {
  open.value = false
}

function onBlur(): void {
  setTimeout(close, 120)
}

function pick(index: number): void {
  const r = results.value[index]
  if (!r) return
  close()
  term.value = ''
  inputEl.value?.blur()
  void router.push(r.to)
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'ArrowDown') {
    open.value = term.value.trim() !== ''
    highlight.value = moveHighlight(highlight.value, 1, results.value.length)
    e.preventDefault()
  } else if (e.key === 'ArrowUp') {
    highlight.value = moveHighlight(highlight.value, -1, results.value.length)
    e.preventDefault()
  } else if (e.key === 'Enter') {
    if (open.value) {
      pick(highlight.value)
      e.preventDefault()
    }
  } else if (e.key === 'Escape') {
    close()
    inputEl.value?.blur()
  }
}

function onShortcut(e: KeyboardEvent): void {
  if (!isSearchShortcut(e)) return
  e.preventDefault()
  inputEl.value?.focus()
  inputEl.value?.select()
}

onMounted(() => document.addEventListener('keydown', onShortcut))
onBeforeUnmount(() => {
  cancelPending()
  document.removeEventListener('keydown', onShortcut)
})

defineExpose({ focus: () => inputEl.value?.focus() })
</script>

<style scoped>
.gsearch {
  position: relative;
  width: 280px;
  max-width: 32vw;
  flex: none;
}
.gsearch__icon {
  position: absolute;
  left: 10px;
  top: 10px;
  color: var(--pcb-text-muted);
}
.gsearch__input {
  width: 100%;
  height: 34px;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius-sm);
  padding: 0 60px 0 32px;
  background: var(--pcb-bg);
  text-overflow: ellipsis;
  outline: none;
}
.gsearch__input:focus {
  border-color: var(--pcb-primary);
  background: #fff;
  box-shadow: 0 0 0 2px var(--pcb-primary-50);
}
.gsearch__input::-webkit-search-cancel-button {
  display: none;
}
.gsearch__kbd {
  position: absolute;
  right: 8px;
  top: 8px;
  font-size: 11px;
  color: var(--pcb-text-secondary);
  border: 1px solid var(--pcb-border);
  border-radius: 4px;
  padding: 0 4px;
  background: #fff;
  font-family: var(--font);
}
.gsearch__dropdown {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  min-width: 340px;
  max-width: calc(100vw - 32px);
  max-height: 70vh;
  overflow-y: auto;
  background: #fff;
  border: 1px solid var(--pcb-border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-lg);
  padding: 6px;
  z-index: 50;
}
.gsearch__title {
  font-size: 11px;
  color: var(--pcb-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 6px 10px;
}
.gsearch__item {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  background: none;
  border-radius: var(--radius-sm);
  cursor: pointer;
  text-align: left;
  font-size: 13.5px;
}
.gsearch__item:hover,
.gsearch__item.hl {
  background: var(--pcb-bg);
}
.gsearch__text {
  min-width: 0;
  overflow-wrap: anywhere;
}
.gsearch__text small {
  display: block;
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
}
.gsearch__state {
  padding: 8px 10px;
  font-size: 12.5px;
  color: var(--pcb-text-secondary);
}
.gsearch__state--error {
  color: var(--pcb-danger);
}
.gsearch__retry {
  margin-left: 8px;
  border: 0;
  background: none;
  color: var(--pcb-primary);
  cursor: pointer;
  padding: 0;
}

@media (max-width: 1100px) {
  .gsearch {
    width: 200px;
  }
}
@media (max-width: 767px) {
  .gsearch {
    display: none;
  }
}
</style>
