import { catalog, categories, type Metric } from '../src/config/catalog.ts'
import { HOUR, hour, MINUTE, monthEdge, purgeBefore } from '../src/insights/time.ts'
import type { Row, Snapshot } from '../src/system/contract.ts'
// Structural subset implemented by D1 in production and SQLite locally.
export interface Statement {
  bind(...values: (string | number)[]): Statement
  all<T>(): Promise<{ results: T[] }>
}
export interface Database {
  prepare(sql: string): Statement
  batch(statements: Statement[]): Promise<unknown>
}
export type BuildHealth = Omit<Record<Metric, number>, 'databaseMs' | 'clientKiB'> & {
  clientKiB: number | null
}
// One row per stable category and UTC hour. The last slot guard also applies
// inside the atomic upsert, so concurrent tabs cannot multiply a sample.
const upsert = `INSERT INTO service_hours(hour,category,checks,total,peak,last_slot)
 VALUES(?,?,1,?,?,?)
 ON CONFLICT(hour,category) DO UPDATE SET
 checks=service_hours.checks+1,total=service_hours.total+excluded.total,
 peak=max(service_hours.peak,excluded.peak),last_slot=excluded.last_slot
 WHERE excluded.last_slot>service_hours.last_slot`
export async function snapshot(
  db: Database,
  build: BuildHealth,
  now: number,
  since?: number,
  timer: () => number = () => performance.now(),
): Promise<Snapshot> {
  const slot = Math.floor(now / MINUTE) * MINUTE,
    bucket = hour(now),
    oldest = monthEdge(now, 6)
  // A clamped calendar edge can move backwards after local midnight.
  // A delta would miss the hours that just returned to the window.
  const refreshAll = since == null || since < oldest || monthEdge(since, 6) > oldest
  const from = refreshAll ? oldest : Math.min(bucket, hour(since))
  const started = timer()
  const existing = await db
    .prepare('SELECT category,last_slot FROM service_hours WHERE hour=?')
    .bind(bucket)
    .all<{ category: string; last_slot: number }>()
  const duration = Math.round(Math.max(0, timer() - started) * 100) / 100
  const already = new Set(
    existing.results.filter((x) => x.last_slot >= slot).map((x) => x.category),
  )
  const metrics: Record<Metric, number | null> = { ...build, databaseMs: duration }
  const pending = catalog.filter((c) => !already.has(c.id) && metrics[c.metric] !== null)
  if (pending.length) {
    const statements = pending.map((c) => {
      const v = metrics[c.metric]!
      if (!Number.isFinite(v) || v < 0) throw Error('Invalid measurement')
      return db.prepare(upsert).bind(bucket, c.id, v, v, slot)
    })
    if (existing.results.length === 0)
      statements.push(db.prepare('DELETE FROM service_hours WHERE hour<?').bind(purgeBefore(now)))
    await db.batch(statements)
  }
  // Page the six-month cold start. Later polls need only the last open hour.
  const rows: Row[] = []
  const step = HOUR * 240
  let first = from
  if (bucket - from >= step) {
    const bounds = await db
      .prepare('SELECT min(hour) AS first FROM service_hours WHERE hour>=?')
      .bind(from)
      .all<{ first: number | null }>()
    first = bounds.results[0]?.first ?? bucket
  }
  for (let h = first; h <= bucket; h += step) {
    const data = await db
      .prepare(
        'SELECT hour,category,checks,total,peak FROM service_hours WHERE hour>=? AND hour<? ORDER BY hour,category',
      )
      .bind(h, Math.min(bucket + HOUR, h + step))
      .all<Row>()
    for (const r of data.results) if (categories.has(r.category)) rows.push(r)
  }
  return { version: 1, asOf: now, from, rows }
}
