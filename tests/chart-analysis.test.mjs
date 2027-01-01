import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HOUR, monthEdge } from '../src/insights/time.ts'
import {
  describe,
  observedWindow,
  references,
  referencePath,
  groupSamples,
  bandPath,
  gaps,
  resolution,
} from '../src/system/plot/analysis.ts'
import { frame, fit, zoom, lengthOf, pick } from '../src/system/plot/model.ts'
const at = Date.parse('2026-04-23T10:00:00Z')
const sample = (i, peak = 1) => ({
  hour: at + i * HOUR,
  value: peak,
  item: { total: peak * 5, checks: 5, severity: peak >= 100 ? 1 : 0 },
})
const row = (h, value, category = 'database') => ({ hour: h, peak: value, category })

test('a non-empty three-hour range can always be enlarged back to the complete clock', () => {
  for (const n of [1, 2, 3, 4, 5, 24, 168, 721, 4394]) {
    const full = { from: at, to: at + (n - 1) * HOUR }
    for (const anchor of [at, at + Math.floor(n / 2) * HOUR, full.to]) {
      let v = zoom(full, full, 0.5, anchor)
      for (let i = 0; i < 18; i++) v = zoom(full, v, 2, anchor)
      assert.deepEqual(v, full)
    }
  }
})
test('fitting the data preserves internal missing intervals, the first and last hours and real zeros', () => {
  const full = { from: at, to: at + 23 * HOUR }
  const samples = [sample(3, 0), sample(4, 1), sample(21, 5)]
  assert.deepEqual(observedWindow(samples, full), fit(full, at + 3 * HOUR, 19))
  assert.deepEqual(gaps(samples, full).map(lengthOf), [3, 16, 2])
  assert.deepEqual(gaps([], full), [full])
  assert.deepEqual(observedWindow([sample(23)], full), fit(full, at + 22 * HOUR, 2))
  assert.equal(describe(samples).median, 1)
  assert.equal(describe([sample(3, 0), sample(4, 5)]).median, 2.5)
  assert.equal(describe(Array.from({ length: 20 }, (_, i) => sample(i, i + 1))).p95, 19)
  assert.equal(describe([sample(1, 100), sample(2, 100)]).alerts, 2)
  assert.equal(describe([]), undefined)
})
test('typical range uses prior days only, same category and local hour, with at least seven days', () => {
  const history = Array.from({ length: 10 }, (_, i) => row(at - (i + 1) * 24 * HOUR, i + 1))
  const current = row(at, 1234)
  assert.equal(references([...history.slice(0, 6), current], 'database', at).size, 0)
  const other = [
    row(at + 24 * HOUR, 999),
    row(at - 23 * HOUR, 333),
    row(at - 24 * HOUR, 555, 'assets'),
    row(at - 50 * 24 * HOUR, 1111),
  ]
  const ranges = references([current, ...other, ...history], 'database', at)
  assert.deepEqual(ranges.get(at), { lo: 1, hi: 9, days: 10 })
  assert.equal(ranges.size, 2)
  const full = { from: at, to: at + 24 * HOUR }
  const band = referencePath(frame(500, 250, full, 1500), [sample(0), sample(24)], ranges)
  assert.equal(band.match(/Z/g).length, 2)
})
test('both local fall-back hours exclude the current day and the next day counts the repeated day once', () => {
  const first = Date.parse('2026-10-24T22:00:00Z')
  const history = Array.from({ length: 8 }, (_, i) => row(first - (i + 1) * 24 * HOUR, 4))
  const bands = references(
    [...history, row(first, 0), row(first + HOUR, 81), row(first + 25 * HOUR, 1)],
    'database',
    first,
  )
  assert.deepEqual(bands.get(first), { lo: 4, hi: 4, days: 8 })
  assert.deepEqual(bands.get(first + HOUR), bands.get(first))
  assert.deepEqual(bands.get(first + 25 * HOUR), { lo: 4, hi: 81, days: 9 })
})
test('six months of grouped data retain each observation and every peak without bridging gaps', () => {
  const view = { from: monthEdge(at, 6), to: at }
  const n = lengthOf(view)
  const rows = Array.from({ length: n }, (_, i) =>
    sample(i - n + 1, i === 65 ? 1507 : i % 97),
  ).filter((_, i) => i !== 62 && i !== 263)
  for (const width of [240, 390, 860, 2000]) {
    const stride = resolution(frame(width, 300, view, 2000))
    const runs = groupSamples(rows, stride)
    assert.equal(runs.length, 3)
    assert.equal(
      runs.flat().reduce((n, r) => n + r.count, 0),
      rows.length,
    )
    assert.equal(Math.max(...runs.flat().map((r) => r.high)), 1507)
    assert(
      runs.flat().every((r) => r.low <= r.middle && r.middle <= r.high && r.high === r.peak.value),
    )
    assert.equal(
      runs.flat().reduce((n, b) => n + lengthOf(b), 0),
      rows.length,
    )
  }
})

test('a grouped range is drawn as steps over its own hours and never slopes between blocks', () => {
  const data = [3, 9, 4, 5, 80, 6, 7, 2].map((v, i) => sample(i, v)).concat(sample(40, 12))
  const p = frame(900, 320, { from: at, to: at + 47 * HOUR }, 100)
  const runs = groupSamples(data, 3)
  const path = bandPath(p, runs)
  assert.equal(path.match(/M/g).length, runs.length)
  assert.equal(path.match(/Z/g).length, runs.length)
  // Walk the outline. Time and value never change along the same segment,
  // except for the vertical risers, which keep their hour.
  for (const ring of path.split('Z').filter(Boolean)) {
    let x, y
    for (const [, op, a, b] of ring.matchAll(/([MLH])(-?[\d.]+)(?: (-?[\d.]+))?/g)) {
      if (op === 'L') assert(Math.abs(Number(a) - x) < 0.02, ring)
      x = Number(a)
      if (op !== 'H') y = Number(b)
      assert(Number.isFinite(x) && Number.isFinite(y))
    }
  }
  const tallest = runs.flat().find((b) => b.high === 80)
  const top = Number(p.y(80).toFixed(2)),
    l = Number((p.x(tallest.from) - p.pitch / 2).toFixed(2)),
    r = Number((p.x(tallest.to) + p.pitch / 2).toFixed(2))
  assert(path.includes(l + ' ' + top + 'H' + r))
})
test('square-root axis has an exact inverse, includes zero and never changes histogram counts', () => {
  const full = { from: at, to: at + 23 * HOUR }
  for (const n of [0.5, 27, 1000, 170000]) {
    const a = frame(725, 360, full, n, false, true)
    for (const t of [0, 0.125, 0.25, 0.5, 0.75, 0.875, 1]) {
      assert(Math.abs(a.y(a.tickValue(t)) - (a.bottom - (a.bottom - a.head) * t)) < 1e-7)
    }
    assert.equal(a.tickValue(0.5), n / 4)
    assert.equal(frame(725, 360, full, n, true, true).tickValue(0.5), n / 2)
    assert.equal(frame(725, 360, full, n).tickValue(0.5), n / 2)
  }
})
test('no invented values can be selected inside a narrow gap or across its edge', () => {
  const full = { from: at, to: at + 120 * HOUR }
  const f = frame(318, 365, full, 100)
  const rows = [sample(17, 20), sample(19, 80)]
  assert.equal(pick(f, rows, [], f.x(at + 18 * HOUR), f.y(20), false), -1)
  assert.equal(pick(f, rows, [], f.x(at + 19 * HOUR), f.y(20), false), 1)
})
