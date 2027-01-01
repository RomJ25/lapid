import { categories } from '../src/config/catalog.ts'
import { sampleProcedure } from '../src/config/procedure.ts'
import type { Procedure } from '../src/system/contract.ts'

// Everything about the outside source is here: how it is read, what it may look
// like and what happens when it is away. To match another format, change `parse`.
export type ReadProcedure = (now?: number) => Promise<Procedure>
type Texts = Pick<Procedure, 'general' | 'categories'>
const TIMEOUT = 5000
const SHARED = 2000
const MAX_BYTES = 512 * 1024
const MAX_TEXT = 24_000

// A text is one string, or a list of lines.
function text(value: unknown) {
  const raw = Array.isArray(value) ? value.join('\n') : value
  if (raw === undefined || raw === null) return ''
  if (typeof raw !== 'string') throw Error('Procedure text must be a string')
  const clean = raw
    .replace(/\r\n?/g, '\n')
    // Keep new lines and tabs, drop every other control character.
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (clean.length > MAX_TEXT) throw Error('Procedure text is too long')
  return clean
}
export function parse(body: string, type = ''): Texts {
  const source = body.trim()
  // A login or error page is not a procedure, even with status 200.
  if (/\bhtml\b/i.test(type) || source.startsWith('<')) throw Error('Procedure source sent a page')
  let general = '',
    own: [string, string][] = []
  if (source.startsWith('{') || /\bjson\b/i.test(type)) {
    const value = JSON.parse(source) as { general?: unknown; categories?: unknown }
    general = text(value.general)
    if (value.categories !== undefined) {
      if (!value.categories || typeof value.categories !== 'object')
        throw Error('Procedure categories must be an object')
      own = Object.entries(value.categories)
        .filter(([id]) => categories.has(id))
        .map(([id, v]) => [id, text(v)] as [string, string])
        .filter(([, v]) => v)
    }
  } else general = text(source)
  if (!general && !own.length) throw Error('Procedure source is empty')
  return { general, categories: Object.fromEntries(own) }
}
async function download(address: URL, load: typeof fetch) {
  const response = await load(address, {
    headers: { accept: 'application/json, text/plain;q=0.9' },
    signal: AbortSignal.timeout(TIMEOUT),
    cache: 'no-store',
    redirect: 'error',
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw Error('Procedure source answered ' + response.status)
  }
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += part.length
    if (size > MAX_BYTES) throw Error('Procedure source is too large')
    parts.push(part)
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    bytes.set(part, at)
    at += part.length
  }
  const type = response.headers.get('content-type') ?? ''
  const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? 'utf-8'
  return parse(new TextDecoder(charset).decode(bytes), type)
}
const reason = (error: unknown) => {
  const e = error as { message?: string; cause?: { code?: string; message?: string } }
  return [e?.message, e?.cause?.code ?? e?.cause?.message].filter(Boolean).join(' · ')
}
// The address comes from the server's own settings, never from a request. Open
// tabs share one reading, and the last good text survives an outage.
export function procedureSource(address?: string, load: typeof fetch = fetch): ReadProcedure {
  if (!address)
    return async (now = Date.now()) => ({
      version: 1,
      general: sampleProcedure,
      categories: {},
      readAt: now,
      stale: false,
      sample: true,
    })
  let last: Procedure | undefined,
    active: Promise<Procedure> | undefined,
    tried = -Infinity,
    trouble = ''
  async function read(now: number): Promise<Procedure> {
    tried = now
    try {
      const url = new URL(address!)
      if (!/^https?:$/.test(url.protocol)) throw Error('Procedure source must use http or https')
      last = {
        version: 1,
        ...(await download(url, load)),
        readAt: now,
        stale: false,
        sample: false,
      }
      trouble = ''
    } catch (error) {
      // Tell whoever runs the server why, once per reason and without the address.
      if (trouble !== (trouble = reason(error))) console.warn('Procedure source: ' + trouble)
      if (!last) throw error
      last = { ...last, stale: true }
    }
    return last
  }
  return async (now = Date.now()) => {
    if (active) return active
    if (last && now - tried < SHARED && now >= tried) return last
    active = read(now).finally(() => {
      active = undefined
    })
    return active
  }
}
