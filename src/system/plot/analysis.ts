import { HOUR, zone } from '../../insights/time.ts'
import type { Row } from '../contract.ts'
import type { Sample } from '../series.ts'
import { fit, lengthOf, peakIndex, type WindowHours, type Frame } from './model.ts'

export type Reference = { lo: number; hi: number; days: number }
export type ReferenceMap = Map<number, Reference>
const local = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
})
const byNumber = (a: number, b: number) => a - b
function median(sorted: number[]) {
  const i = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[i] : (sorted[i] + sorted[i - 1]) / 2
}
function percentile(sorted: number[], q: number) {
  return sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)]
}

// Compare the hourly maximum to prior civil days at this same local hour.
// Both instances of a repeated hour use the same history. A day contributes
// at most once (the higher peak if the clock was turned back).
export function references(rows: readonly Row[], category: string, start: number): ReferenceMap {
  const result: ReferenceMap = new Map()
  const windows = Array.from({ length: 24 }, () => new Map<number, number>())
  const history = rows
    .filter((r) => r.category === category && r.hour >= start - 28 * 25 * HOUR)
    .sort((a, b) => a.hour - b.hour)
  for (const row of history) {
    const parts = Object.fromEntries(local.formatToParts(row.hour).map((p) => [p.type, +p.value]))
    const day = Date.UTC(parts.year, parts.month - 1, parts.day) / (24 * HOUR)
    const days = windows[parts.hour]
    for (const d of days.keys()) if (day - d > 28) days.delete(d)
    if (row.hour >= start) {
      const past = [...days]
        .filter(([d]) => d < day)
        .map(([, v]) => v)
        .sort(byNumber)
      if (past.length >= 7)
        result.set(row.hour, {
          lo: percentile(past, 0.1),
          hi: percentile(past, 0.9),
          days: past.length,
        })
    }
    days.set(day, Math.max(row.peak, days.get(day) ?? 0))
  }
  return result
}
export function describe(data: Sample[]) {
  if (!data.length) return
  const sorted = data.map((d) => d.value).sort(byNumber)
  return {
    median: median(sorted),
    p95: percentile(sorted, 0.95),
    peak: data[peakIndex(data)],
    alerts: data.reduce((n, s) => n + Number(s.item.severity > 0), 0),
  }
}

// No boundary interpolation. A gap is always an interval of absent hours.
export function gaps(data: Sample[], view: WindowHours) {
  const missing: WindowHours[] = []
  let next = view.from
  for (const s of data) {
    if (s.hour > next) missing.push({ from: next, to: s.hour - HOUR })
    next = s.hour + HOUR
  }
  if (next <= view.to) missing.push({ from: next, to: view.to })
  return missing
}
export function observedWindow(data: Sample[], full: WindowHours) {
  if (!data.length) return full
  return fit(full, data[0].hour, 1 + (data[data.length - 1].hour - data[0].hour) / HOUR)
}
export function resolution(p: Frame) {
  if (p.pitch >= 2.5 || lengthOf(p.view) < 48) return 1
  return [2, 3, 6, 12, 24, 48, 72, 96, 168].find((n) => n * p.pitch >= 5) ?? 168
}

export type Block = {
  from: number
  to: number
  low: number
  high: number
  middle: number
  peak: Sample
  avg: number
  count: number
}
// Aggregate display geometry only. Raw samples remain available for picking,
// statistics, tables and distributions. Never span a missing hour.
export function groupSamples(data: Sample[], stride: number): Block[][] {
  const runs: Block[][] = []
  let run: Block[] = []
  for (let i = 0; i < data.length; ) {
    if (!i || data[i - 1].hour + HOUR !== data[i].hour) {
      run = []
      runs.push(run)
    }
    const bucket = Math.floor(data[i].hour / HOUR / stride)
    let j = i + 1
    while (
      j < data.length &&
      data[j].hour === data[j - 1].hour + HOUR &&
      Math.floor(data[j].hour / HOUR / stride) === bucket
    )
      j++
    const rows = data.slice(i, j)
    const values = rows.map((r) => r.value).sort(byNumber)
    const count = rows.length
    run.push({
      from: data[i].hour,
      to: data[j - 1].hour,
      low: values[0],
      high: values[count - 1],
      middle: median(values),
      peak: rows[peakIndex(rows)],
      count,
      avg:
        rows.reduce((sum, r) => sum + r.item.total, 0) /
        rows.reduce((sum, r) => sum + r.item.checks, 0),
    })
    i = j
  }
  return runs
}
// The range of a block holds for its own hours only. Draw it as a step: a slope
// between two blocks would suggest values that nobody measured.
export function bandPath(p: Frame, runs: readonly Block[][]) {
  let path = ''
  for (const run of runs) {
    let upper = '',
      lower = ''
    for (const b of run) {
      const l = round(Math.max(p.left, p.x(b.from) - p.pitch / 2)),
        r = round(Math.min(p.right, p.x(b.to) + p.pitch / 2))
      upper += (upper ? 'L' : 'M') + l + ' ' + round(p.y(b.high)) + 'H' + r
      lower = 'L' + r + ' ' + round(p.y(b.low)) + 'H' + l + lower
    }
    path += upper + lower + 'Z'
  }
  return path
}
export const round = (x: number) => Number(x.toFixed(2))
// Closed polygons for uninterrupted runs. The lower and upper boundaries use
// the same x positions. Hourly intervals are steps, not invented data points.
export function referencePath(p: Frame, data: Sample[], refs: ReferenceMap) {
  let result = '',
    upper = '',
    lower = '',
    prev = -Infinity
  const close = () => {
    if (upper) result += 'M' + upper + lower + 'Z'
    upper = ''
    lower = ''
  }
  for (const s of data) {
    const band = refs.get(s.hour)
    if (!band) continue
    if (prev + HOUR !== s.hour) close()
    const center = p.x(s.hour)
    const l = round(Math.max(p.left, center - p.pitch / 2)),
      r = round(Math.min(p.right, center + p.pitch / 2))
    const a = round(p.y(band.hi)),
      b = round(p.y(band.lo))
    upper += (upper ? 'L' : '') + l + ' ' + a + 'H' + r
    lower = 'L' + r + ' ' + b + 'H' + l + lower
    prev = s.hour
  }
  close()
  return result
}
