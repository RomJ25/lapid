import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { api } from '../server/api.ts'
import { parse, procedureSource } from '../server/procedure.ts'
import { parseProcedure, procedureFor } from '../src/system/contract.ts'
import { readLines } from '../src/system/lines.ts'
import { sampleProcedure } from '../src/config/procedure.ts'
import { catalog } from '../src/config/catalog.ts'
const now = Date.parse('2026-12-21T10:00:10Z')
const [first, second] = catalog.map((c) => c.id)
const health = { missingFilesPct: 0, missingHebrewPct: 0, clientKiB: 360 }
const ask = (read, at = now, headers) =>
  api(new Request('https://local.test/api/v1/procedure', { headers }), undefined, health, at, read)
// A stand-in for the system on the internal network, over real HTTP.
async function source(t, answer) {
  const state = { answer, hits: 0 }
  const server = createServer((req, res) => {
    state.hits++
    state.answer(res, req)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  state.server = server
  state.url = 'http://127.0.0.1:' + server.address().port + '/procedure'
  return state
}
const send =
  (body, type = 'application/json', status = 200) =>
  (res) => {
    res.writeHead(status, { 'content-type': type })
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body))
  }

test('without an address the procedure is a marked sample', async () => {
  const response = await ask(undefined)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  const value = parseProcedure(await response.json())
  assert.equal(value.sample, true)
  assert.equal(value.general, sampleProcedure)
  assert.equal((await ask(undefined, now, { 'sec-fetch-site': 'cross-site' })).status, 403)
})

test('each category gets its own text, and the general one where it has none', async (t) => {
  const s = await source(
    t,
    send({
      general: 'כללי',
      categories: { [first]: ['שורה 1', 'שורה 2'], unknown: 'x', [second]: '' },
    }),
  )
  const value = parseProcedure(await (await ask(procedureSource(s.url))).json())
  assert.deepEqual(value, {
    version: 1,
    general: 'כללי',
    categories: { [first]: 'שורה 1\nשורה 2' },
    readAt: now,
    stale: false,
    sample: false,
  })
  assert.equal(procedureFor(value, first), 'שורה 1\nשורה 2')
  assert.equal(procedureFor(value, second), 'כללי')
  assert.equal(procedureFor(value), 'כללי')
})

test('a plain text source serves every category, in its own character set', async (t) => {
  const s = await source(
    t,
    send('\ufeff1. ראשון\r\n\r\n\r\n\r\n2. שני\u0007\r\n', 'text/plain; charset=utf-8'),
  )
  const value = parseProcedure(await (await ask(procedureSource(s.url))).json())
  assert.equal(value.general, '1. ראשון\n\n2. שני')
  s.answer = send(Buffer.from([0xf9, 0xec, 0xe5, 0xed]), 'text/plain; charset=windows-1255')
  assert.equal((await procedureSource(s.url)(now)).general, 'שלום')
})

test('a changed text arrives on the next reading, and open tabs share one', async (t) => {
  const s = await source(t, send({ general: 'ישן' }))
  const read = procedureSource(s.url)
  const all = await Promise.all([read(now), read(now), read(now)])
  assert(all.every((v) => v.general === 'ישן'))
  assert.equal(s.hits, 1)
  s.answer = send({ general: 'חדש' })
  assert.equal((await read(now + 1000)).general, 'ישן')
  const next = await read(now + 30_000)
  assert.equal(next.general, 'חדש')
  assert.equal(next.readAt, now + 30_000)
  assert.equal(s.hits, 2)
})

test('an outage keeps the last good text with its time, then recovers', async (t) => {
  const s = await source(t, send({ general: 'טקסט' }))
  const read = procedureSource(s.url)
  await read(now)
  const broken = [
    send('down', 'text/plain', 503),
    send('<!doctype html><p>התחברות</p>', 'text/html'),
    send('{"general":', 'application/json'),
    send({ general: 7 }),
    send({ general: '', categories: {} }),
    send({ categories: [] }),
    send('', 'text/plain'),
    send('x'.repeat(600 * 1024), 'text/plain'),
    send('x'.repeat(30_000), 'text/plain'),
    (res) => res.destroy(),
    (res) => {
      res.writeHead(302, { location: '/elsewhere' })
      res.end()
    },
  ]
  for (const [i, answer] of broken.entries()) {
    s.answer = answer
    const response = await ask(read, now + (i + 1) * 30_000)
    assert.equal(response.status, 200, 'case ' + i)
    const value = parseProcedure(await response.json())
    assert.deepEqual([value.general, value.stale, value.readAt], ['טקסט', true, now], 'case ' + i)
  }
  s.answer = send({ general: 'חזר' })
  const back = await read(now + 900_000)
  assert.deepEqual([back.general, back.stale, back.readAt], ['חזר', false, now + 900_000])
})

test('with no text yet an outage is an error, never the sample', async (t) => {
  const s = await source(t, send('down', 'text/plain', 500))
  const read = procedureSource(s.url)
  const response = await ask(read)
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { error: 'procedure_unavailable' })
  s.answer = send({ general: 'עכשיו' })
  assert.equal((await ask(read, now + 100)).status, 200)
  assert.equal((await ask(procedureSource('ftp://127.0.0.1/x'))).status, 503)
  assert.equal((await ask(procedureSource('not an address'))).status, 503)
})

test('a source that hangs is given up after five seconds', async (t) => {
  const s = await source(t, () => {})
  const began = performance.now()
  assert.equal((await ask(procedureSource(s.url))).status, 503)
  const took = performance.now() - began
  assert(took > 4500 && took < 7000, String(took))
})

test('the contract refuses anything that is not a complete procedure', async () => {
  const good = await procedureSource()(now)
  for (const bad of [
    null,
    { ...good, version: 2 },
    { ...good, general: 5 },
    { ...good, general: '' },
    { ...good, categories: { nothing: 'x' } },
    { ...good, categories: { [first]: '' } },
    { ...good, readAt: 0 },
    { ...good, stale: undefined },
  ])
    assert.throws(() => parseProcedure(bad))
  assert.throws(() => parse('<p>'))
})

test('lines are recognised as steps, points, headings and text without losing a word', () => {
  const lines = readLines('לפני הכול:\n1. ראשון\n2) שני\n\n- נקודה\n• עוד\nטקסט רגיל 1.5 ועוד.')
  assert.deepEqual(
    lines.map(({ kind, mark, text, gap }) => [kind, mark, text, gap]),
    [
      ['head', undefined, 'לפני הכול:', false],
      ['step', '1', 'ראשון', false],
      ['step', '2', 'שני', false],
      ['point', undefined, 'נקודה', true],
      ['point', undefined, 'עוד', false],
      ['text', undefined, 'טקסט רגיל 1.5 ועוד.', false],
    ],
  )
  const keys = readLines('א\nא\nב').map((l) => l.key)
  assert.equal(new Set(keys).size, 3)
})
