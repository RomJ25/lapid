import { api } from './api.ts'
import { procedureSource } from './procedure.ts'
import type { Database, BuildHealth } from './hourly.ts'
// These constants are injected from the exact Vite output at build time.
declare const FILES: Record<string, [string, string]>
declare const HEALTH: BuildHealth
const webHeaders = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy':
    "default-src 'self'; connect-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
  'cache-control': 'private, no-cache',
}
// Avoid allocating one JS string per byte when serving the elevation textures.
function unpack(encoded: string) {
  const source = atob(encoded)
  const bytes = new Uint8Array(source.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = source.charCodeAt(i)
  return bytes
}
type Settings = { DB: Database; PROCEDURE_URL?: string }
// One reader per address, so that requests share its last good text.
let source: { address?: string; read: ReturnType<typeof procedureSource> } | undefined
function procedure(address?: string) {
  if (!source || source.address !== address) source = { address, read: procedureSource(address) }
  return source.read
}
export default {
  async fetch(request: Request, env: Settings) {
    const path = new URL(request.url).pathname
    if (path.startsWith('/api/'))
      return api(request, env.DB, HEALTH, undefined, procedure(env.PROCEDURE_URL))
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 })
    const key = path === '/' ? '/index.html' : path
    if (!Object.hasOwn(FILES, key))
      return new Response('Not found', { status: 404, headers: webHeaders })
    const [mime, base64] = FILES[key]
    const body = request.method === 'HEAD' ? null : unpack(base64)
    return new Response(body, { headers: { ...webHeaders, 'content-type': mime } })
  },
}
