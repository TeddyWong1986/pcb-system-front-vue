// T06 completion check: the `echarts` chunk contains only the chart types the app registers
// (line, bar, pie) and the size is reported for VUE-PROGRESS.md.
// Usage: npm run build && npm run check:bundle
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const ASSETS = join('dist', 'assets')
const USED = ['line', 'bar', 'pie']
const UNUSED = ['radar', 'scatter', 'effectScatter', 'map', 'tree', 'treemap', 'graph', 'gauge', 'funnel', 'parallel', 'sankey', 'boxplot', 'candlestick', 'heatmap', 'pictorialBar', 'themeRiver', 'sunburst', 'custom', 'lines']

let files
try {
  files = readdirSync(ASSETS).filter((f) => f.endsWith('.js'))
} catch {
  console.error(`check-bundle: "${ASSETS}" not found — run "npm run build" first`)
  process.exit(2)
}

const kb = (n) => `${(n / 1024).toFixed(2)} kB`
const rows = files
  .map((f) => {
    const buf = readFileSync(join(ASSETS, f))
    return { file: f, size: statSync(join(ASSETS, f)).size, gzip: gzipSync(buf).length }
  })
  .sort((a, b) => b.size - a.size)

console.log('Chunk sizes (raw / gzip):')
for (const r of rows) console.log(`  ${r.file.padEnd(48)} ${kb(r.size).padStart(12)} ${kb(r.gzip).padStart(12)}`)

const echarts = files.filter((f) => /^echarts[-.]/.test(f))
if (!echarts.length) {
  console.error(
    'check-bundle: no echarts-*.js chunk found. Until T07 no production page uses a chart; build with the gallery:\n' +
      '  PowerShell:  $env:VITE_ENABLE_GALLERY="true"; npm run build:only; npm run check:bundle; Remove-Item Env:VITE_ENABLE_GALLERY'
  )
  process.exit(1)
}
const text = echarts.map((f) => readFileSync(join(ASSETS, f), 'utf8')).join('\n')
const has = (t) => text.includes(`"series.${t}"`) || text.includes(`'series.${t}'`) || text.includes(`\`series.${t}\``)
const missing = USED.filter((t) => !has(t))
const extra = UNUSED.filter(has)
console.log(`echarts chunk: ${echarts.join(', ')} — registered series found: ${USED.filter(has).join(', ') || 'none'}`)
if (extra.length) {
  console.error(`check-bundle: FAILED — unused chart types in the echarts chunk: ${extra.join(', ')}`)
  process.exit(1)
}
if (missing.length) console.warn(`check-bundle: note — not detected by name (minifier may have changed it): ${missing.join(', ')}`)
console.log('check-bundle: OK — echarts chunk contains no unregistered chart types')
