import { clamp } from './model.ts'
import type { Sample } from '../series.ts'

export type Bounds = { low: number; high: number }
export type VerticalRequest = 'center' | 'limit' | { bounds: Bounds; full: number }
export type Handle = 'low' | 'high' | 'pan'
export const clean = (x: number) => Number(x.toPrecision(10))
export const spanOf = (a: Bounds) => a.high - a.low
// Only labels are rounded. The axis, off-screen counts, hit testing and
// keyboard controls always use the actual bounds, including on a square-root axis.
export function boundLabel(value: number, span: number) {
  const digits = span > 0 ? clamp(2 - Math.floor(Math.log10(span)), 2, 10) : 2
  return String(Number(value.toFixed(digits)))
}
export function normalBounds(low: number, high: number, full: number): Bounds {
  const min = full / 1_000_000
  if (!Number.isFinite(low) || !Number.isFinite(high)) return { low: 0, high: full }
  const span = clamp(Math.abs(high - low), min, full)
  const start = clamp(Math.min(low, high), 0, full - span)
  return { low: clean(start), high: clean(start + span) }
}
export function moveBound(b: Bounds, mode: Handle, delta: number, full: number): Bounds {
  const min = full / 1_000_000
  if (mode === 'high') return normalBounds(b.low, clamp(b.high + delta, b.low + min, full), full)
  if (mode === 'low') return normalBounds(clamp(b.low + delta, 0, b.high - min), b.high, full)
  const low = clamp(b.low + delta, 0, full - spanOf(b))
  return normalBounds(low, low + spanOf(b), full)
}
// This is a display window over the visible hourly peaks. The historical
// reference is separate and has no effect on this calculation or on alerts.
export function centerBounds(values: readonly number[], full: number): Bounds {
  if (!values.length) return { low: 0, high: full }
  const ordered = [...values].sort((a, b) => a - b)
  const at = (f: number) => {
    const pos = (ordered.length - 1) * f
    const i = Math.floor(pos)
    return ordered[i] + (pos - i) * (ordered[Math.ceil(pos)] - ordered[i])
  }
  const a = at(0.1),
    b = at(0.9)
  if (!b) return { low: 0, high: full }
  const padding = Math.max((b - a) * 0.16, full / 1_000_000, b * 0.025)
  const decade = 10 ** Math.floor(Math.log10((b - a + 2 * padding) / 4))
  // Prefer a zero baseline if it costs little detail. Use the first round step
  // whose four divisions hold the central observations inside the full scale.
  for (const scale of [1, 10])
    for (const unit of [1, 2, 2.5, 5]) {
      const step = unit * scale * decade
      const start = Math.max(0, Math.floor(clean((a - padding) / step)) * step)
      const low = start < (b + padding) * 0.2 ? 0 : start
      const high = clean(low + 4 * step)
      if (high >= b + padding)
        return high > full ? { low: 0, high: full } : { low: clean(low), high }
    }
  return { low: 0, high: full }
}

export function verticalDomain(
  request: VerticalRequest,
  data: Sample[],
  top: number,
  limit: number,
) {
  if (request === 'center') {
    return {
      full: top,
      bounds: centerBounds(
        data.map((d) => d.value),
        top,
      ),
    }
  }
  if (request === 'limit') {
    const full = Math.max(top, limit * 1.5)
    return { full, bounds: { low: clean(0.75 * limit), high: clean(1.25 * limit) } }
  }
  // A manual choice remains in physical units during refreshes. The reference
  // can grow when a new peak arrives, but never loses the selected interval.
  const full = Math.max(top, request.full, request.bounds.high)
  return { full, bounds: request.bounds }
}

// Keep a representative timestamp for each edge mark. These are display
// marks only. The number of off-screen hours always comes from source rows.
export function edges(samples: Sample[], range: Bounds, x: (h: number) => number) {
  const up = new Map<number, number>(),
    down = new Map<number, number>()
  let above = 0,
    below = 0
  samples.forEach((s, i) => {
    const high = s.value > range.high
    if (!high && s.value >= range.low) return
    if (high) above++
    else below++
    const slots = high ? up : down
    const k = Math.floor(x(s.hour) / 12)
    const prev = slots.get(k)
    if (
      prev === undefined ||
      (high ? s.value >= samples[prev].value : s.value <= samples[prev].value)
    )
      slots.set(k, i)
  })
  return { above, below, indices: [...up.values(), ...down.values()] }
}
