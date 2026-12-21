// Exercise the actual production React bundle with a deterministic API and DOM.
// No network or persisted service data. Pixel rendering is tested separately.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInContext } from 'node:vm'
import { setTimeout as sleep } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { catalog, display } from '../src/config/catalog.ts'
import { communication } from '../src/config/communication.ts'
import { readAtlas } from '../src/atlas/boundaries.ts'
import { HOUR, MINUTE, MAX_MINUTES, hour, monthEdge, stamp } from '../src/insights/time.ts'
const root = '.cache/client/'
const end = Date.parse('2026-10-14T10:05:00Z'),
  def = catalog[0]
const row = (time, peak) => ({ hour: hour(time), category: def.id, peak, total: peak, checks: 1 })
const initial = () => ({
  version: 1,
  asOf: end,
  from: monthEdge(end, 6),
  rows: [
    row(end - 12 * HOUR, def.limits[2]),
    row(end - HOUR, def.limits[2]),
    row(end, def.limits[0]),
  ],
})
function mount(t) {
  const dom = new JSDOM(readFileSync(root + 'index.html', 'utf8'), {
    url: 'https://local.test/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  const w = dom.window,
    d = w.document
  const state = {
    snapshot: initial(),
    guide: communication,
    failed: false,
    images: 0,
    errors: [],
    failImages: false,
    calls: [],
  }
  let minute
  const one = (s) => d.querySelector(s),
    all = (s) => [...d.querySelectorAll(s)]
  const waitFor = async (selector, check = () => true) => {
    for (let i = 0; i < 300; i++) {
      if (state.errors.length) throw state.errors[0]
      const el = one(selector)
      if (el && check(el)) return el
      await sleep(10)
    }
    assert.fail('Timed out waiting for ' + selector + ' | ' + d.body.textContent.slice(0, 320))
  }
  const click = async (selector) => {
    const el = await waitFor(selector)
    el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }))
    await sleep(20)
  }
  const key = async (selector, key) => {
    const el = await waitFor(selector)
    el.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true }))
    await sleep(10)
  }
  w.addEventListener('error', (e) => state.errors.push(e.error ?? Error(e.message)))
  t.after(() => {
    w.close()
    assert.deepEqual(state.errors, [])
  })
  w.console.error = (...args) => {
    if (!args.some((x) => x?.message === 'offline test image'))
      state.errors.push(Error(String(args[0]).slice(0, 260)))
  }
  Object.assign(w, {
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    Image: class {
      decode() {
        state.images++
        return state.failImages
          ? Promise.reject(Error('offline test image'))
          : new Promise(() => {})
      }
    },
    matchMedia: () => ({ matches: true }),
    structuredClone,
  })
  w.HTMLCanvasElement.prototype.getContext = () => ({})
  d.fonts = { ready: Promise.resolve() }
  w.HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  w.HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
  w.HTMLElement.prototype.scrollIntoView = () => {}
  const interval = w.setInterval.bind(w)
  w.setInterval = (fn, ms, ...args) => {
    if (ms === 60000) {
      minute = fn
      return 123456
    }
    return interval(fn, ms, ...args)
  }
  w.fetch = async (path, opts) => {
    state.calls.push(path)
    assert.equal(opts.cache, 'no-store')
    if (path === '/api/v1/communications') return Response.json(state.guide)
    if (state.failed) return Response.json({ error: 'service_unavailable' }, { status: 503 })
    assert(path.startsWith('/api/v1/snapshot'))
    return Response.json(state.snapshot)
  }
  runInContext(readFileSync(root + 'app.js', 'utf8'), dom.getInternalVMContext(), {
    filename: 'app.js',
  })
  return {
    state,
    one,
    all,
    waitFor,
    click,
    key,
    tick: async () => {
      assert(minute)
      await minute()
      await sleep(20)
    },
  }
}
test('configured area count, RTL layout, retry imagery, six-month keyboard control and category badges', async (t) => {
  const { state, waitFor, all, click, key, one } = mount(t)
  state.failImages = true
  const source = JSON.parse(readFileSync('src/config/civil.geojson', 'utf8'))
  await waitFor('.network.connected')
  assert.equal(one('html').dir, 'rtl')
  assert(!one('input[type=file]'))
  assert.equal(all('.nameRow').length, readAtlas(source, 'civil.geojson').places.length)
  await waitFor('.loading button')
  state.failImages = false
  await click('.loading button')
  assert(state.images > 4)
  await click('.nameButton')
  assert.equal(all('.nameRow.active').length, 1)
  await click('.clock')
  await key('[role=slider]', 'End')
  await waitFor('.clock', (el) => el.textContent.includes('6 חודשים'))
  assert.equal(one('[data-minutes="' + MAX_MINUTES + '"]').getAttribute('aria-pressed'), 'true')
  await key('[role=slider]', 'Escape')
  assert(!one('.clockBox'))
  await click('.tabs button:nth-of-type(2)')
  await waitFor('.appMatrix')
  assert.equal(all('.appButton').length, catalog.length + 1)
  assert.equal(one('.appButton .appArt bdi').textContent, '3')
  assert.equal(one('.merged .appArt bdi').textContent, '3')
  await click('.appButton')
  assert.equal(all('.eventLine').length, 3)
  await click('.clock')
  await click('[data-minutes="60"]')
  await click('.clock')
  assert.equal(all('.eventLine').length, 1)
})

