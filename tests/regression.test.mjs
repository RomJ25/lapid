import { markerIndices, hitMarker, buckets, axisMax } from '../src/system/series.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../server/sqlite.mjs'
import { snapshot } from '../server/hourly.ts'
import { HOUR, MINUTE, hour, monthEdge, purgeBefore } from '../src/insights/time.ts'
import { parseSnapshot, merge } from '../src/system/contract.ts'
import { poll } from '../src/system/client.ts'
import { catalog, checkCatalog } from '../src/config/catalog.ts'
const health = { clientKiB: 200, missingFilesPct: 0, missingHebrewPct: 0 }
function store(t) {
  const handle = openStore()
  t.after(() => handle.close())
  return handle
}
const end = Date.parse('2026-08-28T20:00Z')
const settle = () => new Promise((resolve) => setImmediate(resolve))

test('clamped August midnights restore February hours without leaking them outside the filter', async (t) => {
  const db = store(t),
    next = end + HOUR,
    morning = monthEdge(next, 6)
  assert.equal(monthEdge(end, 6), morning + 23 * HOUR)
  assert.equal(purgeBefore(end), morning)
  await snapshot(db, health, morning)
  const before = parseSnapshot(await snapshot(db, health, end))
  assert(before.rows.every((r) => r.hour > morning))
  const incoming = parseSnapshot(await snapshot(db, health, next, before.asOf))
  assert.equal(incoming.from, morning)
  assert.equal(merge(before, incoming).rows[0].hour, morning)
  const final = end + 3 * 24 * HOUR
  assert.equal(purgeBefore(final), monthEdge(final, 6))
  await snapshot(db, health, final)
  const { results } = await db.prepare('SELECT min(hour) as first FROM service_hours').all()
  assert(results[0].first > morning)
})

test('resume after 200 days accepts a new full window while gaps in deltas are rejected', async (t) => {
  const db = store(t),
    prev = parseSnapshot(await snapshot(db, health, end))
  const now = end + 200 * 24 * HOUR
  const fresh = parseSnapshot(await snapshot(db, health, now, end))
  assert.equal(fresh.from, monthEdge(now, 6))
  assert.equal(merge(prev, fresh), fresh)
  assert.throws(() => merge(prev, { ...fresh, from: hour(now) }))
})

test('bad hourly data retains last good rows and triggers a full resync on focus', async (t) => {
  const db = store(t),
    first = await snapshot(db, health, end),
    next = await snapshot(db, health, end + MINUTE)
  const calls = [],
    states = []
  const task = poll(
    (state) => states.push(state),
    async (path) => {
      calls.push(path)
      return [first, { ...next, rows: [...next.rows, next.rows[0]] }, next][calls.length - 1]
    },
  )
  t.after(() => task.stop())
  await settle()
  await task.refresh()
  assert.equal(states.at(-1).failed, true)
  assert.equal(states.at(-1).snapshot, first)
  task.resume()
  await settle()
  assert.deepEqual(calls, ['snapshot', 'snapshot?since=' + first.asOf, 'snapshot'])
  assert.equal(states.at(-1).snapshot, next)
  assert.equal(states.at(-1).failed, false)
})

test('aborted request cannot replace a working snapshot even when the transport resolves late', async (t) => {
  const first = await snapshot(store(t), health, end)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const states = []
  let resolve, signal
  const task = poll(
    (state) => states.push(state),
    async (_, s) => {
      if (!states.length) return first
      signal = s
      return new Promise((done) => {
        resolve = done
      })
    },
  )
  try {
    await settle()
    const pending = task.refresh()
    t.mock.timers.tick(15000)
    assert.equal(signal.aborted, true)
    resolve({ ...first, asOf: end + MINUTE })
    await pending
    assert.equal(states.at(-1).failed, true)
    assert.equal(states.at(-1).snapshot, first)
  } finally {
    task.stop()
    t.mock.timers.reset()
  }
})

test('reject blank labels and out of range percentages, icons and thresholds', () => {
  const sample = catalog[0]
  for (const change of [
    { name: ' ' },
    { description: '' },
    { issue: ' ' },
    { icon: 8 },
    { unit: '%', metric: 'missingFilesPct', limits: [1, 2, 101] },
    { limits: [0.009, 1, 2] },
  ]) {
    assert.throws(() => checkCatalog([{ ...sample, ...change }]))
  }
})

test('dense chart clicks resolve the rendered peak, histogram accounts for every hour exactly once', () => {
  const samples = Array.from({ length: 4400 }, (_, i) => ({
    hour: i * HOUR,
    value: i === 3001 ? 81 : i === 3003 ? 95 : i === 3010 ? 60 : 5,
    item: { severity: i === 3001 || i === 3003 || i === 3010 ? 2 : 0 },
  }))
  const x = (h) => h / HOUR / 10,
    y = (v) => 100 - v
  const markers = markerIndices(samples, x)
  assert.deepEqual(markers, [3003])
  assert.equal(hitMarker(samples, markers, x, y, 301, 6), 3003)
  assert.equal(hitMarker(samples, markers, x, y, 301, 35), -1)
  const bins = buckets(samples, 100)
  assert.equal(bins[0].count, 4397)
  assert.deepEqual(bins[9].indices, [3003])
  assert.deepEqual(
    bins.flatMap((b) => b.indices).sort((a, b) => a - b),
    samples.map((_, i) => i),
  )
})

test('fractional percentage axes keep useful precision and exact bin boundaries', () => {
  const values = [0, 0.004, 0.005, 0.01]
  const samples = values.map((value) => ({ value }))
  const maximum = axisMax(samples, 0.01)
  assert(maximum > 0.01 && maximum < 0.02)
  const bins = buckets(samples, maximum)
  for (const b of bins)
    for (const idx of b.indices) {
      assert(samples[idx].value >= b.lo && samples[idx].value < b.hi)
    }
})
test('six complete calendar months of stored hourly results load without duplicates or lost pages', async (t) => {
  const db = store(t)
  const today = Date.parse('2026-12-21T08:34:00Z'),
    start = monthEdge(today, 6)
  const hours = (hour(today) - start) / HOUR + 1
  const insert = `WITH RECURSIVE steps(h) AS (SELECT ? UNION ALL SELECT h+? FROM steps WHERE h<?)
 INSERT INTO service_hours(hour,category,checks,total,peak,last_slot) SELECT h,?,1,1,1,h FROM steps`
  await db.batch(catalog.map((def) => db.prepare(insert).bind(start, HOUR, hour(today), def.id)))
  const first = parseSnapshot(await snapshot(db, health, today))
  assert.equal(first.rows.length, hours * catalog.length)
  assert.equal(first.rows[0].hour, start)
  const delta = parseSnapshot(await snapshot(db, health, today + MINUTE, today))
  assert.equal(delta.rows.length, catalog.length)
  const result = merge(first, delta)
  assert.equal(result.rows.at(-1).checks, 3)
  assert.deepEqual(result, await snapshot(db, health, today + MINUTE))
})
