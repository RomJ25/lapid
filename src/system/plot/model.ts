import { HOUR, dateKey, hourlyClock, midnights } from '../../insights/time.ts'
import { axisMax, hitMarker, nearest, type Sample } from '../series.ts'
import type { Incident, Summary } from '../contract.ts'

export type WindowHours = { from: number; to: number }
export const lengthOf = ({ from, to }: WindowHours) => Math.round((to - from) / HOUR) + 1
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
// All extents are inclusive and aligned on actual UTC hours. Local clock changes
// affect labels only. The global clock remains the sole data filter.
export function fit(full: WindowHours, from: number, count: number): WindowHours {
  const n = Math.min(lengthOf(full), Math.max(2, Math.round(count)))
  const width = (n - 1) * HOUR
  const first = clamp(Math.round(from / HOUR) * HOUR, full.from, full.to - width)
  return { from: first, to: first + width }
}
export function zoom(full: WindowHours, view: WindowHours, factor: number, anchor?: number) {
  const n = lengthOf(view),
    next = Math.min(lengthOf(full), Math.max(2, Math.round(n * factor)))
  const center = anchor ?? (view.from + view.to) / 2
  const at = clamp((center - view.from) / Math.max(HOUR, view.to - view.from), 0, 1)
  return fit(full, center - at * (next - 1) * HOUR, next)
}
export function byHour(summary: Summary, hour: number) {
  const values: Incident[] = []
  for (const points of summary.grouped.values()) {
    let a = 0,
      b = points.length
    while (a < b) {
      const k = (a + b) >>> 1
      if (points[k].hour < hour) a = k + 1
      else b = k
    }
    if (points[a]?.hour === hour) values.push(points[a])
  }
  return values.sort(
    (a, b) =>
      b.peak / b.def.limits[0] - a.peak / a.def.limits[0] || a.category.localeCompare(b.category),
  )
}
export function scaleTop(points: Sample[], threshold: number, showLimit: boolean) {
  const max = points.reduce((n, p) => Math.max(n, p.value), 0)
  // Quiet metrics can be several orders of magnitude below their warning level.
  // Use the measured range by default and explicitly label any off-scale threshold.
  return axisMax(points, !showLimit && max > 0 && max < threshold * 0.38 ? max : threshold)
}
const fixed = (v: number) => Number(v.toFixed(2))
type XY = [number, number]
const valueAt = (s: Sample) => s.value
export function trace(
  samples: Sample[],
  x: (h: number) => number,
  y: (v: number) => number,
  bottom: number,
  value = valueAt,
) {
  let line = '',
    area = '',
    isolated = ''
  let group: XY[] = []
  function flush() {
    if (!group.length) return
    if (group.length === 1) {
      isolated += 'M' + group[0].join(' ') + 'h.01'
      group = []
      return
    }
    // Keep both extrema of busy pixels in time order. Picking still sees every
    // source sample. Do this within runs only, so it never bridges a missing hour.
    let seq = group
    if (group.length > 3 * (group.at(-1)![0] - group[0][0])) {
      seq = []
      for (let i = 0; i < group.length; ) {
        let j = i,
          low = i,
          high = i
        while (j < group.length && Math.floor(group[j][0]) === Math.floor(group[i][0])) {
          if (group[j][1] < group[low][1]) low = j
          if (group[j][1] > group[high][1]) high = j
          j++
        }
        const keep = new Set([i, Math.min(low, high), Math.max(low, high), j - 1])
        for (const k of keep) seq.push(group[k])
        i = j
      }
    }
    // Shape-preserving Hermite interpolation. Both tangents at a local
    // extremum are zero. No spline-generated spikes can cross the alert line.
    const slopes = seq.slice(1).map(([u, v], i) => (v - seq[i][1]) / (u - seq[i][0] || 1))
    const tangent = (i: number) => {
      const a = slopes[i - 1] || 0,
        b = slopes[i] || 0
      return a * b > 0 ? (2 * a * b) / (a + b) : 0
    }
    let d = 'M' + seq[0].join(' ')
    for (let i = 1; i < seq.length; i++) {
      const [a, b] = seq[i - 1],
        [u, v] = seq[i],
        dx = (u - a) / 3
      d +=
        u - a < 3 || seq.length === 2
          ? 'L' + u + ' ' + v
          : 'C' +
            [a + dx, b + dx * tangent(i - 1), u - dx, v - dx * tangent(i), u, v]
              .map(fixed)
              .join(' ')
    }
    line += d
    area += d + 'V' + bottom + 'H' + seq[0][0] + 'Z'
    group = []
  }
  samples.forEach((p, i) => {
    if (i && samples[i - 1].hour + HOUR !== p.hour) flush()
    group.push([fixed(x(p.hour)), fixed(y(value(p)))])
  })
  flush()
  return { line, area, isolated }
}
// Date labels name whole days, so their gridlines must stand on local midnight.
// Cadences are anchored to the calendar: panning slides the same dates along.
const weekday = (d: Date) => d.getUTCDay()
const dayIndex = (d: Date) => d.getTime() / (24 * HOUR)
const monthDay = (d: Date) => d.getUTCDate()
const cadences: ((d: Date) => boolean)[] = [
  () => true,
  (d) => dayIndex(d) % 2 === 0,
  (d) => dayIndex(d) % 3 === 0,
  (d) => weekday(d) === 0,
  (d) => monthDay(d) === 1 || monthDay(d) === 15,
  (d) => monthDay(d) === 1,
  (d) => monthDay(d) === 1 && d.getUTCMonth() % 2 === 0,
  (d) => monthDay(d) === 1 && d.getUTCMonth() % 3 === 0,
]
function dateTicks(view: WindowHours, x: (h: number) => number, gap: number) {
  const days = midnights(view.from, view.to)
  let chosen: number[] = []
  for (const keep of cadences) {
    chosen = days.filter((d) => keep(d.date)).map((d) => d.at)
    if (chosen.every((h, i) => !i || x(h) - x(chosen[i - 1]) >= gap)) break
  }
  // A window with a single midnight still needs both of its ends named.
  if (chosen.length < 2)
    for (const edge of [view.from, view.to])
      if (chosen.every((h) => Math.abs(x(h) - x(edge)) >= gap && dateKey(h) !== dateKey(edge)))
        chosen.push(edge)
  return chosen.sort((a, b) => a - b)
}
export function frame(
  width: number,
  height: number,
  view: WindowHours,
  top: number,
  hist = false,
  rootScale = false,
  low = 0,
) {
  const short = height < 220
  const n = lengthOf(view)
  const date = n > 96 || (short && n > 48)
  const subtitle = !hist && !short && !date && dateKey(view.from) !== dateKey(view.to)
  const labels = Math.min(
    n,
    Math.max(2, Math.min(10, 1 + Math.floor((width - 90) / 86))),
  )
  const left = width < 460 ? 46 : 62,
    right = width - (width < 460 ? 21 : 30),
    head = short ? 14 : rootScale && !hist ? 29 : 23,
    bottom = height - (subtitle ? 50 : 33)
  const pad = Math.min(36, (right - left) / Math.max(2, n * 2))
  const pitch = (right - left - 2 * pad) / Math.max(1, n - 1)
  const x = (h: number) =>
    n === 1 ? (left + right) / 2 : left + pad + (pitch * (h - view.from)) / HOUR
  // A square-root axis preserves zero and expands smaller signals. The grid
  // uses the exact inverse. All other layers share y, including hit testing.
  const sqrt = !hist && rootScale && low === 0
  const y = (v: number) =>
    bottom - (bottom - head) * (sqrt ? Math.sqrt(v / top) : (v - low) / (top - low))
  const pin = (v: number) => clamp(y(v), head, bottom)
  const tickValue = (ratio: number) => low + (top - low) * (sqrt ? ratio ** 2 : ratio)

  // Prefer a regular cadence over alternating gaps caused by rounded positions.
  // Keep the two ends, including a civil-clock jump or repeated local hour.
  const step =
    [1, 2, 3, 4, 6, 8, 12, 24, 48, 72, 120, 168, 336, 504, 672, 1344].find(
      (v) => v >= (n - 1) / Math.max(1, labels - 1),
    ) ?? n
  let hours = [view.from]
  if (date) hours = dateTicks(view, x, clamp(width * 0.1, 52, 84))
  else {
    const spacing = Math.min(63, pitch * step * 0.82)
    for (let h = view.from + step * HOUR; h < view.to; h += step * HOUR)
      if (x(view.to) - x(h) >= spacing) hours.push(h)
    if (n > 1) hours.push(view.to)
  }
  const ticks = hours.map((h, i) => {
    const dayChange = i > 0 && dateKey(h) !== dateKey(hours[i - 1])
    return {
      h,
      x: x(h),
      label: date ? dateKey(h) : hourlyClock(h),
      // The end of the window is not the start of its day. It gets no gridline.
      edge: date && hourlyClock(h) !== '00:00',
      sub: subtitle && (i === 0 || dayChange) ? dateKey(h) : '',
    }
  })
  return {
    sqrt,
    low,
    pin,
    tickValue,
    left,
    right,
    head,
    bottom,
    pitch,
    top,
    x,
    y,
    ticks,
    width,
    height,
    view,
  }
}
export type Frame = ReturnType<typeof frame>
export function pick(
  p: Frame,
  data: Sample[],
  markers: number[],
  px: number,
  py: number,
  touch: boolean,
  resolve?: (hour: number, y: number) => Sample | undefined,
) {
  const radius = touch ? 23 : 13
  if (
    !data.length ||
    px < p.left - radius ||
    px > p.right + radius ||
    py < p.head - radius ||
    py > p.bottom + radius
  )
    return -1
  const hit = hitMarker(data, markers, p.x, p.pin, px, py, radius)
  if (hit !== -1) return hit
  let best = -1
  const time = p.view.from + ((px - p.x(p.view.from)) / p.pitch) * HOUR
  const found = nearest(data, time)
  const distance = Math.abs(px - p.x(data[found].hour))
  // A narrow empty hour must not acquire a reading from the opposite edge.
  if (distance > Math.min(52, p.pitch / 2) + 0.001) return -1
  // When the individual hours are narrower than one pixel, prefer the point
  // under the pointer over an adjacent dip that shares the same x coordinate.
  if (p.pitch >= 3) return found
  let score = Infinity
  for (
    let j = Math.max(0, found - Math.ceil(3 / p.pitch));
    j <= Math.min(data.length - 1, found + Math.ceil(3 / p.pitch));
    j++
  ) {
    if (Math.abs(data[found].hour - data[j].hour) !== Math.abs(found - j) * HOUR) continue
    const candidate = resolve ? resolve(data[j].hour, py) : data[j]
    if (!candidate) continue
    const d = Math.abs(p.x(candidate.hour) - px) * 2 + Math.abs(p.pin(candidate.value) - py)
    if (d < score) {
      score = d
      best = j
    }
  }
  return best < 0 ? found : best
}
export function axisNumber(n: number) {
  if (n >= 1000000) return Number((n / 1000000).toFixed(1)) + 'M'
  if (n >= 10000) return Number((n / 1000).toFixed(1)) + 'k'
  return String(Number(n.toFixed(4)))
}

