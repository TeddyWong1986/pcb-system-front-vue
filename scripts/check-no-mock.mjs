// T02 completion check: a production build (VITE_USE_MOCK=false) must not contain mock code or demo data.
// Usage: npm run build && npm run check:no-mock
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const DIST = 'dist'
const FORBIDDEN = ['[DEMO] Sample Electronics', 'Mock adapter: no handler', 'pcb.mock.v2']

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

let files
try {
  files = walk(DIST).filter((f) => /\.(js|mjs|css|html|map)$/.test(f))
} catch {
  console.error(`check-no-mock: "${DIST}" not found — run "npm run build" first`)
  process.exit(2)
}

const hits = []
for (const f of files) {
  const text = readFileSync(f, 'utf8')
  for (const s of FORBIDDEN) if (text.includes(s)) hits.push(`${f}: "${s}"`)
}

if (hits.length) {
  console.error(`check-no-mock: FAILED — mock code found in the production build:\n  ${hits.join('\n  ')}`)
  process.exit(1)
}
console.log(`check-no-mock: OK — ${files.length} files scanned, no mock code or demo data`)
