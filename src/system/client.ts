import { parseProcedure, parseSnapshot, merge, type Procedure, type Snapshot } from './contract.ts'
export type Connection = { snapshot?: Snapshot; failed: boolean; updating: boolean }
export const REFRESH = 60_000
const TIMEOUT = 15000
export async function read(path: string, signal: AbortSignal) {
  const res = await fetch('/api/v1/' + path, {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
    signal,
    cache: 'no-store',
    redirect: 'error',
  })
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json'))
    throw Error('Service unavailable')
  return (await res.json()) as unknown
}
export const getProcedure = async (signal: AbortSignal) =>
  parseProcedure(await read('procedure', signal))
export type ProcedureState = { data?: Procedure; failed: boolean; busy: boolean }
export const READ_EVERY = 30_000
// One reading at a time. A failed one keeps the text that is already on screen.
// `busy` lasts long enough to be seen, while the text itself never waits for it.
export function procedureReader(publish: (state: ProcedureState) => void, load = getProcedure) {
  let data: Procedure | undefined,
    active: AbortController | undefined,
    disposed = false,
    settle: ReturnType<typeof setTimeout> | undefined
  async function read() {
    if (disposed || active) return
    const control = (active = new AbortController()),
      began = Date.now()
    const timer = setTimeout(() => control.abort(), 10_000)
    clearTimeout(settle)
    let failed = false
    publish({ data, failed: false, busy: true })
    try {
      data = await load(control.signal)
    } catch {
      failed = true
    }
    clearTimeout(timer)
    active = undefined
    if (disposed) return
    publish({ data, failed, busy: true })
    settle = setTimeout(
      () => publish({ data, failed, busy: false }),
      Math.max(0, 550 - (Date.now() - began)),
    )
  }
  return {
    read,
    has: () => !!data,
    stop() {
      disposed = true
      clearTimeout(settle)
      active?.abort()
    },
  }
}
// A single in-flight request owns the update. The first call restores the history,
// subsequent refreshes replace complete hourly rows, including the last open hour.
export function poll(publish: (state: Connection) => void, request = read) {
  let cached: Snapshot | undefined,
    disposed = false,
    active: AbortController | undefined
  let lastSuccess = 0
  let resync = false
  async function tick() {
    if (disposed || active) return
    const control = new AbortController()
    active = control
    const timer = setTimeout(() => control.abort(), TIMEOUT)
    try {
      const value = await request(
        'snapshot' + (cached && !resync ? '?since=' + cached.asOf : ''),
        control.signal,
      )
      if (disposed) return
      if (control.signal.aborted) throw Error('Timed out')
      // Reject a corrupt or discontinuous delta, then retry from a full snapshot.
      resync = true
      const next = parseSnapshot(value)
      cached = merge(cached, next)
      resync = false
      lastSuccess = Date.now()
      publish({ snapshot: cached, failed: false, updating: false })
    } catch {
      lastSuccess = 0
      if (!disposed) publish({ snapshot: cached, failed: true, updating: false })
    } finally {
      clearTimeout(timer)
      active = undefined
    }
  }
  const resume = () => {
    if (Date.now() - lastSuccess >= REFRESH) void tick()
  }
  const interval = setInterval(tick, REFRESH)
  void tick()
  return {
    refresh: tick,
    resume,
    stop() {
      disposed = true
      clearInterval(interval)
      active?.abort()
    },
  }
}
