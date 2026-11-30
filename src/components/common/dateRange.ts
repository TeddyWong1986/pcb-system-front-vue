/** Custom date range check (DateRangePicker; also usable by pages). ISO dates YYYY-MM-DD compare lexically. */
export type RangeCheck = 'ok' | 'incomplete' | 'order'

export function checkRange(from: string, to: string): RangeCheck {
  if (!from || !to) return 'incomplete'
  return from > to ? 'order' : 'ok'
}
