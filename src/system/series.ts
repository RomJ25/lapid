import type { Incident, Summary } from './contract.ts'
import type { Category } from '../config/catalog.ts'
import { HOUR } from '../insights/time.ts'
export type Sample = { hour: number; value: number; item: Incident }
export const relative = (row: Incident) => (row.peak / row.def.limits[0]) * 100
// Different units never share a raw axis. The combined chart expresses
// each hour's highest reading as a percentage of that metric's first limit.
export function series(summary: Summary, category: Category | undefined): Sample[] {
  if (category)
    return (summary.grouped.get(category.id) || []).map((item) => ({
      hour: item.hour,
      value: item.peak,
      item,
    }))
  const result = new Map<number, Sample>()
  for (const group of summary.grouped.values())
    for (const item of group) {
      const value = relative(item)
      const old = result.get(item.hour)
      if (!old || value > old.value) result.set(item.hour, { hour: item.hour, value, item })
    }
  return [...result.values()].sort((a, b) => a.hour - b.hour)
}
export function nearest(data: Sample[], ts: number) {
  let l = 0,
    h = data.length
  while (l < h) {
    const m = (l + h) >>> 1
    if (data[m].hour < ts) l = m + 1
    else h = m
  }
  if (l > 0 && (l === data.length || ts - data[l - 1].hour <= data[l].hour - ts)) return l - 1
  return l
}
export function geometry(data: Sample[], x: (h: number) => number, y: (value: number) => number) {
  let line = '',
    isolated = ''
  // A missing hour breaks the line even when compressed to sub-pixel width.
  data.forEach((p, i) => {
    const left = i > 0 && data[i - 1].hour + HOUR === p.hour
    const right = data[i + 1]?.hour === p.hour + HOUR
    const coords = Number(x(p.hour).toFixed(2)) + ' ' + Number(y(p.value).toFixed(2))
    if (left || right) line += (left ? 'L' : 'M') + coords
    else isolated += 'M' + coords + 'h0.01'
  })
  return { line, isolated }
}
// Divide the upper bound into four equal, readable tick intervals, including
// fractional percentages. Keep headroom above the largest sample or limit.
export function axisMax(data: Sample[], threshold: number) {
  const peak = data.reduce((v, p) => Math.max(v, p.value), threshold)
  if (peak <= 0) return 1
  // A jump from a 400 to an 800 axis for a 364% reading wastes half the plot.
  // Choose readable quarter steps with at least 8% breathing space.
  const step = (peak * 1.08) / 4
  const decade = 10 ** Math.floor(Math.log10(step))
  const unit =
    [1, 1.2, 1.5, 1.75, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10].find(
      (v) => v * decade >= step,
    ) ?? 10
  return Number((4 * unit * decade).toPrecision(12))
}
export function buckets(data: Sample[], max: number) {
  const bins = Array.from({ length: 10 }, (_, i) => ({
    lo: (i * max) / 10,
    hi: ((i + 1) * max) / 10,
    count: 0,
    alerts: 0,
    indices: [] as number[],
  }))
  data.forEach((p, i) => {
    // Compare against the same bounds used by the open range picker.
    const b = bins.find((b) => p.value < b.hi) ?? bins[9]
    b.count++
    if (p.item?.severity) b.alerts++
    b.indices.push(i)
  })
  return bins
}

// When several hours share a pixel, render one peak. Picking must use exactly
// these indices, otherwise a neighboring, low sample can hide the visible peak.
type Scale = (value: number) => number
export function markerIndices(data: Sample[], x: Scale, spacing = 3) {
  const byPixel = new Map<number, number>()
  data.forEach((p, i) => {
    if (!p.item.severity && data.length >= 100) return
    const slot = Math.floor(x(p.hour) / spacing),
      last = byPixel.get(slot)
    if (last === undefined || p.value >= data[last].value) byPixel.set(slot, i)
  })
  return [...byPixel.values()]
}
export function hitMarker(
  data: Sample[],
  markers: number[],
  x: Scale,
  y: Scale,
  px: number,
  py: number,
  radius = 6,
) {
  let minDistance = radius ** 2,
    found = -1
  for (const idx of markers) {
    const p = data[idx],
      dx = x(p.hour) - px
    if (Math.abs(dx) > radius) continue
    const distance = dx * dx + (y(p.value) - py) ** 2
    if (distance <= minDistance) {
      minDistance = distance
      found = idx
    }
  }
  return found
}