// Snap the drag to hours, never to the nearest observation. Selecting a gap
// must yield that empty interval instead of a reading from a different time.
export function hourAt(p: Frame, x: number) {
  const offset = Math.round((x - p.x(p.view.from)) / p.pitch)
  return clamp(p.view.from + offset * HOUR, p.view.from, p.view.to)
}

export function dragWindow(p: Frame, x1: number, x2: number): WindowHours | undefined {
  const from = hourAt(p, Math.min(x1, x2))
  const to = hourAt(p, Math.max(x1, x2))
  if (from === to || (from === p.view.from && to === p.view.to)) return
  return { from, to }
}

export function peakIndex(data: Sample[]) {
  if (!data.length) return -1
  let best = 0
  for (let i = 1; i < data.length; i++) if (data[i].value >= data[best].value) best = i
  return best
}

// A short leader keeps the peak label away from the stroke. It is safe to
// use the space above a maximum, including a maximum at either end.
export function peakLabel(p: Frame, sample: Sample, text: string) {
  if (sample.value < p.low || sample.value > p.top) return
  const x = p.x(sample.hour),
    y = p.y(sample.value)
  const width = Math.max(56, Math.ceil(text.length * 8.1 + 24))
  const height = 25
  const left = clamp(x - width / 2, p.left + 1, p.right - width + 3)
  const top = Math.max(2, y - height - (p.height < 280 ? 9 : 15))
  if (width > p.right - p.left || top + height + 8 > y || p.height < 172) return
  return { x, y, width, height, left, top, join: clamp(x, left + 12, left + width - 12) }
}

