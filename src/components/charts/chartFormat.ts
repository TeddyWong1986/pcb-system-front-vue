/** Locale-aware date labels for charts (follows the UI language). */
import { useI18n } from 'vue-i18n'

export interface ChartDates {
  /** "Nov 25" / "11月25日" */
  formatDay(iso: string): string
  /** "Tue, Nov 25" / "11月25日周二" */
  formatDayLong(iso: string): string
}

export function chartDates(locale: string): ChartDates {
  const safe = (iso: string, opts: Intl.DateTimeFormatOptions): string => {
    const d = new Date(iso)
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(locale, opts)
  }
  return {
    formatDay: (iso) => safe(iso, { month: 'short', day: 'numeric' }),
    formatDayLong: (iso) => safe(iso, { weekday: 'short', month: 'short', day: 'numeric' })
  }
}

export function useChartDates(): ChartDates {
  const { locale } = useI18n()
  return {
    formatDay: (iso) => chartDates(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US').formatDay(iso),
    formatDayLong: (iso) => chartDates(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US').formatDayLong(iso)
  }
}
