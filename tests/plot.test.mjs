import { tracksFor, atHour, closestTrack, meterScale } from '../src/system/plot/trackModel.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { HOUR, clock, dateKey, midnights } from '../src/insights/time.ts'
import {
  byHour,
  hourAt,
  dragWindow,
  peakLabel,
  peakIndex,
  denseMarks,
  fit,
  frame,
  lengthOf,
  pick,
  placeTip,
  scaleTop,
  trace,
  zoom,
} from '../src/system/plot/model.ts'
import { markerIndices, buckets } from '../src/system/series.ts'

const at = Date.parse('2026-10-24T20:00:00Z')
const sample = (i, value) => ({
  hour: at + i * HOUR,
  value,
  item: { severity: value >= 50 ? 1 : 0 },
})
const xs = (h) => ((h - at) / HOUR) * 40
const ys = (n) => 100 - n
const full = { from: at, to: at + 23 * HOUR }

test('cubic traces pass every observation without overshooting the interval', () => {
  const values = [5, 17, 17, 63, 21, 84, 62, 49, 32, 21, 21, 20, 71]
  const d = trace(
    values.map((value, i) => sample(i, value)),
    xs,
    ys,
    100,
  )
  const curves = d.line.split('C').slice(1)
  assert.equal(curves.length, values.length - 1)
  curves.forEach((c, i) => {
    const [, a, , b, x, y] = c.split(' ').map(Number)
    assert.equal(x, (i + 1) * 40)
    assert.equal(y, 100 - values[i + 1])
    const origin = 100 - values[i]
    for (const n of [a, b]) {
      assert(n >= Math.min(origin, y) && n <= Math.max(origin, y))
    }
  })
})
test('gaps break stroke and fill, a singleton never becomes an invented segment', () => {
  const d = trace(
    [sample(0, 12), sample(1, 14), sample(5, 48), sample(9, 1), sample(10, 41)],
    xs,
    ys,
    100,
  )
  assert.equal(d.line.split('M').length - 1, 2)
  assert.equal(d.area.split('Z').length - 1, 2)
  assert.equal(d.isolated, 'M200 52h.01')
  const p = frame(920, 320, full, 100)
  assert.equal(pick(p, [sample(0, 12), sample(10, 12)], [], p.x(at + 6 * HOUR), p.y(12), false), -1)
})
test('zoom retains the anchor, clamps outside edges and never edits the full clock extent', () => {
  const n = zoom(full, full, 0.5, full.to)
  assert.equal(lengthOf(n), 12)
  assert.equal(n.to, full.to)
  assert.deepEqual(zoom(full, n, 2, n.to), full)
  assert.equal(fit(full, at - 100 * HOUR, 4).from, at)
  assert.equal(fit(full, at + 80 * HOUR, 4).to, full.to)
  assert.equal(lengthOf(zoom(full, full, 0.001)), 2)
  assert.equal(lengthOf(full), 24)
  const one = { from: at, to: at }
  assert.deepEqual(zoom(one, one, 0.5), one)
})
test('dense overview preserves extrema and picks the same peak as the visible marker', () => {
  const data = Array.from({ length: 4394 }, (_, i) =>
    sample(i, i === 1199 ? 90 : i === 1201 ? 72 : 5),
  )
  const p = frame(410, 225, { from: at, to: data.at(-1).hour }, 100)
  const result = trace(data, p.x, p.y, p.bottom)
  assert(result.line.includes(String(Number(p.y(90).toFixed(2)))))
  const indices = markerIndices(data, p.x, 14)
  assert(indices.includes(1199))
  assert.equal(pick(p, data, indices, p.x(data[1199].hour) + 1, p.y(90) - 1, true), 1199)
  assert.equal(pick(p, data, indices, p.x(data[1199].hour) + 17, p.y(90), true), 1199)
  assert.notEqual(pick(p, data, indices, p.x(data[1199].hour) + 17, p.y(90), false), 1199)
})
test('quiet series can expand to the actual threshold, zeros never collapse the axis', () => {
  assert(scaleTop([sample(0, 3)], 250, false) < 10)
  assert(scaleTop([sample(0, 3)], 250, true) >= 250)
  assert(scaleTop([sample(0, 300)], 250, false) > 300)
  assert(scaleTop([sample(0, 0)], 250, false) > 0)
})
test('combined drilldown orders different units by ratio and excludes hours without data', () => {
  const hour = at
  const make = (n, peak, limit, when = hour) => ({
    hour: when,
    category: n,
    peak,
    def: { limits: [limit] },
  })
  const rows = new Map([
    ['a', [make('a', 600, 500)]],
    ['b', [make('b', 3, 1)]],
    ['c', [make('c', 800, 1, hour - HOUR)]],
  ])
  assert.deepEqual(
    byHour({ grouped: rows }, at).map((r) => r.category),
    ['b', 'a'],
  )
  assert.deepEqual(byHour({ grouped: rows }, at + HOUR), [])
})
test('repeated local hours stay separately labeled, including the last plot tick', () => {
  const p = frame(1024, 270, { from: at + 2 * HOUR, to: at + 3 * HOUR }, 120)
  assert.equal(p.ticks.length, 2)
  assert.notEqual(p.ticks[0].label, p.ticks[1].label)
  assert(p.ticks[1].x > p.ticks[0].x)
})