export type Spot = { left: number; top: number; far?: boolean }
// Choose where a readout rests. The first spot is the expected one and keeps a
// head start, so the tip does not hop around for a marginal gain. A spot marked
// far only wins when a nearer one would cover a point that has to stay visible.
export function placeTip(
  p: Pick<Frame, 'width' | 'height' | 'bottom'>,
  size: { width: number; height: number },
  spots: Spot[],
  drawn: XY[],
  keep: XY[] = [],
) {
  const inside = (s: Spot, [x, y]: XY, m: number) =>
    x > s.left - m && x < s.left + size.width + m && y > s.top - m && y < s.top + size.height + m
  // Leave the time labels readable whenever the tip fits above them.
  const floor = (size.height + 8 <= p.bottom ? p.bottom : p.height) - size.height - 4
  let best = spots[0],
    lowest = Infinity
  spots.forEach((spot, i) => {
    const s = {
      ...spot,
      left: clamp(spot.left, 6, Math.max(6, p.width - size.width - 6)),
      top: clamp(spot.top, 4, Math.max(4, floor)),
    }
    const hidden = drawn.reduce((n, at) => n + Number(inside(s, at, 0)), 0)
    const cost =
      (100 * hidden * (i ? 1 : 0.65)) / Math.max(1, drawn.length) +
      (spot.far ? 200 : 0) +
      i / 10 +
      1000 * keep.filter((at) => inside(s, at, 8)).length
    if (cost < lowest) {
      lowest = cost
      best = s
    }
  })
  return best
}

// When several hours share a pixel, preserve the observed values as separate
// short strokes. No horizontal segment is drawn across an unobserved hour.
export function denseMarks(data: Sample[], p: Frame, value = valueAt) {
  let stems = '',
    dots = ''
  for (const sample of data) {
    const x = fixed(p.x(sample.hour)),
      y = fixed(p.y(value(sample)))
    stems += 'M' + x + ' ' + y + 'V' + p.bottom
    dots += 'M' + x + ' ' + y + 'h.01'
  }
  return { stems, dots }
}