test('an open incident follows the latest hourly peak, failed fetches, retries and window expiry', async (t) => {
  const { state, waitFor, one, click, tick } = mount(t)
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  const events = await waitFor('.eventLine')
  assert(events.textContent.includes(def.issue))
  await click('.eventLine')
  state.guide = {}
  await click('.inlineDetail button')
  await waitFor('dialog .exception[data-level="1"]')
  state.guide = communication
  await click('dialog [role=alert] button')
  await waitFor('dialog .guide ol')
  state.snapshot = {
    version: 1,
    from: hour(end),
    asOf: end + MINUTE,
    rows: [{ ...row(end, def.limits[2]), checks: 2, total: def.limits[0] + def.limits[2] }],
  }
  await tick()
  await waitFor('dialog .exception[data-level="3"]')
  assert.equal(one('dialog .exception dd').textContent, display(def.limits[2], def.unit))
  assert(one('.picked[data-level="3"]'))
  assert(state.calls.includes('/api/v1/snapshot?since=' + end))
  state.failed = true
  await tick()
  await waitFor('.offline')
  assert(one('dialog [role=alert]'))
  assert(one('dialog .exception'))
  state.failed = false
  state.snapshot = { ...state.snapshot, asOf: end + 5 * HOUR, rows: [] }
  await tick()
  await waitFor('dialog [role=status]', (el) => el.textContent.includes('חלון הזמן'))
  assert(!one('dialog .exception'))
  await click('dialog .square')
  assert(!one('.eventLine'))
  assert(!one('.offline'))
})

test('a histogram bin can open any of its hours, including the oldest, without guessing', async (t) => {
  const { state, waitFor, click, key, one, all } = mount(t)
  const peak = def.limits[2]
  state.snapshot.rows = [row(end - HOUR, peak), row(end, peak)]
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await click('.switch button:nth-child(2)')
  assert.equal(all('[data-bin]').length, 10)
  const bin = all('[data-bin] rect').findIndex((b) => Number(b.getAttribute('height')) > 0)
  assert(bin >= 0)
  for (let i = 0; i <= bin; i++) await key('.plotSVG', 'ArrowRight')
  await key('.plotSVG', 'Enter')
  await waitFor('.binHours')
  assert.equal(all('.binHours button').length, 2)
  assert(one('.binHours button:last-child').textContent.includes(stamp(hour(end) - HOUR)))
  await click('.binHours button:last-child')
  await waitFor('dialog .exception')
  assert(one('.event:nth-of-type(2).picked'))
  assert.equal(all('dialog').length, 1)
  await click('dialog .square')
  assert(one('.switch button:first-child[aria-pressed="true"]'))
})

test('first-load outage, retry, real zero, independent communications guide and empty state', async (t) => {
  const { state, waitFor, click, one, tick } = mount(t)
  state.failed = true
  await waitFor('.offline')
  await click('.clock')
  assert(one('.clockFoot').textContent.includes('טרם התקבל עדכון'))
  await click('.clock')
  state.failed = false
  state.snapshot.rows = [row(end, 0)]
  await click('.offline button')
  await waitFor('.network.connected')
  await click('.actions .bell')
  assert(one('.plotSVG'))
  assert(!one('.eventLine'))
  await click('.actions .info')
  await click('.guideAccess')
  await waitFor('dialog .guide ol')
  assert(one('dialog').textContent.includes(communication.steps[0]))
  await click('dialog .square')
  state.snapshot = { ...state.snapshot, asOf: end + MINUTE, rows: [] }
  await tick()
  await waitFor('.plot .empty')
  assert(!one('.plotSVG'))
})

test('a six-month jump to the oldest hour mounts just its page, with working navigation back', async (t) => {
  const { state, waitFor, click, key, one, all } = mount(t)
  const first = monthEdge(end, 6)
  const hours = 1 + (hour(end) - first) / HOUR
  state.snapshot.rows = Array.from({ length: hours }, (_, i) =>
    row(first + i * HOUR, def.limits[0]),
  )
  await waitFor('.network.connected')
  await click('.clock')
  await click('[data-minutes="' + MAX_MINUTES + '"]')
  await click('.clock')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  assert.equal(all('.event').length, 48)
  await key('.plotSVG', 'ArrowRight')
  await key('.plotSVG', 'Enter')
  await waitFor('.picked')
  assert.equal(one('.picked time').getAttribute('datetime'), new Date(first).toISOString())
  assert(all('.event').length <= 48)
  await click('dialog .square')
  await click('.feedItems .panelFoot')
  await waitFor('.feedItems', () => all('.event').length === 48 && !one('.picked'))
  await click('.feedItems .panelFoot:last-child')
  await waitFor('.picked')
})