test('selection snaps to real hours in either drag direction, including empty spans', () => {
  const p = frame(921, 400, full, 200)
  const a = at + HOUR * 7,
    b = at + HOUR * 14
  assert.equal(hourAt(p, -1000), full.from)
  assert.equal(hourAt(p, 2000), full.to)
  assert.deepEqual(dragWindow(p, p.x(a) + 2, p.x(b) - 2), { from: a, to: b })
  assert.deepEqual(dragWindow(p, p.x(b) - 2, p.x(a) + 2), { from: a, to: b })
  assert.equal(dragWindow(p, p.x(a), p.x(a) + 2), undefined)
  assert.equal(dragWindow(p, 0, 921), undefined)
})

test('peak tag is deterministic at tied highs and cannot clip either plot edge', () => {
  const data = [sample(0, 67), sample(7, 2), sample(23, 67)]
  assert.equal(peakIndex(data), 2)
  assert.equal(peakIndex([]), -1)
  for (const width of [270, 450, 784, 1340]) {
    const p = frame(width, 370, full, 85)
    for (const entry of [data[0], data[2]]) {
      const flag = peakLabel(p, entry, '67% · 09:00')
      assert(flag)
      assert(flag.left >= p.left && flag.left + flag.width <= p.width)
      assert(flag.top + flag.height < flag.y)
    }
    assert(!peakLabel(p, data[0], '9'.repeat(300)))
    assert(!peakLabel(frame(width, 135, full, 85), data[0], '67%'))
  }
})

test('dense fields draw separate marks for all measurements including fractions, zeros and gaps', () => {
  const points = [sample(0, 0), sample(3, 27.4), sample(22, 65)]
  const p = frame(424, 210, full, 80)
  const result = denseMarks(points, p)
  for (const path of [result.stems, result.dots]) {
    assert.equal(path.match(/M/g).length, 3)
    assert(!/[CLZ]/.test(path))
    assert(path.includes(String(Number(p.y(27.4).toFixed(2)))))
  }
})

test('a histogram interval can hold both normal and above-limit measurements', () => {
  const data = [sample(0, 49), sample(1, 50), sample(2, 58), sample(3, 99)]
  const mixed = buckets(data, 200)[2]
  assert.deepEqual(mixed.indices, [0, 1, 2])
  assert.equal(mixed.alerts, 2)
  assert.equal(mixed.count, 3)
})

test('the comparison follows the category order, respects each unit and leaves gaps empty', () => {
  const first = { id: 'a', icon: 0, limits: [250] },
    second = { id: 'b', icon: 1, limits: [1] }
  const entry = (def, peak, i = 0) => ({ def, peak, hour: at + i * HOUR, category: def.id })
  const a = entry(first, 750),
    b = entry(second, 1.3)
  const summary = {
    grouped: new Map([
      ['b', [b, entry(second, 0.25, 1)]],
      ['a', [entry(first, 1, -1), a, entry(first, 0, 2), entry(first, 15, 25)]],
    ]),
  }
  const tracks = tracksFor(summary, [first, second], full)
  assert.deepEqual(
    tracks.map((t) => t.def.id),
    ['a', 'b'],
  )
  assert.deepEqual(
    tracks[0].samples.map((s) => s.value),
    [300, 0],
  )
  assert.equal(atHour(tracks[1], at).value, 130)
  assert.equal(atHour(tracks[0], at + HOUR), undefined)
  assert.equal(atHour(tracks[0], at + 2 * HOUR).value, 0)
  const p = frame(810, 360, full, 400)
  assert.equal(closestTrack(tracks, p, at, p.y(134)).item, b)
  assert.equal(closestTrack(tracks, p, at, p.y(297)).item, a)
  assert.equal(closestTrack(tracks, p, at + 3 * HOUR, p.y(3)), undefined)
  const meter = meterScale([a, b])
  assert.equal(meter.width(a), 100)
  assert(Math.abs(meter.width(b) - 43.333333) < 1e-5)
  assert(Math.abs(meter.mark - 100 / 3) < 1e-5)
  assert.equal(meterScale([]).mark, 80)
})
test('a peak just above a decade boundary does not waste half of the canvas', () => {
  assert.equal(scaleTop([sample(0, 364)], 100, false), 400)
  assert.equal(scaleTop([sample(0, 908.87)], 250, false), 1000)
  for (let exponent = -6; exponent <= 6; exponent++) {
    for (let unit = 1; unit <= 100; unit++) {
      const value = unit * 10 ** exponent
      const top = scaleTop([sample(0, value)], value, false)
      assert(top > value && top <= value * 1.36)
    }
  }
})
test('hour ticks retain edge times, consistent cadence and legible gaps across clock windows', () => {
  for (const w of [225, 328, 553, 861, 1300])
    for (const n of [1, 2, 7, 24, 48, 97, 168, 744, 4417]) {
      const span = { from: at, to: at + (n - 1) * HOUR }
      const ticks = frame(w, 375, span, 400).ticks
      if (n <= 96) {
        assert.equal(ticks[0].h, span.from)
        assert.equal(ticks.at(-1).h, span.to)
      } else assert(ticks.length >= 2 && ticks.length <= 15, JSON.stringify({ w, n, ticks }))
      for (let i = 1; i < ticks.length; i++) {
        assert(ticks[i].x - ticks[i - 1].x >= 49, JSON.stringify({ w, n, ticks }))
        assert(ticks[i].h > ticks[i - 1].h)
      }
    }
  const ticks = frame(861, 375, full, 400).ticks
  for (let i = 1; i < ticks.length - 1; i++) assert.equal(ticks[i].h - ticks[i - 1].h, 3 * HOUR)
})

