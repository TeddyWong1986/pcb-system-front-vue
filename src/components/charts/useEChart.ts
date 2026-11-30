/**
 * Mount / update / resize / dispose an ECharts instance (T06).
 * - init on mount, `setOption(option, { notMerge: true })` whenever the option changes;
 * - ResizeObserver on the container (window resize, sidebar collapse, drawer open …), throttled
 *   to one resize per animation frame; window `resize` as a fallback when ResizeObserver is absent;
 * - keep-alive: resize again when the page is re-activated (it may have been hidden at size 0);
 * - unmount: observer disconnected, listeners removed, `chart.dispose()` — no leaked instances.
 */
import { onActivated, onBeforeUnmount, onMounted, shallowRef, watch, type Ref } from 'vue'
import { createChart, type ChartInstance, type ChartOption } from './echarts'

export type ChartEventHandler = (params: unknown) => void

export interface UseEChart {
  chart: Readonly<Ref<ChartInstance | null>>
  resize(): void
}

export function useEChart(
  el: Readonly<Ref<HTMLElement | null>>,
  option: Readonly<Ref<ChartOption | null>>,
  events: Record<string, ChartEventHandler> = {}
): UseEChart {
  const chart = shallowRef<ChartInstance | null>(null)
  let observer: ResizeObserver | null = null
  let frame: number | null = null
  /** Last option object given to setOption (mount and the first watch run must not apply it twice). */
  let applied: ChartOption | null = null

  function resize(): void {
    if (frame !== null) return
    const run = (): void => {
      frame = null
      chart.value?.resize()
    }
    if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(run)
    else run()
  }

  function apply(): void {
    if (!el.value || !option.value) return
    if (!chart.value) {
      chart.value = createChart(el.value)
      applied = null
      for (const [name, handler] of Object.entries(events)) chart.value.on(name, handler)
    }
    if (applied === option.value) return
    applied = option.value
    chart.value.setOption(option.value, { notMerge: true })
  }

  function dispose(): void {
    if (frame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
    frame = null
    observer?.disconnect()
    observer = null
    window.removeEventListener('resize', resize)
    if (chart.value) {
      for (const name of Object.keys(events)) chart.value.off(name)
      chart.value.dispose()
      chart.value = null
    }
    applied = null
  }

  function observe(): void {
    if (!el.value) return
    if (typeof ResizeObserver === 'function') {
      if (!observer) observer = new ResizeObserver(resize)
      observer.observe(el.value)
    } else {
      window.removeEventListener('resize', resize)
      window.addEventListener('resize', resize)
    }
  }

  onMounted(() => {
    apply()
    observe()
  })

  // The element may appear later (v-if after loading / empty → data); the option changes with the data.
  watch([el, option], ([node], [oldNode]) => {
    if (!node) {
      dispose()
      return
    }
    if (oldNode && node !== oldNode && chart.value) dispose()
    apply()
    observe()
  })

  onActivated(resize)
  onBeforeUnmount(dispose)

  return { chart, resize }
}
