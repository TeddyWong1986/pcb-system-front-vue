/**
 * T19 i18n completeness check (VUE-IMPLEMENTATION-TASKS §5 T19).
 *
 * Usage: npm run i18n:check
 *
 * 1. Compares the key sets of every en / zh-CN locale module and lists
 *    missing keys (en has, zh-CN lacks) and extra keys (zh-CN has, en lacks).
 * 2. Scans every .vue template under src for bare English text:
 *    - text nodes outside {{ t('…') }} interpolations,
 *    - static attribute values of text-bearing attributes (title, placeholder, …).
 *    Whitelist: brand / protocol names, ALL-CAPS enum values, units, URLs,
 *    and known Element Plus prop constants (they are not user-visible text).
 *
 * Exit code 1 when anything is found, 0 when the locale set is complete.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const SRC = join(ROOT, 'src')
const LOCALES = join(SRC, 'i18n', 'locales')

const MODULES = [
  'common',
  'menu',
  'dashboard',
  'leadgen',
  'datacenter',
  'crm',
  'email',
  'followup',
  'ai',
  'sales',
  'analytics',
  'settings'
] as const

type Locale = 'en' | 'zh-CN'

// ---------------------------------------------------------------- keys ----

function flatten(obj: unknown, prefix = ''): string[] {
  const keys: string[] = []
  if (obj !== null && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const path = prefix ? `${prefix}.${k}` : k
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) keys.push(...flatten(v, path))
      else keys.push(path)
    }
  }
  return keys
}

async function loadLocale(locale: Locale): Promise<Record<string, unknown>> {
  const messages: Record<string, unknown> = {}
  for (const mod of MODULES) {
    const url = pathToFileURL(join(LOCALES, locale, `${mod}.ts`)).href
    const modExports = (await import(url)) as { default: unknown }
    messages[mod] = modExports.default
  }
  return messages
}

function diffKeys(en: string[], zh: string[]): { missing: string[]; extra: string[] } {
  const enSet = new Set(en)
  const zhSet = new Set(zh)
  return {
    missing: [...enSet].filter((k) => !zhSet.has(k)),
    extra: [...zhSet].filter((k) => !enSet.has(k))
  }
}

// ------------------------------------------------------- bare text scan --

/** Brand / protocol / currency names that stay in English in both locales. */
const BRAND_WORDS = new Set([
  'PCB', 'PCBA', 'SMTP', 'IMAP', 'API', 'B2B', 'URL', 'HTTP', 'HTTPS', 'TLS', 'SSL', 'JSON',
  'CSV', 'XLSX', 'Excel', 'Google', 'LinkedIn', 'Element', 'Plus', 'ECharts', 'Vue', 'ISO',
  'RFQ', 'AI', 'USD', 'EUR', 'GBP', 'CNY', 'JPY', 'ENIG', 'FR-4', 'RoHS', 'IPC', 'OEM', 'ODM',
  'HDI', 'MCU', 'LED', 'SMT', 'DIP', 'BGA', 'QFP', 'TBD', 'N/A', 'e.g', 'i.e', 'Ctrl+K',
  'UI', 'UX', 'QA', 'PRD', 'CRM', 'KPI', 'SSRF', 'UTF-8', 'ANSI', 'GBK', 'Windows-1252',
  'UTC', 'GMT', 'SSO', 'SLA', 'SKU', 'MOQ', 'PDF', 'PNG', 'JPG', 'SVG', 'WebP', 'HTML',
  'CSS', 'Vite', 'Playwright', 'axe-core', 'Node', 'npm', 'Vitest', 'Pinia', 'Axios',
  'Day.js', 'ZH-CN', 'EN', 'ZH', 'GB2312', 'GB18030', 'BOM', 'API-SPEC', 'DATA-SOURCE',
  'UI-PAGE-MAP', 'UI-COMPONENTS', 'SECURITY', 'EMAIL-FLOW', 'REQUIREMENTS-REVIEW',
  'UI-DESIGN-SYSTEM', 'UI-ACCEPTANCE', 'TEST-REPORT', 'TASKS', 'Intelligence', 'demo',
  'Demo', 'mock', 'Mock', 'V1', 'Phase', 'Owner', 'owner', 'T00', 'T01', 'T02', 'T03',
  'T04', 'T05', 'T06', 'T07', 'T08', 'T09', 'T10', 'T11', 'T12', 'T13', 'T14', 'T15',
  'T16', 'T17', 'T18', 'T19', 'T20'
])

