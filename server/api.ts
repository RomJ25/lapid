import { snapshot, type Database, type BuildHealth } from './hourly.ts'
import { communication } from '../src/config/communication.ts'
export const root = '/api/v1/'
const headers = {
  'cache-control': 'private, no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
}
function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers })
}
// No public write payload, arbitrary upstream address or per-person tracking.
export async function api(request: Request, db: Database, build: BuildHealth, now = Date.now()) {
  const url = new URL(request.url)
  if (request.method !== 'GET') return json({ error: 'method' }, 405)
  if (url.pathname === root + 'communications') return json(communication)
  if (url.pathname !== root + 'snapshot') return json({ error: 'not_found' }, 404)
  if (request.headers.get('sec-fetch-site') === 'cross-site') return json({ error: 'origin' }, 403)
  const query = url.searchParams,
    raw = query.get('since')
  if (
    query.size > (raw === null ? 0 : 1) ||
    (raw !== null && (!/^\d{13}$/.test(raw) || Number(raw) > now))
  )
    return json({ error: 'range' }, 400)
  try {
    return json(await snapshot(db, build, now, raw ? Number(raw) : undefined))
  } catch {
    return json({ error: 'service_unavailable' }, 503)
  }
}
