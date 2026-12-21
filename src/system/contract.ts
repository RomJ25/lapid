import { categories, level, type Category, type Level } from '../config/catalog.ts'
import { HOUR, hour, monthEdge } from '../insights/time.ts'
export interface Row {
  hour: number
  category: string
  checks: number
  total: number
  peak: number
}
export type Snapshot = { version: 1; asOf: number; from: number; rows: Row[] }
export type Incident = Row & { def: Category; severity: Level; key: string }
export interface Protocol {
  version: 1
  revision: string
  title: string
  summary: string
  steps: string[]
  priority: string[]
}
function invalid(): never {
  throw Error('Invalid service response')
}
const clean = (x: unknown): x is string =>
  typeof x === 'string' && x.trim().length > 0 && x.length <= 512
export function parseProtocol(value: unknown): Protocol {
  const v = value as Protocol
  if (
    !v ||
    v.version !== 1 ||
    ![v.title, v.summary, v.revision].every(clean) ||
    !Array.isArray(v.steps) ||
    !v.steps.length ||
    v.steps.length > 16 ||
    !v.steps.every(clean) ||
    !Array.isArray(v.priority) ||
    v.priority.length !== 4 ||
    !v.priority.every(clean)
  )
    invalid()
  return v
}
export function parseSnapshot(value: unknown): Snapshot {
  const v = value as Snapshot
  if (
    !v ||
    v.version !== 1 ||
    !Number.isSafeInteger(v.asOf) ||
    v.asOf < 1 ||
    v.asOf > 8.63e15 ||
    !Number.isSafeInteger(v.from) ||
    v.from % HOUR ||
    v.from > v.asOf ||
    v.from < monthEdge(v.asOf, 6) ||
    !Array.isArray(v.rows) ||
    v.rows.length > categories.size * 4500
  )
    invalid()
  const seen = new Set<string>()
  for (const p of v.rows) {
    if (
      !p ||
      !categories.has(p.category) ||
      !Number.isSafeInteger(p.hour) ||
      p.hour < HOUR ||
      p.hour % HOUR ||
      p.hour < v.from ||
      p.hour > v.asOf ||
      !Number.isInteger(p.checks) ||
      p.checks < 1 ||
      p.checks > 60 ||
      !Number.isFinite(p.total) ||
      !Number.isFinite(p.peak) ||
      p.peak < 0 ||
      p.total < p.peak ||
      p.total > p.checks * p.peak + 1e-5 ||
      (categories.get(p.category)?.unit === '%' && p.peak > 100)
    )
      invalid()
    const k = p.hour + '/' + p.category
    if (seen.has(k)) invalid()
    seen.add(k)
  }
  return v
}
export function merge(previous: Snapshot | undefined, incoming: Snapshot): Snapshot {
  if (previous && incoming.asOf < previous.asOf) invalid()
  const oldest = monthEdge(incoming.asOf, 6)
  if (!previous || incoming.from === oldest || incoming.from <= previous.from) return incoming
  if (incoming.from > hour(previous.asOf)) invalid()
  const from = Math.max(previous.from, oldest)
  return {
    ...incoming,
    from,
    rows: [
      ...previous.rows.filter((r) => r.hour >= from && r.hour < incoming.from),
      ...incoming.rows,
    ],
  }
}
export function summarize(rows: Row[], start: number) {
  const grouped = new Map<string, Incident[]>()
  const alerts: Incident[] = []
  for (const p of rows) {
    if (p.hour < start) continue
    const def = categories.get(p.category)!
    const item = { ...p, def, key: p.hour + '/' + p.category, severity: level(def, p.peak) }
    if (!grouped.has(p.category)) grouped.set(p.category, [])
    grouped.get(p.category)!.push(item)
    if (item.severity) alerts.push(item)
  }
  for (const g of grouped.values()) g.sort((a, b) => a.hour - b.hour)
  alerts.sort(
    (a, b) =>
      b.hour - a.hour ||
      b.severity - a.severity ||
      b.peak / b.def.limits[0] - a.peak / a.def.limits[0] ||
      a.category.localeCompare(b.category),
  )
  return { alerts, grouped }
}
export type Summary = ReturnType<typeof summarize>