test('a date label stands on the midnight that starts its day, across both clock changes', () => {
  // Israel moved to summer time on 27 March 2026 and back on 25 October 2026.
  for (const end of [Date.UTC(2026, 2, 30, 14), Date.UTC(2026, 9, 28, 14), at + 17 * HOUR])
    for (const [w, h] of [
      [328, 375],
      [861, 375],
      [1300, 200],
    ])
      for (const n of [97, 168, 336, 744, 4417]) {
        const view = { from: end - (n - 1) * HOUR, to: end }
        const { ticks } = frame(w, h, view, 400)
        assert(ticks.length >= 3, JSON.stringify({ w, n, ticks }))
        for (const t of ticks) {
          assert.equal(clock(t.h), '00:00')
          assert.equal(t.label, dateKey(t.h))
          assert(!t.edge)
        }
        // Panning by an hour moves the lines. It never renames them.
        const moved = frame(w, h, { from: view.from + HOUR, to: view.to + HOUR }, 400).ticks
        const shared = new Set(moved.map((t) => t.h))
        assert(ticks.slice(1).every((t) => shared.has(t.h)))
      }
  const daily = midnights(Date.UTC(2026, 9, 24, 0), Date.UTC(2026, 9, 27, 0)).map((d) => d.at)
  assert.deepEqual(
    daily.slice(1).map((h, i) => (h - daily[i]) / HOUR),
    [25, 24],
  )
  const spring = midnights(Date.UTC(2026, 2, 26, 0), Date.UTC(2026, 2, 29, 0)).map((d) => d.at)
  assert.deepEqual(
    spring.slice(1).map((h, i) => (h - spring[i]) / HOUR),
    [23, 24],
  )
  // A narrow window around one midnight names its ends without drawing a line there.
  const narrow = frame(225, 200, { from: at + 5 * HOUR, to: at + 54 * HOUR }, 400).ticks
  assert(narrow.length >= 2)
  for (const t of narrow) assert.equal(t.edge, clock(t.h) !== '00:00')
})

test('a readout keeps the peak in sight, prefers its usual side and stays inside the plot', () => {
  const p = { width: 800, height: 300, bottom: 260 },
    size = { width: 200, height: 120 }
  const right = { left: 415, top: 90 },
    left = { left: 185, top: 90 }
  const inside = (b, [x, y]) =>
    x > b.left && x < b.left + size.width && y > b.top && y < b.top + size.height
  const even = Array.from({ length: 80 }, (_, i) => [i * 10, 150])
  assert.deepEqual(placeTip(p, size, [right, left], even), right)
  const peak = [500, 120]
  assert.deepEqual(placeTip(p, size, [right, left], even, [peak]), left)
  const only = placeTip(p, size, [right, { ...right, top: 300, far: true }], even, [peak])
  assert(!inside(only, peak))
  assert(only.top + size.height <= p.bottom)
  const busy = even.filter(([x]) => x > 400)
  assert.deepEqual(placeTip(p, size, [right, left], busy), left)
  const edge = placeTip(p, size, [{ left: 760, top: -50 }], even)
  assert(edge.left + size.width <= p.width && edge.top >= 0)
})

test('dense comparison hits use the nearest visible line, even when a different category is highest', () => {
  const p = frame(340, 250, { from: at, to: at + 740 * HOUR }, 400)
  const peak = Array.from({ length: 741 }, (_, i) => sample(i, i === 200 ? 350 : 150))
  const lower = Array.from({ length: 741 }, (_, i) => sample(i, i === 200 ? 90 : 20))
  const px = p.x(200 * HOUR + at),
    py = p.y(90)
  const hit = pick(p, peak, [], px, py, false, (h) => lower[(h - at) / HOUR])
  assert.equal(hit, 200)
  assert.equal(peak[hit].value, 350)
})
