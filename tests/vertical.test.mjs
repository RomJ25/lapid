import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HOUR } from '../src/insights/time.ts'
import { frame, pick, peakLabel } from '../src/system/plot/model.ts'
import {
  normalBounds,
  boundLabel,
  moveBound,
  centerBounds,
  verticalDomain,
  edges,
} from '../src/system/plot/vertical.ts'
const h = Date.UTC(2026, 11, 20, 0)
const rows = (values) =>
  values.map((value, i) => ({
    hour: h + i * HOUR,
    value,
    item: { severity: value >= 250 ? 1 : 0 },
  }))
const near = (a, b, tol = 1e-6) => assert(Math.abs(a - b) < tol, a + ' vs ' + b)

test('vertical center resists extreme spikes, leaves the raw samples intact and keeps zero visible when appropriate', () => {
  const values = [52, 58, 55, 51, 48, 58, 52, 60, 59, 54, 61, 1650]
  const original = [...values]
  const bounds = centerBounds(values, 2000)
  assert(bounds.low <= 51 && bounds.high >= 60 && bounds.high < 200)
  assert.deepEqual(values, original)
  assert.deepEqual(centerBounds([0, 0, 0], 200), { low: 0, high: 200 })
  assert.deepEqual(centerBounds([], 200), { low: 0, high: 200 })
  assert.deepEqual(normalBounds(340, 60, 1000), { low: 60, high: 340 })
  const same = centerBounds([25, 25], 160)
  assert(same.high > 25 && same.low < 25)
})

test('the focused axis uses four round divisions and never leaves the full scale', () => {
  const round = [1, 2, 2.5, 5, 10]
  for (const [values, full] of [
    [[12, 340, 310, 90, 250, 330], 1000],
    [[326, 331, 329, 340, 345], 400],
    [[0.2, 0.9, 1.1, 0.7], 2],
    [[1, 3, 15, 60, 129, 80], 200],
    [[9100, 9300, 9250, 9800], 12000],
  ]) {
    const { low, high } = centerBounds(values, full)
    const step = (high - low) / 4
    const unit = step / 10 ** Math.floor(Math.log10(step) + 1e-9)
    assert(
      round.some((r) => Math.abs(r - unit) < 1e-6),
      JSON.stringify({ values, low, high }),
    )
    assert(Math.abs(low / step - Math.round(low / step)) < 1e-6)
    assert(low >= 0 && high <= full)
    const middle = [...values].sort((a, b) => a - b).slice(1, -1)
    assert(middle.every((v) => v >= low && v <= high))
  }
  assert.deepEqual(centerBounds([12, 340, 310, 90, 250, 330], 1000), { low: 0, high: 400 })
})

test('the context always includes zero and the selected band. Manual coordinates remain stable when a new maximum arrives', () => {
  const values = rows([12, 13, 24, 20])
  const a = verticalDomain('limit', values, 30, 250)
  assert.deepEqual(a, { full: 375, bounds: { low: 187.5, high: 312.5 } })
  const next = verticalDomain(a, [...values, ...rows([900])], 1000, 250)
  assert.equal(next.full, 1000)
  assert.deepEqual(next.bounds, a.bounds)
  const small = verticalDomain('limit', values, 1000, 1)
  assert(small.bounds.low <= 1 && small.bounds.high > 1)
})

test('the overview handles cannot cross or create a zero-height domain, including fractional units and huge peaks', () => {
  for (const full of [0.01, 1, 100, 9000, 1e6]) {
    const b = { low: full * 0.1, high: full * 0.88 }
    for (const mode of ['low', 'pan', 'high'])
      for (const delta of [-2, -0.9, -0.03, 0, 0.07, 0.6, 1.9]) {
        const c = moveBound(b, mode, delta * full, full)
        assert(c.low >= 0 && c.high <= full && c.high - c.low > 0)
        if (mode === 'pan') near((c.high - c.low) / full, 0.78)
        if (mode === 'high') near(c.low / full, 0.1)
        if (mode === 'low') near(c.high / full, 0.88)
      }
  }
})

test('detail and overview share the same hour coordinates at every width, preserving the inverse mapping and boundary picking', () => {
  const values = rows([100, 0, 330, 280, 2, 700, 100])
  const window = { from: h, to: h + 6 * HOUR }
  for (const w of [235, 340, 660, 960, 2048]) {
    const a = frame(w, 299, window, 900)
    const p = frame(w, 299, window, 300, false, false, 100)
    for (const s of values) near(a.x(s.hour), p.x(s.hour))
    for (const f of [0, 0.125, 0.33, 0.66, 0.75, 1])
      near(p.y(p.tickValue(f)), p.bottom - (p.bottom - p.head) * f)
    const result = edges(values, { low: 100, high: 300 }, p.x)
    assert.equal(result.above, 2)
    assert.equal(result.below, 2)
    assert.equal(pick(p, values, result.indices, p.x(h + 5 * HOUR), p.head - 5, false), 5)
    assert.equal(pick(p, values, result.indices, p.x(h + 4 * HOUR), p.bottom + 5, false), 4)
    assert.equal(peakLabel(p, values[5], '700'), undefined)
  }
})

test('edge marks aggregate pixels without losing the true number of hours, including ties', () => {
  const r = edges(rows([3, 2, 1, 0, 51, 79, 79, 63, 50, 10]), { low: 10, high: 50 }, () => 1)
  assert.deepEqual(r, { above: 4, below: 4, indices: [6, 3] })
})

test('format physical bounds only for display without collapsing tiny spans', () => {
  assert.equal(boundLabel(701.13587, 1000), '701.14')
  assert.equal(boundLabel(6.25, 100), '6.25')
  assert.equal(boundLabel(0.012347, 0.05), '0.0123')
  assert.equal(boundLabel(0, 0), '0')
  for (const span of [0.000001, 0.01, 1, 250, 1000, 1e9]) {
    const first = Number(boundLabel(0.35 * span, span)),
      last = Number(boundLabel(0.36 * span, span))
    assert(first < last)
  }
})
