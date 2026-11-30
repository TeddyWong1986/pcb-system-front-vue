import { describe, it, expect } from 'vitest'
import { CSV_BOM, buildCsvFile, csvCell, guardFormula, toCsv, type CsvColumn } from '@/utils/export'

interface Row {
  name: string
  note: string | null
  qty?: number
}

const columns: CsvColumn<Row>[] = [
  { key: 'name', label: 'Company' },
  { key: 'note', label: 'Note' },
  { key: 'qty', label: 'Qty', value: (r) => r.qty }
]

describe('utils/export — CSV (T01)', () => {
  it('prefixes formula-like cells with an apostrophe (= + - @ TAB CR)', () => {
    expect(guardFormula('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(guardFormula('+1')).toBe("'+1")
    expect(guardFormula('-2+3')).toBe("'-2+3")
    expect(guardFormula('@cmd')).toBe("'@cmd")
    expect(guardFormula('\tTAB')).toBe("'\tTAB")
    expect(guardFormula('\rCR')).toBe("'\rCR")
    expect(guardFormula('Normal = text')).toBe('Normal = text')
  })

  it('quotes every cell and doubles embedded quotes', () => {
    expect(csvCell('plain')).toBe('"plain"')
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"')
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"')
    expect(csvCell(null)).toBe('""')
    expect(csvCell(undefined)).toBe('""')
    expect(csvCell(42)).toBe('"42"')
  })

  it('applies the guard and quoting together', () => {
    expect(csvCell('=HYPERLINK("http://x.example")')).toBe('"\'=HYPERLINK(""http://x.example"")"')
  })

  it('builds header + rows with CRLF and column value accessors', () => {
    const rows: Row[] = [
      { name: '[DEMO] Sample Electronics 01', note: '=1+1', qty: 3 },
      { name: 'B', note: null }
    ]
    expect(toCsv(columns, rows)).toBe(
      ['"Company","Note","Qty"', '"[DEMO] Sample Electronics 01","\'=1+1","3"', '"B","",""'].join('\r\n')
    )
  })

  it('starts the file with a UTF-8 BOM exactly once', () => {
    const file = buildCsvFile(columns, [{ name: 'Ä', note: null }])
    expect(file.startsWith(CSV_BOM)).toBe(true)
    expect(file.charCodeAt(0)).toBe(0xfeff)
    expect(file.slice(1).includes(CSV_BOM)).toBe(false)
  })
})