/** Units and short technical tokens that are not translatable prose. */
const UNIT_WORDS = new Set([
  'ms', 'MB', 'KB', 'GB', 'TB', 'px', 'min', 'h', 'd', '°C', 'GHz', 'MHz', 'mm', 'mil',
  'oz', 'ft', 'in', 'kg', 'g', 'm²', 'V', 'A', 'W', 'Ω', '±', '%', 'n', 'N', 'pcs', 'pc'
])

/** Attributes whose static values are user-visible text. */
const TEXT_ATTRIBUTES = new Set([
  'title', 'placeholder', 'label', 'content', 'description', 'alt', 'aria-label',
  'aria-roledescription', 'aria-description', 'message', 'summary', 'text', 'hint',
  'tooltip', 'empty-text', 'confirm-button-text', 'cancel-button-text', 'error', 'info',
  'success', 'warning', 'tag', 'suffix', 'prefix', 'unit', 'header', 'footer', 'caption',
  'note', 'comment', 'detail', 'details', 'subtitle', 'content-title', 'label-title',
  'title-text', 'header-text', 'footer-text', 'placeholder-text', 'input-label',
  'form-label', 'field-label'
])

/** Attribute names that never carry user-visible text (prop constants, styling, wiring). */
const NON_TEXT_ATTRIBUTES = new Set([
  'class', 'style', 'href', 'src', 'id', 'key', 'type', 'name', 'value', 'ref', 'is',
  'slot', 'part', 'data-testid', 'data-test', 'data-cy', 'width', 'height', 'min',
  'max', 'rows', 'cols', 'align', 'span', 'offset', 'order', 'gutter', 'direction',
  'effect', 'placement', 'trigger', 'disabled', 'readonly', 'loading', 'round',
  'circle', 'plain', 'size', 'round', 'border', 'fit', 'cover', 'scroll', 'popper'
])

/** Keyboard key names shown in shortcuts (Ctrl, Shift, Alt …). */
const KEY_NAMES = new Set([
  'Ctrl', 'Shift', 'Alt', 'Enter', 'Esc', 'Tab', 'Space', 'Cmd', 'Meta', 'ArrowUp',
  'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Ins', 'Del'
])

