import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { openStore } from '../server/sqlite.mjs'
import { api } from '../server/api.ts'
import { snapshot } from '../server/hourly.ts'
import { MINUTE, HOUR, hour, monthEdge } from '../src/insights/time.ts'
import { parseSnapshot, parseProtocol, summarize, merge } from '../src/system/contract.ts'
import { catalog, level, checkCatalog } from '../src/config/catalog.ts'
import { poll, REFRESH } from '../src/system/client.ts'
import { series, geometry, nearest, buckets } from '../src/system/series.ts'
const now = Date.parse('2026-12-21T10:00:10Z')
const health = { missingFilesPct: 0, missingHebrewPct: 0, clientKiB: 360 }
const request = (path, options) => new Request('https://local.test/api/v1/' + path, options)
function db(t) {
  const store = openStore()
  t.after(() => store.close())
  return store
}
// Keep scenario expectations independent of the catalog's order, units and thresholds.
const withTime = (store, at, delay) => {
  const value = delay / 100
  const times = [0, value]
  return snapshot(
    store,
    { missingHebrewPct: value, missingFilesPct: value, clientKiB: value },
    at,
    undefined,
    () => times.shift(),
  )
}
test('two callers in the same minute contribute just one reading per metric', async (t) => {
  const store = db(t)
  await Promise.all([withTime(store, now, 150), withTime(store, now + 2000, 150)])
  const result = parseSnapshot(await withTime(store, now + 3000, 3000))
  assert.equal(result.rows.length, catalog.length)
  assert(result.rows.every((r) => r.checks === 1))
  assert(result.rows.every((r) => r.peak === 1.5))
})
test('one hourly exception per category, escalated to its peak, with correct count and sum', async (t) => {
  const store = db(t)
  await withTime(store, now, 300)
  await withTime(store, now + MINUTE, 800)
  const data = parseSnapshot(await withTime(store, now + 2 * MINUTE, 5000))
  const { alerts } = summarize(data.rows, data.from)
  assert.equal(alerts.length, catalog.filter((c) => level(c, 50) > 0).length)
  assert(data.rows.every((r) => r.checks === 3 && r.total === 61 && r.peak === 50))
  assert(alerts.every((a) => a.severity === level(a.def, 50)))
})
test('60 minute slots fit an hour, then the next hour receives a fresh row', async (t) => {
  const store = db(t)
  for (let i = 0; i < 60; i++) await withTime(store, now + MINUTE * i, 410)
  const { rows } = await withTime(store, now + HOUR, 980)
  const summary = summarize(rows, 0)
  for (const c of catalog) {
    const points = summary.grouped.get(c.id)
    assert.deepEqual(
      points.map((p) => p.checks),
      [60, 1],
    )
    assert.deepEqual(
      points.map((p) => p.severity),
      [level(c, 4.1), level(c, 9.8)],
    )
  }
  assert.equal(
    summarize(rows, hour(now) + HOUR).alerts.length,
    catalog.filter((c) => level(c, 9.8)).length,
  )
})
test('snapshots discard expired history, but preserve the six-month edge and missing hours', async (t) => {
  const store = db(t),
    edge = monthEdge(now, 6)
  await withTime(store, edge - HOUR, 350)
  await withTime(store, edge, 350)
  const { rows } = await withTime(store, now, 980)
  assert.equal(rows[0].hour, edge)
  assert.equal(rows.length, 2 * catalog.length)
  const all = await store.prepare('select count(*) as n from service_hours').all()
  assert.equal(all.results[0].n, rows.length)
})
test('migrations run before requests, survive restart and never recreate existing rows', async () => {
  const dir = mkdtempSync(join(process.cwd(), 'lapid-'))
  try {
    const file = join(dir, 'service.sqlite')
    const a = openStore(file)
    await withTime(a, now, 300)
    a.close()
    const b = openStore(file)
    const result = await withTime(b, now + MINUTE, 80)
    b.close()
    assert(result.rows.every((p) => p.checks === 2))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
test('service does not accept submissions or echo database errors', async (t) => {
  const store = db(t)
  for (const [p, opts, code] of [
    ['snapshot', { method: 'POST' }, 405],
    ['snapshot?since=x', {}, 400],
    ['snapshot?category=unknown', {}, 400],
    ['something', {}, 404],
    ['snapshot', { headers: { 'sec-fetch-site': 'cross-site' } }, 403],
  ]) {
    assert.equal((await api(request(p, opts), store, health, now)).status, code)
  }
  const lost = await api(request('snapshot'), undefined, health, now)
  assert.equal(lost.status, 503)
  assert.deepEqual(await lost.json(), { error: 'service_unavailable' })
})
test('the communications procedure is fetched independently and validated', async () => {
  const response = await api(request('communications'), undefined, health, now)
  assert.equal(response.status, 200)
  const guide = parseProtocol(await response.json())
  assert(guide.title.trim())
  assert.equal(guide.priority.length, 4)
  assert.throws(() => parseProtocol({ ...guide, steps: [{}] }))
})
test('catalog rejects duplicate IDs, unordered severity thresholds and unit mismatches', () => {
  const c = catalog[0]
  assert.throws(() => checkCatalog([c, c]))
  assert.throws(() => checkCatalog([{ ...c, unit: c.unit === '%' ? 'ms' : '%' }]))
  assert.throws(() => checkCatalog([{ ...c, limits: [5, 2, 10] }]))
  assert.doesNotThrow(() =>
    checkCatalog([c, { ...c, id: c.id === 'different' ? 'another' : 'different', name: 'בדיקה' }]),
  )
  for (const def of catalog)
    assert.deepEqual(
      [0, ...def.limits].map((v) => level(def, v)),
      [0, 1, 2, 3],
    )
})
test('out-of-band data, duplicate hourly keys and timestamps outside coverage are rejected', async (t) => {
  const data = await withTime(db(t), now, 100)
  for (const patch of [
    { category: '?' },
    { hour: now + HOUR },
    { checks: 61 },
    { peak: -1 },
    { total: NaN },
  ]) {
    assert.throws(() => parseSnapshot({ ...data, rows: [{ ...data.rows[0], ...patch }] }))
  }
  assert.throws(() => parseSnapshot({ ...data, rows: [...data.rows, data.rows[0]] }))
  assert.throws(() => merge(data, { ...data, asOf: now - 1 }))
})
test('incremental refresh replaces open hours and retains previous history', async (t) => {
  const store = db(t)
  await withTime(store, now - HOUR, 10)
  const old = await withTime(store, now, 30)
  const delta = await snapshot(store, health, now + HOUR, now)
  const reloaded = merge(old, parseSnapshot(delta))
  assert.equal(reloaded.rows.length, 3 * catalog.length)
  assert.equal(reloaded.rows[0].hour, hour(now) - HOUR)
})
test('missing samples break lines, histogram counts and aggregate ratios remain coherent', async (t) => {
  const store = db(t)
  await withTime(store, now, 120)
  const data = await withTime(store, now + HOUR * 5, 900)
  const summary = summarize(data.rows, data.from)
  const points = series(summary, catalog[0])
  assert.equal(
    geometry(
      points,
      (x) => x,
      (y) => y,
    ).line,
    '',
  )
  assert.equal(nearest(points, now + HOUR * 4), 1)
  assert.equal(
    series(summary).at(-1).value,
    Math.max(...catalog.map((c) => (9 / c.limits[0]) * 100)),
  )
  assert.equal(
    buckets(points, 1000).reduce((v, b) => v + b.count, 0),
    2,
  )
})
test('poll at 60s, no overlapping requests, stale data is retained and retries recover', async (t) => {
  const store = db(t),
    first = await withTime(store, now, 150)
  const changes = [],
    paths = []
  let finish
  const waiting = new Promise((resolve) => {
    finish = resolve
  })
  const task = poll(
    (v) => changes.push(v),
    async (path) => {
      paths.push(path)
      if (paths.length === 1) return waiting
      if (paths.length === 2) throw Error('offline')
      return first
    },
  )
  try {
    assert.equal(REFRESH, 60000)
    await task.refresh()
    assert.equal(paths.length, 1)
    finish(first)
    await new Promise((resolve) => setImmediate(resolve))
    await task.refresh()
    assert.equal(changes[1].failed, true)
    assert.equal(changes[1].snapshot, first)
    await task.refresh()
    assert.equal(paths[2], 'snapshot?since=' + now)
    assert.equal(changes[2].failed, false)
  } finally {
    task.stop()
  }
})
test('unmount aborts any pending download without publishing stale state', async () => {
  let signal, done
  const seen = []
  const p = poll(
    (v) => seen.push(v),
    (_, s) => {
      signal = s
      return new Promise((resolve) => {
        done = resolve
      })
    },
  )
  p.stop()
  assert(signal.aborted)
  done(null)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(seen.length, 0)
})
test('interval scheduling performs a second read at exactly 60 seconds and stops on teardown', async (t) => {
  const data = await withTime(db(t), now, 100)
  t.mock.timers.enable({ apis: ['setInterval'] })
  let calls = 0
  const task = poll(
    () => {},
    async () => {
      calls++
      return data
    },
  )
  try {
    await new Promise((resolve) => setImmediate(resolve))
    t.mock.timers.tick(59999)
    assert.equal(calls, 1)
    t.mock.timers.tick(1)
    assert.equal(calls, 2)
    await new Promise((resolve) => setImmediate(resolve))
    task.stop()
    t.mock.timers.tick(60000)
    assert.equal(calls, 2)
  } finally {
    task.stop()
    t.mock.timers.reset()
  }
})