function isWhitelistedToken(tok: string): boolean {
  const t = tok.trim()
  if (!t) return true
  if (BRAND_WORDS.has(t)) return true
  if (UNIT_WORDS.has(t)) return true
  if (KEY_NAMES.has(t)) return true
  // ALL-CAPS enum value, e.g. NEW / WON / NOT_CONFIGURED / DO_NOT_CONTACT.
  if (/^[A-Z][A-Z0-9_]*$/.test(t)) return true
  // Pure number with optional unit suffix.
  if (/^[0-9]+([.,][0-9]+)?\s*(%|ms|MB|KB|GB|TB|px|mm|mil|oz|°C|GHz|MHz)?$/.test(t)) return true
  // URL / fragment identifiers.
  if (/^(https?:|mailto:|tel:|\/|#|www\.)/.test(t)) return true
  // Component / composable identifiers in the dev gallery, e.g. PageHeader, useTable.
  if (/^[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]+)+$/.test(t)) return true
  if (/^use[A-Z][\w]+$/.test(t)) return true
  return false
}

/** Whole attribute values that are wiring, URLs or protocol names — never prose. */
function isNonProseValue(value: string): boolean {
  const v = value.trim()
  if (!v) return true
  if (/^(https?:|mailto:|tel:)/.test(v)) return true
  // Example hostnames used in SMTP/IMAP form placeholders.
  if (/^[\w.-]+\.(example\.(com|net|org)|com|cn|io|dev)$/.test(v)) return true
  // Protocol names, e.g. "OAuth 2.0".
  if (/^OAuth\b/.test(v)) return true
  // Demo sample data in the dev gallery, e.g. "[DEMO] Sample Electronics 01".
  if (/^(?:\[DEMO\] )?Sample \w+( \w+)* \d+$/.test(v)) return true
  return false
}

/** English prose token: at least two letters with at least one lowercase letter. */
function looksLikeEnglish(tok: string): boolean {
  return /[A-Za-z]{2,}/.test(tok) && /[a-z]/.test(tok)
}

/** Remove {{ … }} interpolations, honouring nested object braces. */
function stripInterpolations(text: string): string {
  let out = ''
  let i = 0
  while (i < text.length) {
    const start = text.indexOf('{{', i)
    if (start < 0) {
      out += text.slice(i)
      break
    }
    out += text.slice(i, start)
    let depth = 0
    let j = start
    for (; j < text.length; j++) {
      if (text[j] === '{') depth++
      else if (text[j] === '}') {
        depth--
        if (depth === 0) break
      }
    }
    // j points at the matching '}' of the outer pair; consume one more '}' if present.
    i = j + 1
    if (text[i] === '}') i++
  }
  return out
}

function scanTemplate(raw: string, file: string, findings: string[]): void {
  // 1. Static attribute values of text-bearing attributes (before bindings are stripped).
  const attrRe = /([@:#]?)([\w:.-]+)\s*=\s*"([^"]*)"/g
  let m: RegExpExecArray | null
  while ((m = attrRe.exec(raw)) !== null) {
    const prefix = m[1]
    const attr = m[2]
    const value = m[3]
    // Skip bindings, Vue prefixes, style/wiring attributes.
    if (prefix || attr.startsWith('v-')) continue
    if (NON_TEXT_ATTRIBUTES.has(attr)) continue
    if (value.trim().length === 0) continue
    if (isNonProseValue(value)) continue
    // CSS class lists are identifiers, not prose.
    if (/__(--|-)/.test(value) && !TEXT_ATTRIBUTES.has(attr)) continue
    const isTextAttr = TEXT_ATTRIBUTES.has(attr)
    const isLongProse = value.trim().length > 40
    if (!isTextAttr && !isLongProse) continue
    const tokens = value.split(/[\s,;:()\[\]{}]+/).filter((tk) => looksLikeEnglish(tk))
    if (tokens.some((tk) => !isWhitelistedToken(tk))) {
      findings.push(`${file}: attribute ${attr}="${value}"`)
    }
  }

  // 2. Text nodes: strip comments, interpolations, attributes, then tags.
  let text = raw.replace(/<!--[\s\S]*?-->/g, ' ')
  text = stripInterpolations(text)
  text = text.replace(/([\w:.-]+)\s*=\s*"[^"]*"/g, ' ')
  text = text.replace(/<[^>]*>/g, ' ')
  for (const tok of text.split(/\s+/)) {
    if (!tok || !looksLikeEnglish(tok)) continue
    if (isWhitelistedToken(tok)) continue
    findings.push(`${file}: text "${tok}"`)
  }
}

function walkVue(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walkVue(full, out)
    else if (name.endsWith('.vue')) out.push(full)
  }
}

// ---------------------------------------------------------------- main ----

async function main(): Promise<void> {
  const problems: string[] = []

  // --- 1. key comparison -------------------------------------------------
  const enMod = await loadLocale('en')
  const zhMod = await loadLocale('zh-CN')
  for (const mod of MODULES) {
    const { missing, extra } = diffKeys(flatten(enMod[mod]), flatten(zhMod[mod]))
    for (const k of missing) problems.push(`zh-CN missing key: ${mod}.${k}`)
    for (const k of extra) problems.push(`zh-CN extra key (not in en): ${mod}.${k}`)
  }

  // --- 2. bare English text in templates ---------------------------------
  const vueFiles: string[] = []
  walkVue(SRC, vueFiles)
  for (const file of vueFiles) {
    const raw = readFileSync(file, 'utf8')
    const start = raw.indexOf('<template>')
    const end = raw.lastIndexOf('</template>')
    if (start < 0 || end < 0) continue
    scanTemplate(raw.slice(start, end + '</template>'.length), file.replace(/\\/g, '/'), problems)
  }

  // --- report ------------------------------------------------------------
  if (problems.length === 0) {
    console.log('i18n check: 0 missing keys, 0 extra keys, 0 bare English text items.')
    console.log(`Scanned ${vueFiles.length} .vue templates and ${MODULES.length} locale modules per language.`)
    return
  }
  const missing = problems.filter((p) => p.includes('missing key'))
  const extra = problems.filter((p) => p.includes('extra key'))
  const bare = problems.filter((p) => !p.includes('key'))
  console.log(`i18n check FAILED — ${problems.length} item(s):`)
  if (missing.length) {
    console.log(`\nMissing keys in zh-CN (${missing.length}):`)
    for (const p of missing) console.log(`  ${p}`)
  }
  if (extra.length) {
    console.log(`\nExtra keys in zh-CN (${extra.length}):`)
    for (const p of extra) console.log(`  ${p}`)
  }
  if (bare.length) {
    console.log(`\nBare English text in templates (${bare.length}):`)
    for (const p of bare) console.log(`  ${p}`)
  }
  process.exitCode = 1
}

void main()
