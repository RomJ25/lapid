// Exercise the actual production React bundle with a deterministic API and DOM.
// No network or persisted service data. Pixel rendering is tested separately.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInContext } from 'node:vm'
import { setTimeout as sleep } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { catalog, exact, reading, levelText } from '../src/config/catalog.ts'
import { sampleProcedure } from '../src/config/procedure.ts'
import { readAtlas } from '../src/atlas/boundaries.ts'
import { HOUR, MINUTE, MAX_MINUTES, hour, monthEdge, stamp } from '../src/insights/time.ts'
const root = '.cache/client/'
const end = Date.parse('2026-10-14T10:05:00Z'),
  def = catalog[0]
const row = (time, peak) => ({ hour: hour(time), category: def.id, peak, total: peak, checks: 1 })
const text = (general, categories = {}) => ({
  version: 1,
  general,
  categories,
  readAt: Date.now(),
  stale: false,
  sample: false,
})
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
function mount(t, motion = false, beforeLaunch = () => {}) {
  const dom = new JSDOM(readFileSync(root + 'index.html', 'utf8'), {
    url: 'https://local.test/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  const w = dom.window,
    d = w.document
  const state = {
    snapshot: initial(),
    procedure: text('כללי'),
    failed: false,
    images: 0,
    errors: [],
    failImages: false,
    calls: [],
  }
  let minute, halfMinute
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
    matchMedia: () => ({ matches: !motion }),
    structuredClone,
  })
  state.transitions = 0
  d.startViewTransition = (update) => {
    state.transitions++
    const ready = Promise.resolve().then(update)
    return { ready, finished: ready, skipTransition() {} }
  }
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
    if (ms === 30000) {
      halfMinute = fn
      return 654321
    }
    return interval(fn, ms, ...args)
  }
  const stop = w.clearInterval.bind(w)
  w.clearInterval = (id) => {
    if (id === 654321) halfMinute = undefined
    else stop(id)
  }
  w.fetch = async (path, opts) => {
    state.calls.push(path)
    assert.equal(opts.cache, 'no-store')
    if (path === '/api/v1/procedure') {
      if (state.holdText) await state.holdText
      return state.sourceDown
        ? Response.json({ error: 'procedure_unavailable' }, { status: 503 })
        : Response.json(state.procedure)
    }
    if (state.hold) await state.hold
    if (state.failed) return Response.json({ error: 'service_unavailable' }, { status: 503 })
    assert(path.startsWith('/api/v1/snapshot'))
    return Response.json(state.snapshot)
  }
  beforeLaunch(w, state)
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
    // The half-minute reading of the open procedure.
    reread: async () => {
      assert(halfMinute, 'the procedure is not being read')
      halfMinute()
      await sleep(30)
    },
    reading: () => !!halfMinute,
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
  await click('.inlineDetail .detailsLink')
  await waitFor('dialog .exception[data-level="1"]')
  assert(one('dialog .procedureCall'))
  state.snapshot = {
    version: 1,
    from: hour(end),
    asOf: end + MINUTE,
    rows: [{ ...row(end, def.limits[2]), checks: 2, total: def.limits[0] + def.limits[2] }],
  }
  await tick()
  await waitFor('dialog .exception[data-level="3"]')
  assert.equal(one('dialog .exception dd').textContent, exact(def.limits[2]))
  assert.equal(one('dialog .exception dl div:nth-child(2) dd').textContent, exact(def.limits[0]))
  // The level is colour for the eye and a hidden word for a screen reader.
  assert(one('dialog .exception .sideSr').textContent.includes(levelText[3]))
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
  await waitFor('dialog [role=status]', (el) =>
    el.textContent.includes('השעה שנבחרה מחוץ לטווח המוצג'),
  )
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

test('first-load outage, retry, real zero, independent procedure text and empty state', async (t) => {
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
  state.procedure = { ...text(sampleProcedure), sample: true }
  await click('.procedureAccess')
  await waitFor('.procedureLines')
  assert(!one('dialog'))
  assert(one('.procedure').textContent.includes('ציינו את שם הבדיקה'))
  // Until a source is set, the text is never presented as the real one.
  assert(one('.procedure footer').textContent.includes('נוסח לדוגמה'))
  await click('.procedure .square')
  await waitFor('.desk:not(.withProcedure)')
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
  await click('.feedPage button')
  await waitFor('.feedPage', (e) => e.textContent.includes('1–48'))
  assert.equal(one('.event time').dateTime, new Date(hour(end)).toISOString())
  assert(!one('.feedPage button'))
})

test('the combined chart opens a breakdown by category and links back to real details', async (t) => {
  const { state, waitFor, click, key, all, one } = mount(t)
  state.snapshot.rows = catalog.map((c, i) => ({
    ...row(end, i === 0 ? c.limits[0] : 0),
    category: c.id,
  }))
  await waitFor('.network.connected')
  await click('.actions .bell')
  await key('.plotSVG', 'End')
  await key('.plotSVG', 'Enter')
  await waitFor('dialog .hourInspector')
  assert.equal(all('dialog .hourInspector section').length, catalog.length)
  await click('.hourInspector button')
  await waitFor('dialog .exception')
  assert.equal(one('.plotTitle strong').textContent, def.name)
  assert.equal(all('dialog').length, 1)
  assert.equal(state.transitions, 0)
})
test('hourly readings remain inspectable when there are no alerts, with hover and keyboard linkage', async (t) => {
  const { state, waitFor, click, key, one, all } = mount(t)
  state.snapshot.rows = [row(end - HOUR, 0), row(end, 0)]
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await waitFor('.sampleRow')
  assert.equal(all('.sampleRow').length, 2)
  await key('.plotSVG', 'End')
  await waitFor('.sampleRow[data-related=true]')
  assert(one('.traceTip').textContent.includes('0'))
  await key('.plotSVG', 'Enter')
  await waitFor('dialog .hourInspector dl')
  assert.deepEqual(
    all('dialog dt').map((e) => e.textContent),
    ['שיא', 'סף התרעה', 'ממוצע', 'אחוז מהסף', 'בדיקות', 'לעומת השעה הקודמת'],
  )
  await click('dialog .square')
  await click('.feedToggle button:nth-child(2)')
  await click('.sampleRow')
  await waitFor('.hourInspector')
  assert(!state.calls.includes('/api/v1/procedure'))
})
test('navigator zoom, track panning, histogram and reset share one clock selection', async (t) => {
  const { state, waitFor, click, key, one, all } = mount(t)
  state.snapshot.rows = Array.from({ length: 24 }, (_, i) =>
    row(end - (23 - i) * HOUR, def.limits[0]),
  )
  await waitFor('.network.connected')
  await click('.clock')
  await click('[data-minutes="1440"]')
  await click('.clock')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await waitFor('.navigator')
  const clock = one('.clock').textContent
  assert.equal(all('[data-hour]').length, 24)
  await click('.navigator [aria-label="הגדלה"]')
  await waitFor('.overview', (e) => e.getAttribute('aria-valuemax') === '12')
  await key('.overview', 'Home')
  assert.equal(one('.overview').getAttribute('aria-valuenow'), '0')
  await key('.overview', 'End')
  assert.equal(one('.overview').getAttribute('aria-valuenow'), '12')
  await click('.switch button:nth-child(2)')
  assert.equal(all('[data-bin]').length, 10)
  assert(one('.coverage').textContent.includes('12 / 12'))
  await click('.navigator [aria-label="כל הטווח"]')
  assert.equal(one('.clock').textContent, clock)
  assert(one('.coverage').textContent.includes('24 / 24'))
  assert.equal(state.calls.length, 1)
})
test('view transition runs on navigation, not on a background poll, and the average is optional', async (t) => {
  const { state, waitFor, one, click, tick } = mount(t, true)
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await waitFor('[data-layer=average]')
  assert.equal(state.transitions, 2)
  const trace = one('[data-layer=trend]')
  await click('.meanKey')
  assert(!one('[data-layer=average]'))
  await tick()
  assert.equal(one('[data-layer=trend]'), trace)
  assert.equal(state.transitions, 2)
  await click('.plotHome')
  await waitFor('.launcher')
  assert.equal(state.transitions, 3)
})
test('the readings tab and the alert feed both follow the hovered time', async (t) => {
  const { waitFor, one, click, key } = mount(t)
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await key('.plotSVG', 'Home')
  await waitFor('.event[data-related=true]')
  assert(one('.traceTip').textContent.includes(stamp(hour(end - HOUR))))
  await key('.plotSVG', 'Escape')
  await click('.feedToggle button:nth-child(2)')
  one('.sampleRow').focus()
  await waitFor('.traceTip', (el) => el.textContent.includes(stamp(hour(end))))
})

test('a real graph click resolves the visible alert instead of the neighboring hour', async (t) => {
  const { state, click, one, waitFor } = mount(t)
  const value = def.limits[1]
  state.snapshot.rows = [row(end - 2 * HOUR, 0), row(end - HOUR, value), row(end, 0)]
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  const svg = await waitFor('.plotSVG')
  assert.equal(one('.plotHit').getAttribute('fill'), 'none')
  svg.getBoundingClientRect = () => ({ left: 25, top: 40, width: 450, height: 288 })
  const mark = one('[data-hour="' + hour(end - HOUR) + '"]')
  const [x, y] = mark.getAttribute('transform').slice(10, -1).split(' ').map(Number)
  const window = svg.ownerDocument.defaultView
  const opts = { bubbles: true, clientX: 25 + x * 2, clientY: 40 + y * 2 }
  svg.dispatchEvent(new window.MouseEvent('pointermove', opts))
  await waitFor('.traceTip')
  assert.equal(one('.traceTip strong').textContent, reading(value, def.limits[0]))
  svg.dispatchEvent(new window.MouseEvent('click', opts))
  await waitFor('.exception[data-level="2"]')
  assert.equal(one('dialog dd').textContent, exact(value))
})

test('dragging the navigator crops the view and a double click restores the full hour set', async (t) => {
  const { state, click, one, waitFor } = mount(t)
  state.snapshot.rows = Array.from({ length: 24 }, (_, i) => row(end - (23 - i) * HOUR, 0))
  await waitFor('.network.connected')
  await click('.clock')
  await click('[data-minutes="1440"]')
  await click('.clock')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  const track = await waitFor('.overview')
  track.setPointerCapture = () => {}
  track.getBoundingClientRect = () => ({ left: 10, top: 20, width: 480, height: 36 })
  const w = track.ownerDocument.defaultView
  function emit(type, x) {
    const ev = new w.MouseEvent(type, { bubbles: true, button: 0, clientX: x + 10, clientY: 35 })
    Object.defineProperty(ev, 'pointerId', { value: 1 })
    track.dispatchEvent(ev)
  }
  emit('pointerdown', 65)
  emit('pointermove', 165)
  emit('pointerup', 165)
  await waitFor('.overview', (e) => e.getAttribute('aria-valuenow') === '3')
  assert(one('.coverage').textContent.includes('6 / 6'))
  emit('dblclick', 165)
  await waitFor('.coverage', (e) => e.textContent.includes('24 / 24'))
})

test('a reverse plot drag selects hours, suppresses the trailing click and survives a category change', async (t) => {
  const { state, one, waitFor, key, click } = mount(t)
  state.snapshot.rows = Array.from({ length: 24 }, (_, i) =>
    catalog.slice(0, 2).map((c, j) => ({
      ...row(end - (23 - i) * HOUR, j ? 0 : i + 1),
      category: c.id,
    })),
  ).flat()
  await waitFor('.network.connected')
  await click('.clock')
  await click('[data-minutes="1440"]')
  await click('.clock')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  const clock = one('.clock').textContent
  const svg = await waitFor('.plotSVG')
  svg.setPointerCapture = () => {}
  svg.getBoundingClientRect = () => ({ left: 10, top: 0, width: 450, height: 288 })
  const w = svg.ownerDocument.defaultView
  const fire = (type, x) => {
    const ev = new w.MouseEvent(type, {
      bubbles: true,
      button: 0,
      clientX: 10 + x * 2,
      clientY: 120,
    })
    Object.defineProperty(ev, 'pointerId', { value: 4 })
    svg.dispatchEvent(ev)
  }
  fire('pointerdown', 181)
  fire('pointermove', 90)
  const brush = await waitFor('.selection')
  const hours = Number(brush.dataset.selectedHours)
  assert(hours > 3 && hours < 24)
  await key('.plotSVG', 'Escape')
  assert(!one('.selection'))
  assert(one('.coverage').textContent.includes('24 / 24'))
  fire('pointerdown', 181)
  fire('pointermove', 90)
  fire('pointerup', 90)
  fire('click', 90)
  await waitFor('.coverage', (el) => el.textContent.includes(hours + ' / ' + hours))
  assert(!one('dialog'))
  const selector = one('.plotTitle select')
  selector.value = catalog[1].id
  selector.dispatchEvent(new w.Event('change', { bubbles: true }))
  await waitFor('.plotTitle strong', (el) => el.textContent === catalog[1].name)
  assert(one('.coverage').textContent.includes(hours + ' / ' + hours))
  assert.equal(one('.clock').textContent, clock)
  assert.equal(state.transitions, 0)
  await key('.plotSVG', 'Enter')
  assert(one('.hourInspector'))
  assert.equal(state.calls.length, 1)
})

test('motion stays scoped to explicit actions and clears the shared icon after capture', async (t) => {
  const { state, one, waitFor, click, tick } = mount(t, true)
  await waitFor('.network.connected')
  const doc = one('html').ownerDocument
  const scopes = []
  doc.startViewTransition = (update) => {
    scopes.push([doc.documentElement.dataset.motion, doc.documentElement.dataset.carry])
    const ready = Promise.resolve().then(update)
    return { ready, finished: ready, skipTransition() {} }
  }
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await click('.switch button:nth-child(2)')
  const first = one('[data-bin]')
  await tick()
  assert.equal(one('[data-bin]'), first)
  await click('.switch button:nth-child(2)')
  await click('.switch button:first-child')
  await click('.plotHome')
  await waitFor('.launcher')
  const icon = '--carry-id-' + def.id
  assert.deepEqual(scopes, [
    ['scene', undefined],
    ['scene', icon],
    ['plot', undefined],
    ['plot', undefined],
    ['scene', icon],
  ])
  assert.equal(doc.documentElement.style.getPropertyValue(icon), '')
  assert.equal(doc.documentElement.dataset.motion, undefined)
  assert.equal(state.errors.length, 0)
})

test('interrupted and unavailable snapshots still leave the most recent category interactive', async (t) => {
  const { one, click, waitFor } = mount(t, true)
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  const doc = one('html').ownerDocument
  let finish
  doc.startViewTransition = (update) => {
    const ready = new Promise((resolve) => {
      finish = () => {
        update()
        resolve()
      }
    })
    return { ready, finished: ready, skipTransition() {} }
  }
  await click('.appButton')
  doc.startViewTransition = () => {
    throw new Error('Snapshot not available')
  }
  await click('.merged')
  await waitFor('.plotTitle strong')
  finish()
  await sleep(5)
  assert.equal(one('.plotTitle strong').textContent, 'כל הקטגוריות')
  assert(!one('html').hasAttribute('data-motion'))
  assert(!one('html').hasAttribute('data-carry'))
  await click('.switch button:nth-child(2)')
  await waitFor('[data-bin]')
})

test('a quick second action does not drop the first one while it is still being captured', async (t) => {
  const { one, click, waitFor } = mount(t, true)
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  const doc = one('html').ownerDocument,
    late = []
  doc.startViewTransition = (update) => {
    const ready = new Promise((resolve) => late.push(() => resolve(update())))
    return { ready, finished: ready, skipTransition() {} }
  }
  await click('.switch button:nth-child(2)')
  assert(!one('[data-bin]'))
  const select = one('.plotTitle select')
  select.value = ''
  select.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }))
  for (const run of late) run()
  await sleep(20)
  assert.equal(one('.plotTitle strong').textContent, 'כל הקטגוריות')
  assert.equal(one('.switch button:nth-child(2)').getAttribute('aria-pressed'), 'true')
  assert(!one('html').hasAttribute('data-motion'))
})

test('combined hover connects the category to the measured hourly maximum without moving the main line', async (t) => {
  const { state, one, click, waitFor, all } = mount(t)
  state.snapshot.rows = catalog
    .slice(0, 2)
    .map((c, i) => ({ ...row(end, i ? 0.55 : 175), category: c.id }))
  await waitFor('.network.connected')
  await click('.bell')
  await waitFor('.sampleRow')
  const lower = all('.sampleRow').find((el) => el.textContent.includes(catalog[1].name))
  lower.focus()
  await waitFor('[data-linked-category]')
  assert.equal(one('[data-linked-category]').getAttribute('data-linked-category'), catalog[1].id)
  assert.equal(one('.traceTip strong').textContent, '55')
  lower.blur()
  await sleep(15)
  assert(!one('[data-linked-category]'))
})

test('comparison tracks use the same hour, scale and details and do not multiply the histogram', async (t) => {
  const { state, waitFor, one, all, click, key } = mount(t)
  state.snapshot.rows = [0, 1, 2]
    .flatMap((i) =>
      catalog.map((c, j) => ({
        ...row(end - i * HOUR, c.limits[0] * ([3, 1.3, 0.7, 0.6][j] ?? 0.5)),
        category: c.id,
      })),
    )
    .filter((p) => !(p.category === catalog[1].id && p.hour === hour(end - HOUR)))
  await waitFor('.network.connected')
  await click('.bell')
  await click('.compareToggle')
  assert.equal(all('[data-track]').length, catalog.length)
  const lock = '.trackLegend button:nth-child(2)'
  await click(lock)
  assert.equal(one(lock).getAttribute('aria-pressed'), 'true')
  await key('.plotSVG', 'End')
  await waitFor('[data-inspect-hour]')
  assert.equal(all('[data-reading]').length, catalog.length)
  assert.equal(one(lock + ' bdi').textContent, '130')
  assert.equal(one('.plotFoot .focusedValue').textContent, '1.3')
  await key('.plotSVG', 'ArrowLeft')
  assert.equal(one(lock + ' bdi').textContent, '—')
  assert.equal(one('.plotFoot .focusedValue').textContent, '—')
  assert.equal(all('[data-reading]').length, catalog.length - 1)
  await key('.plotSVG', 'End')
  await key('.plotSVG', 'Enter')
  await waitFor('.hourInspector')
  const meters = all('.ratioMeter i').map((m) => parseFloat(m.style.width))
  assert.equal(meters[0], 100)
  assert(Math.abs(meters[1] - 43.33333) < 0.0001)
  assert.equal(all('.meterLimit').length, catalog.length)
  await click('dialog .square')
  await click('.switch button:nth-child(2)')
  assert(!one('.trackLegend'))
  assert(!one('.compareToggle'))
  assert.equal(
    all('[data-bin]').reduce((count, b) => count + Number(b.dataset.alertHours), 0),
    3,
  )
  await click('.switch button:first-child')
  assert(one('[data-layer="comparison"]'))
  await click('.compareToggle')
  assert(one('[data-layer="trend"]'))
  assert.equal(state.calls.length, 1)
})
test('zoom motion is local without page transitions, survives a refresh and respects reduced motion', async (t) => {
  const { state, click, one, waitFor, tick } = mount(t, true)
  state.snapshot.rows = Array.from({ length: 24 }, (_, i) => row(end - i * HOUR, i + 1))
  await waitFor('.network.connected')
  const doc = one('html').ownerDocument
  doc.startViewTransition = undefined
  await click('.clock')
  await click('[data-minutes="1440"]')
  await click('.clock')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await waitFor('.plotData')
  const animations = []
  one('.plotData').animate = (frames, options) => {
    animations.push({ frames, options })
    return { cancel() {} }
  }
  await click('.navigator [aria-label="הגדלה"]')
  assert.equal(animations.length, 1)
  assert.equal(animations[0].options.duration, 240)
  assert(animations[0].frames.every((f) => !f.transform))
  assert.equal(animations[0].frames.at(-1).opacity, 1)
  assert.equal(one('.overview').getAttribute('aria-valuemax'), '12')
  await tick()
  assert.equal(animations.length, 1)
  await click('.navigator [aria-label="כל הטווח"]')
  assert.equal(animations.length, 2)
  doc.defaultView.matchMedia = () => ({ matches: true })
  await click('.navigator [aria-label="הגדלה"]')
  assert.equal(one('.overview').getAttribute('aria-valuemax'), '12')
  assert.equal(animations.length, 2)
  assert.equal(state.transitions, 0)
})

test('atlas search, result counts, keyboard, map reset and the fold button remain in sync', async (t) => {
  const { one, all, key, waitFor, click } = mount(t)
  const input = await waitFor('.search input')
  const w = input.ownerDocument.defaultView
  const change = async (value) => {
    Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(input, value)
    input.dispatchEvent(new w.Event('input', { bubbles: true }))
    await sleep(20)
  }
  const names = all('.nameButton strong').map((b) => b.textContent)
  assert.equal(one('.resultCount bdi').textContent, String(names.length))
  assert.equal(one('.fold').getAttribute('aria-controls'), one('aside').id)
  const unique = names.find((n) => names.filter((m) => m.includes(n)).length === 1)
  assert(unique)
  await change(unique + '\u05B0')
  assert.equal(one('.resultCount bdi').textContent, '1 / ' + names.length)
  await key('.search input', 'Enter')
  assert.equal(one('.nameRow.active strong').textContent, unique)
  await change('xxx-no-match')
  assert(one('.places .empty'))
  assert(one('.panelFoot bdi').textContent.includes(unique))
  await click('.clearSearch')
  assert.equal(input.ownerDocument.activeElement, input)
  assert.equal(all('.nameRow').length, names.length)
  await key('.search input', 'ArrowDown')
  assert.equal(input.ownerDocument.activeElement, one('.nameButton'))
  await key('.nameButton', 'End')
  assert.equal(input.ownerDocument.activeElement, all('.nameButton').at(-1))
  await key('.nameRow:last-child .nameButton', 'ArrowUp')
  assert.equal(input.ownerDocument.activeElement, all('.nameButton').at(-2))
  await change(unique)
  await key('.search input', 'Escape')
  assert.equal(input.value, '')
  await click('.fold')
  assert(one('aside[inert]'))
  assert(one('.fold[aria-expanded=false]'))
  await click('.fold')
  assert(!one('aside[inert]'))
  assert(one('.nameRow.active'))
  await click('.atlasPanel > .panelFoot')
  assert(!one('.nameRow.active'))
})
test('feed counts distinguish missing rows, zero readings, automatic selection and an explicitly empty tab', async (t) => {
  const { one, all, waitFor, click, state, tick } = mount(t)
  state.snapshot.rows = []
  await waitFor('.network.connected')
  await click('.bell')
  const counts = () => all('.feedToggle bdi').map((el) => el.textContent)
  assert.deepEqual(counts(), ['—', '—'])
  assert(!one('.sampleRow'))
  state.snapshot = { ...state.snapshot, asOf: end + MINUTE, rows: [row(end, 0)] }
  await tick()
  await waitFor('.sampleRow')
  assert.deepEqual(counts(), ['0', '1'])
  assert(one('.feedToggle button:nth-child(2)[aria-pressed=true]'))
  assert(one('.quiet'))
  await click('.feedToggle button')
  assert(one('.feedToggle button:first-child[aria-pressed=true]'))
  assert(!one('.sampleRow,.eventLine'))
  await click('.feedItems .empty button')
  assert(one('.sampleRow'))
  state.snapshot = { ...state.snapshot, asOf: end + 2 * MINUTE, rows: [row(end, def.limits[1])] }
  await tick()
  assert.deepEqual(counts(), ['1', '1'])
  assert(one('.sampleRow[data-level="2"]'))
  await click('.fold')
  assert(one('aside[inert]'))
  await click('.bell')
  assert(!one('aside[inert]'))
  assert(one('.eventLine'))
  assert(one('.fold[aria-expanded=true]'))
})
test('selecting a lower series preserves the combined scope, refreshed value and selection until deliberate drill-down', async (t) => {
  const { one, all, waitFor, click, state, tick } = mount(t)
  const secondary = catalog[1]
  const rows = (peak) => [row(end, def.limits[2]), { ...row(end, peak), category: secondary.id }]
  state.snapshot.rows = rows(secondary.limits[0] * 1.5)
  await waitFor('.network.connected')
  await click('.bell')
  assert.equal(all('.event').length, 2)
  const second = '.event[data-level="1"] .eventLine'
  one(second).focus()
  await waitFor('[data-linked-category]')
  await click(second)
  one(second).blur()
  await waitFor('.traceTip strong', (el) => el.textContent === '150')
  assert.equal(one('.plotTitle select').value, '')
  assert.equal(one('.event.picked .eventLine').getAttribute('aria-expanded'), 'true')
  assert.equal(one('[data-linked-category]').getAttribute('data-linked-category'), secondary.id)
  assert.equal(one('.feedToggle bdi').textContent, '2')
  await click('.inlineDetail .detailsLink')
  await waitFor('dialog .exception')
  await click('dialog .square')
  assert.equal(one('.plotTitle select').value, '')
  state.snapshot = { ...state.snapshot, asOf: end + MINUTE, rows: rows(secondary.limits[0] * 1.9) }
  await tick()
  await waitFor('.traceTip strong', (el) => el.textContent === '190')
  await click('.inlineDetail .drill')
  assert.equal(one('.plotTitle select').value, secondary.id)
  assert.equal(one('#feed-title').textContent, secondary.name)
  assert.equal(all('.eventLine').length, 1)
  assert(!one('.drill'))
  assert(one('.inlineDetail'))
})
test('temporary previews follow a new snapshot and clear on fold, tab switch and row removal', async (t) => {
  const { one, waitFor, click, state, tick } = mount(t)
  state.snapshot.rows = [row(end, 100)]
  await waitFor('.network.connected')
  await click('.bell')
  one('.sampleRow').focus()
  await waitFor('.traceTip strong', (el) => el.textContent === '40')
  state.snapshot = { ...state.snapshot, asOf: end + MINUTE, rows: [row(end, 200)] }
  await tick()
  await waitFor('.traceTip strong', (el) => el.textContent === '80')
  await click('.feedToggle button')
  assert(!one('.sampleRow'))
  await click('.feedToggle button:nth-child(2)')
  await click('.sampleRow')
  await waitFor('dialog .hourInspector')
  await click('dialog .square')
  assert(one('.sampleRow[aria-current=true]'))
  assert.equal(one('.plotTitle select').value, '')
  await click('.fold')
  assert(one('aside[inert]'))
  state.snapshot = { ...state.snapshot, asOf: end + 2 * MINUTE, rows: [] }
  await tick()
  assert(!one('.traceTip,.picked'))
  assert(one('.feedItems .empty'))
})

test('expanding and closing an alert preserves scroll and polling respects an explicit page change', async (t) => {
  const { state, one, click, tick, waitFor } = mount(t)
  const seed = Array.from({ length: 112 }, (_, i) => row(end - i * HOUR, def.limits[0]))
  state.snapshot.rows = seed
  await waitFor('.network.connected')
  await click('.clock')
  await click('[data-minutes="' + MAX_MINUTES + '"]')
  await click('.clock')
  await click('.bell')
  const list = one('.feedItems')
  list.scrollTop = 325
  await click('.eventLine')
  assert.equal(list.scrollTop, 325)
  await click('.eventLine')
  assert.equal(list.scrollTop, 325)
  await click('.eventLine')
  await click('.feedItems .panelFoot:last-child')
  await waitFor('.feedPage', (el) => el.textContent.includes('49–96'))
  assert.equal(list.scrollTop, 0)
  list.scrollTop = 175
  state.snapshot = {
    ...state.snapshot,
    asOf: end + HOUR,
    from: monthEdge(end + HOUR, 6),
    rows: [...seed, row(end + HOUR, def.limits[0])],
  }
  await tick()
  await waitFor('.feedPage', (el) => el.textContent.includes('113'))
  assert(one('.feedPage').textContent.includes('49–96'))
  assert.equal(list.scrollTop, 175)
  assert(!one('.picked'))
  await click('.feedItems .panelFoot')
  await waitFor('.picked')
  assert.equal(one('.picked time').dateTime, new Date(hour(end)).toISOString())
})

test('missing snapshot and SVG APIs use scoped CSS entrances and expose a local motion report', async (t) => {
  const { one, click, waitFor, state } = mount(t, true)
  state.snapshot.rows = Array.from({ length: 24 }, (_, i) => row(end - i * HOUR, i + 1))
  await waitFor('.network.connected')
  await click('.clock')
  await click('[data-minutes="1440"]')
  await click('.clock')
  const doc = one('html').ownerDocument,
    w = doc.defaultView
  doc.startViewTransition = undefined
  await click('.tabs button:nth-of-type(2)')
  assert.equal(one('.desk').dataset.lapidReveal, 'scene')
  await click('.appButton')
  await waitFor('.plotData')
  await click('.switch button:nth-child(2)')
  assert.equal(one('.plot').dataset.lapidReveal, 'plot')
  await click('.switch button:first-child')
  await click('.navigator [aria-label="הגדלה"]')
  assert.equal(one('.plotData').dataset.lapidReveal, 'zoom')
  const press = () =>
    w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'KeyM', altKey: true, shiftKey: true }))
  press()
  const panel = await waitFor('.motionCheck[open]')
  assert.match(panel.textContent, /ללא תמיכת דפדפן/)
  assert.match(panel.textContent, /הנפשה מקומית לפי זמן/)
  await click('.motionCheck input')
  await click('.motionCheck button')
  doc.startViewTransition = () => {
    state.transitions++
    throw Error('unexpected capture')
  }
  await click('.plotHome')
  assert(one('.launcher'))
  assert.equal(one('.desk').dataset.lapidReveal, 'scene')
  assert.equal(state.transitions, 0)
})
test('capture rejection and timeout commit once and ignore a late browser callback', async (t) => {
  const { click, waitFor, one } = mount(t, true)
  await waitFor('.network.connected')
  const doc = one('html').ownerDocument
  doc.startViewTransition = () => ({
    ready: Promise.reject(new Error('capture')),
    finished: Promise.resolve(),
    skipTransition() {},
  })
  await click('.tabs button:nth-of-type(2)')
  await waitFor('.launcher')
  assert.equal(one('.desk').dataset.lapidReveal, 'scene')
  await click('.appButton')
  let late,
    skipped = 0
  doc.startViewTransition = (commit) => {
    late = commit
    const pending = new Promise(() => {})
    return {
      ready: pending,
      finished: pending,
      skipTransition() {
        skipped++
      },
    }
  }
  await click('.switch button:nth-child(2)')
  await waitFor('[data-bin]')
  assert.equal(skipped, 1)
  assert.equal(one('.plot').dataset.lapidReveal, 'plot')
  assert(!one('html').dataset.motion)
  assert(!one('html').dataset.carry)
  late()
  await sleep(25)
  assert(one('[data-bin]'))
})
test('with reduced motion both navigation and zoom still commit and no fallback motion is added', async (t) => {
  const { one, click, waitFor, state } = mount(t)
  state.snapshot.rows = Array.from({ length: 24 }, (_, i) => row(end - i * HOUR, i + 1))
  await waitFor('.network.connected')
  await click('.clock')
  await click('[data-minutes="1440"]')
  await click('.clock')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await click('.navigator [aria-label="הגדלה"]')
  await click('.switch button:nth-child(2)')
  await waitFor('[data-bin]')
  assert(!one('[data-lapid-reveal]'))
  assert.equal(state.transitions, 0)
})
test('the production stylesheet contains both version sentinels, local motion and accessibility rules', () => {
  const css = readFileSync(root + 'app.css', 'utf8').replace(/:\s+/g, ':')
  for (const part of [
    '--lapid-workspace:21',
    '--lapid-plot:21',
    'data-lapid-reveal',
    'prefers-reduced-motion',
    'lapidEntrance',
    'lapidZoom',
    'lapid-workspace',
    'lapid-plot',
    '@font-face',
  ])
    assert(css.includes(part), part)
})

test('vector map remains selectable through missing canvas, image decoders, resize observers and RAF', async (t) => {
  const { one, all, click, waitFor, key } = mount(t, true, (w) => {
    w.requestAnimationFrame = undefined
    w.cancelAnimationFrame = undefined
    w.ResizeObserver = undefined
    w.HTMLCanvasElement.prototype.getContext = () => null
  })
  await waitFor('.vectorTour')
  assert.equal(all('[data-vector-area]').length, 5)
  assert.equal(all('.vectorMap text').length, 5)
  assert.equal(one('.surfaces').getAttribute('aria-hidden'), 'true')
  await click('[data-vector-area="1"]')
  await waitFor('.vectorReset')
  assert.equal(all('.nameRow.active').length, 1)
  assert.equal(one('[data-vector-area="1"]').getAttribute('aria-pressed'), 'true')
  await click('.vectorReset')
  assert(!one('.vectorReset'))
  await key('[data-vector-area="2"]', 'Enter')
  assert(one('.vectorReset'))
  await click('.vectorTour')
  assert.equal(one('.vectorTour').getAttribute('aria-pressed'), 'true')
  await click('.vectorTour')
  assert.equal(one('.vectorTour').getAttribute('aria-pressed'), 'false')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await waitFor('.plotSVG')
})
test('explicit full playback is available with OS reduction, storage denial and missing view transitions', async (t) => {
  const { one, click, waitFor } = mount(t, false, (w) => {
    Object.defineProperty(w, 'localStorage', {
      get() {
        throw new Error('storage blocked')
      },
    })
    w.document.startViewTransition = undefined
  })
  await waitFor('.network.connected')
  const d = one('html').ownerDocument,
    w = d.defaultView
  const pick = async (mode) => {
    await click('.info')
    const input = await waitFor('dialog .motionOptions select')
    input.value = mode
    input.dispatchEvent(new w.Event('change', { bubbles: true }))
    await sleep(15)
    await click('dialog .square')
  }
  assert.equal(one('html').dataset.motionLevel, 'still')
  await pick('full')
  assert.equal(one('html').dataset.motionLevel, 'full')
  await click('.tabs button:nth-of-type(2)')
  assert.equal(one('.desk').dataset.lapidReveal, 'scene')
  await waitFor('.desk', (el) => el.dataset.lapidReveal === undefined)
  assert.equal(one('.desk').style.opacity, '')
  await pick('system')
  assert.equal(one('html').dataset.motionLevel, 'still')
  await click('.appButton')
  assert(one('.plotSVG'))
  assert(!one('[data-lapid-reveal]'))
})
test('a broken capture that finishes without invoking the update cannot swallow the navigation', async (t) => {
  const { one, click, waitFor } = mount(t, true)
  await waitFor('.network.connected')
  const doc = one('html').ownerDocument
  let late
  doc.startViewTransition = (fn) => {
    late = fn
    return {
      ready: Promise.resolve(),
      finished: Promise.resolve(),
      skipTransition() {
        throw Error('already closed')
      },
    }
  }
  await click('.tabs button:nth-of-type(2)')
  await waitFor('.appButton')
  await click('.appButton')
  await waitFor('.plotSVG')
  assert(!one('html').dataset.motion)
  assert(!one('html').dataset.carry)
  await click('.plotHome')
  await waitFor('.launcher')
  late()
  await sleep(30)
  assert(one('.launcher'))
})
test('a capture stuck after ready is released, local motion plays and the pending carry token is removed', async (t) => {
  const { one, click, waitFor } = mount(t, true)
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  const doc = one('html').ownerDocument
  let skipped = 0
  doc.startViewTransition = (fn) => {
    const ready = Promise.resolve().then(fn)
    return {
      ready,
      finished: new Promise(() => {}),
      skipTransition() {
        skipped++
      },
    }
  }
  await click('.appButton')
  await waitFor('.plotSVG')
  await waitFor('.desk', (el) => el.dataset.lapidReveal === 'scene')
  assert.equal(skipped, 1)
  assert.equal(one('html').dataset.carry, undefined)
  assert.equal(one('html').dataset.motion, undefined)
})

test('a native transition ending instantly gets local motion, a normally timed transition does not replay', async (t) => {
  const { one, click, waitFor } = mount(t, true)
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await waitFor('.launcher')
  assert.equal(one('.desk').dataset.lapidReveal, 'scene')
  const doc = one('html').ownerDocument
  doc.startViewTransition = (fn) => {
    const ready = Promise.resolve().then(fn)
    return { ready, finished: ready.then(() => sleep(140)), skipTransition() {} }
  }
  await click('.appButton')
  await waitFor('.plotSVG')
  await waitFor('html', (el) => !el.dataset.motion)
  assert(!one('[data-lapid-reveal]'))
  assert(!one('html').dataset.carry)
})

test('three-hour default always exposes reset after zooming and inspecting a point', async (t) => {
  const { state, waitFor, one, click, key } = mount(t)
  state.snapshot.rows = [row(end - 2 * HOUR, 5), row(end - HOUR, 10), row(end, 6)]
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  const before = one('.clock').textContent
  await key('.plotSVG', '+')
  assert(one('.coverage').textContent.includes('2 / 2'))
  assert(one('.navigator button[aria-label="כל הטווח"]'), 'visible reset for the two-hour view')
  await click('.navigator button[aria-label="כל הטווח"]')
  assert(one('.coverage').textContent.includes('3 / 3'))
  assert.equal(one('.clock').textContent, before)
  await key('.plotSVG', '+')
  await key('.plotSVG', 'End')
  await key('.plotSVG', 'Escape')
  assert(one('.coverage').textContent.includes('3 / 3'))
  await click('.navigator [aria-label="הגדלה"]')
  await key('.plotSVG', '0')
  assert.equal(one('.overview').getAttribute('aria-valuemax'), '0')
})

test('chart history reverses one step, restores even a blank interval and respects browser wheel shortcuts', async (t) => {
  const { state, waitFor, one, click, key } = mount(t)
  state.snapshot.rows = [row(end - 23 * HOUR, 8), row(end, 12)]
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await click('[data-lookback="1440"]')
  const clock = one('.clock').textContent
  const check = (n) =>
    assert.equal(one('.coverage bdi').textContent.split('/')[1].trim(), String(n))
  check(24)
  const win = one('html').ownerDocument.defaultView
  const el = one('.plot')
  el.getBoundingClientRect = () => ({ width: 225, left: 0, height: 144, top: 0 })
  function wheel(deltaY, ctrlKey = false) {
    return el.dispatchEvent(
      new win.WheelEvent('wheel', {
        deltaY,
        ctrlKey,
        clientX: 125,
        clientY: 25,
        bubbles: true,
        cancelable: true,
      }),
    )
  }
  assert(wheel(-80, true))
  check(24)
  assert.equal(wheel(-80), false)
  await waitFor('.plot .empty')
  check(12)
  await click('.navigator [aria-label="הגדלה"]')
  check(6)
  await click('.undoView')
  check(12)
  await key('.undoView', 'Escape')
  check(24)
  await click('.navigator [aria-label="הגדלה"]')
  await click('.plot .empty button')
  check(24)
  await click('.navigator [aria-label="הגדלה"]')
  one('.plot').dispatchEvent(new win.MouseEvent('dblclick', { bubbles: true }))
  await sleep(35)
  check(24)
  assert.equal(one('.clock').textContent, clock)
  await click('.navigator [aria-label="הגדלה"]')
  await click('.navigator [aria-label="הקטנה"]')
  check(24)
  assert.equal(state.calls.length, 1)
})

test('time presets and zoom out go past three hours through the one shared clock. Wheel zoom stays local', async (t) => {
  const { state, waitFor, one, click, key } = mount(t)
  state.snapshot.rows = Array.from({ length: 24 }, (_, i) => row(end - i * HOUR, 20 + i))
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  const before = one('.clock').textContent
  await click('.navigator [aria-label="הקטנה"]')
  await waitFor('[data-lookback="1440"][aria-pressed=true]')
  assert.notEqual(one('.clock').textContent, before)
  const clock = one('.clock').textContent
  const win = one('html').ownerDocument.defaultView
  const el = one('.plot')
  el.getBoundingClientRect = () => ({ width: 225, left: 0, height: 144, top: 0 })
  const wheel = (deltaY) =>
    el.dispatchEvent(
      new win.WheelEvent('wheel', {
        deltaY,
        clientX: 120,
        clientY: 25,
        bubbles: true,
        cancelable: true,
      }),
    )
  assert.equal(wheel(-95), false)
  await sleep(175)
  assert(one('.coverage').textContent.includes('12 / 12'))
  assert.equal(wheel(95), false)
  await sleep(40)
  assert(one('.coverage').textContent.includes('24 / 24'))
  assert.equal(wheel(95), true)
  assert.equal(one('.clock').textContent, clock)
  await key('.overview', '-')
  await waitFor('[data-lookback="10080"][aria-pressed=true]')
  await click('[data-lookback="259200"]')
  await waitFor('.fitData')
  assert.equal(one('.navigator [aria-label="הקטנה"]').disabled, true)
  await click('.fitData')
  assert(one('.coverage').textContent.includes('24 / 24'))
  await click('.resetView')
  assert(one('.fitData'))
  await click('[data-lookback="180"]')
  assert.equal(one('.clock').textContent, before)
  assert.equal(state.calls.length, 1)
})

test('analysis table distinguishes zero and gaps. Download covers all visible hours, all pages and categories', async (t) => {
  let csv
  const { state, click, waitFor, all, one } = mount(t, false, (w) => {
    w.Blob = Blob
    w.URL.createObjectURL = (b) => {
      csv = b
      return 'blob:review'
    }
    w.URL.revokeObjectURL = () => {}
    w.HTMLAnchorElement.prototype.click = function () {
      assert.match(this.download, /\.csv$/)
    }
  })
  state.snapshot.rows = [
    row(end, 0),
    row(end - 2 * HOUR, 431),
    { ...row(end - 2 * HOUR, 40), category: catalog[1].id },
  ]
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await click('.studyTable')
  await waitFor('.readingSheet')
  assert.equal(all('tbody tr').length, 3)
  assert.equal(all('tbody tr[data-gap]').length, 1)
  assert.equal(one('tbody td:nth-child(2)').textContent, '0.00')
  await click('.sheetTools button')
  const csvRows = async () =>
    (await csv.text())
      .replaceAll('"', '')
      .split('\r\n')
      .map((r) => r.split(','))
  let result = await csvRows()
  assert.equal(result.length, 4)
  assert.equal(result[1][3], '0')
  assert.equal(result[2][3], '')
  assert.equal(result[2][2], def.id)
  assert.deepEqual(
    result.slice(1).map((r) => r.at(-1)),
    ['ok', 'missing', 'alert'],
  )
  await click('dialog header button')
  const select = one('.plotTitle select')
  select.value = ''
  select.dispatchEvent(new select.ownerDocument.defaultView.Event('change', { bubbles: true }))
  await waitFor('.plotTitle strong', (e) => e.textContent === 'כל הקטגוריות')
  await click('[data-lookback="10080"]')
  await click('.studyTable')
  assert.equal(all('tbody tr').length, 48)
  await click('.sheetPaging button:last-child')
  assert.equal(one('.sheetPaging bdi').textContent, '2 / 4')
  await click('.sheetTools button')
  result = await csvRows()
  assert.equal(result.length, 1 + 168 + 1)
  assert.deepEqual(
    result
      .slice(3, 5)
      .map((a) => a[2])
      .sort(),
    [catalog[1].id, def.id].sort(),
  )
  await click('.sheetPaging button:first-child')
  await click('tbody tr:first-child button')
  await waitFor('dialog .hourInspector')
  assert.equal(all('dialog').length, 1)
})

test('compressed chart preserves a six-month outlier, isolates the peak day and shows local context', async (t) => {
  const { state, click, waitFor, one, key } = mount(t)
  const n = Math.round((hour(end) - monthEdge(end, 6)) / HOUR) + 1
  state.snapshot.rows = Array.from({ length: n }, (_, i) =>
    row(end - i * HOUR, i === 1151 ? 2207 : 10 + (i % 36)),
  )
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await click('[data-lookback="259200"]')
  await waitFor('[data-stride]')
  assert(+one('[data-stride]').dataset.stride > 1)
  assert(one('.coverage').textContent.includes(n + ' / ' + n))
  const peak = hour(end) - 1151 * HOUR
  await key('.plotSVG', 'Home')
  assert(+one('.sightline rect[data-block-size]').dataset.blockSize > 1)
  assert(one('[data-hour="' + peak + '"]'))
  await click('.jumpPeak')
  assert(one('.coverage').textContent.includes('24 / 24'))
  assert(one('.traceTip').textContent.includes('2207'))
  assert(one('[data-layer="reference"]'))
  await click('.referenceKey')
  assert(!one('[data-layer="reference"]'))
  assert.equal(one('.plotGrid').dataset.axis, 'linear')
  await click('.yScale')
  assert.equal(one('.plotGrid').dataset.axis, 'sqrt')
  await click('.switch button:nth-child(2)')
  assert.equal(one('.plotGrid').dataset.axis, 'linear')
  await click('.switch button:first-child')
  assert.equal(one('.plotGrid').dataset.axis, 'sqrt')
  await key('.plotSVG', '0')
  assert(one('.coverage').textContent.includes(n + ' / ' + n))
  await click('.yScale')
  assert.equal(one('.plotGrid').dataset.axis, 'linear')
})

test('vertical focus follows a peak, preserves all hours and keeps a custom band across refresh and distribution', async (t) => {
  const { state, click, one, all, waitFor, key, tick } = mount(t)
  state.snapshot.rows = Array.from({ length: 24 }, (_, i) =>
    row(end - i * HOUR, i === 0 ? 905 : 50 + i * 3),
  )
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await click('[data-lookback="1440"]')
  const clock = one('.clock').textContent,
    stats = one('.statistics').textContent
  assert(!one('.valueOverview'))
  await click('.verticalToggle')
  const axis = () => one('.plotGrid').dataset
  assert(+axis().axisHigh < 400)
  assert(one('[data-edge-hour="' + hour(end) + '"]'))
  assert.equal(one('[data-context-mode="peak"]').dataset.contextHour, String(hour(end)))
  assert.equal(one('.statistics').textContent, stats)
  assert.equal(one('.coverage bdi').textContent, '24 / 24')
  await key('.plotSVG', 'Home')
  assert.equal(
    one('[data-context-mode="point"]').dataset.contextHour,
    String(hour(end - 23 * HOUR)),
  )
  await key('.plotSVG', 'End')
  assert(one('.traceTip').textContent.includes('905'))
  await click('.verticalModes button:last-child')
  assert.equal(+axis().axisLow, 187.5)
  assert.equal(+axis().axisHigh, 312.5)
  await key('[data-handle="high"]', 'ArrowUp')
  assert(+axis().axisHigh > 312.5)
  const range = one('.focusValues').textContent
  await click('.switch button:nth-child(2)')
  assert(!one('.valueOverview'))
  assert.equal(all('[data-bin]').length, 10)
  assert.equal(+axis().axisLow, 0)
  await click('.switch button:first-child')
  assert.equal(one('.focusValues').textContent, range)
  state.snapshot = {
    ...initial(),
    asOf: end + MINUTE,
    rows: [...state.snapshot.rows.slice(1), row(end, 2590)],
  }
  await tick()
  await waitFor('.statistics', (e) => e.textContent.includes('2590'))
  assert.equal(one('.focusValues').textContent, range)
  assert.equal(one('.clock').textContent, clock)
  await click('.studyTable')
  assert.equal(all('tbody tr').length, 24)
  assert(one('tbody tr').textContent.includes('2590'))
  await click('dialog header button')
  await click('.exitVertical')
  assert(!one('.valueOverview'))
  assert(+axis().axisHigh >= 2590)
})
test('vertical handles, brush and keyboard reset are independent from time zoom and preserve the selected root scale', async (t) => {
  const { state, click, one, waitFor, key } = mount(t)
  state.snapshot.rows = Array.from({ length: 24 }, (_, i) => row(end - i * HOUR, 10 + i * 4))
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await click('[data-lookback="1440"]')
  await key('.plotSVG', '+')
  await click('.yScale')
  const axis = () => one('.plotGrid').dataset
  const top = Number(axis().axisHigh)
  assert.equal(axis().axis, 'sqrt')
  const w = one('html').ownerDocument.defaultView
  function fire(el, type, x, y) {
    const e = new w.MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y })
    Object.defineProperty(e, 'pointerId', { value: 3 })
    el.dispatchEvent(e)
  }
  const y = one('.valueAxis')
  y.getBoundingClientRect = () => ({ top: 0, height: 200, width: 30, left: 0 })
  fire(y, 'pointerdown', 10, 150)
  fire(y, 'pointermove', 10, 50)
  await waitFor('.valuePreview')
  fire(y, 'pointerup', 10, 50)
  const overview = await waitFor('.valueOverview')
  assert.equal(axis().axis, 'linear')
  assert.equal(+axis().axisLow, top * 0.25 ** 2)
  assert.equal(+axis().axisHigh, top * 0.75 ** 2)
  assert.equal(one('.coverage bdi').textContent, '12 / 12')
  overview.getBoundingClientRect = () => ({ width: 225, height: 114, top: 0, left: 0 })
  const handle = one('[data-handle="high"]')
  const old = +axis().axisHigh
  fire(handle, 'pointerdown', 165, 54)
  fire(overview, 'pointermove', 165, 39)
  fire(overview, 'pointerup', 165, 36)
  await sleep(50)
  assert(+axis().axisHigh > old)
  const high = +axis().axisHigh
  await key('[data-handle="pan"]', 'ArrowDown')
  assert(+axis().axisHigh < high)
  assert.equal(one('.coverage bdi').textContent, '12 / 12')
  await key('[data-handle="pan"]', 'Escape')
  assert(!one('.valueOverview'))
  assert.equal(axis().axis, 'sqrt')
  assert.equal(one('.coverage bdi').textContent, '12 / 12')
  await key('.plotSVG', 'v')
  assert(one('.valueOverview'))
  await key('.plotSVG', '0')
  assert(!one('.valueOverview'))
  assert.equal(one('.coverage bdi').textContent, '24 / 24')
})
test('vertical comparison keeps normalized data, shares a cursor and restores access to a folded feed', async (t) => {
  const { state, click, waitFor, one, all, key } = mount(t)
  state.snapshot.rows = Array.from({ length: 3 }, (_, i) =>
    catalog.map((c, j) => ({
      ...row(end - i * HOUR, j ? 0.7 * c.limits[0] : 430 + i),
      category: c.id,
    })),
  ).flat()
  await waitFor('.network.connected')
  await click('.actions .bell')
  await click('.compareToggle')
  await click('.verticalToggle')
  await click('.verticalModes button:last-child')
  await waitFor('.valueOverview')
  assert.equal(one('.plotGrid').dataset.axisLow, '75')
  assert.equal(one('.plotGrid').dataset.axisHigh, '125')
  assert.equal(all('[data-track]').length, catalog.length)
  await key('.plotSVG', 'Home')
  assert.equal(
    one('[data-inspect-hour]').dataset.inspectHour,
    one('[data-context-hour]').dataset.contextHour,
  )
  assert.equal(one('.fold').getAttribute('aria-expanded'), 'false')
  await click('.fold')
  assert.equal(one('.fold').getAttribute('aria-expanded'), 'true')
  assert(one('.valueOverview'))
  await click('.exitVertical')
  assert.equal(one('.fold').getAttribute('aria-expanded'), 'true')
  assert(!one('.valueOverview'))
  assert.equal(state.calls.length, 1)
})
test('closing a dialog returns focus to the control that opened it, also through a second dialog', async (t) => {
  const { state, waitFor, click, one } = mount(t)
  state.snapshot.rows = [row(end, def.limits[1])]
  await waitFor('.network.connected')
  const open = async (selector) => {
    one(selector).focus()
    await click(selector)
    await waitFor('dialog')
    assert(one('dialog').hasAttribute('open'))
  }
  await open('.actions .info')
  one('dialog .square').focus()
  await click('dialog .square')
  assert(!one('dialog'))
  assert(one('.actions .info:focus'))
  // The information dialog hands over to the procedure. Its button is gone by then.
  await open('.actions .info')
  one('.procedureAccess').focus()
  await click('.procedureAccess')
  await waitFor('.procedureText:focus')
  one('.procedure .square').focus()
  await click('.procedure .square')
  await waitFor('.desk:not(.withProcedure)')
  await waitFor('.actions .info:focus')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await open('.studyTable')
  one('dialog .square').focus()
  await click('dialog .square')
  assert(one('.studyTable:focus'))
})

test('an alert leads to its procedure beside the chart, and closing returns to the same alert', async (t) => {
  const { state, waitFor, click, key, one } = mount(t)
  state.procedure = text('כללי', { [def.id]: 'לפני הכול:\n1. צעד ראשון\n2. צעד שני\n- נקודה' })
  state.snapshot.rows = [row(end - HOUR, def.limits[1]), row(end, def.limits[2])]
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await click('.eventLine')
  // The button is the first thing under the alert, before any other link.
  assert(one('.picked .inlineDetail').firstElementChild.matches('.procedureCall'))
  assert.equal(one('.procedureCall').textContent.trim(), 'תו״ל פריקה')
  one('.procedureCall').focus()
  await click('.procedureCall')
  const panel = await waitFor('.procedure[role=dialog]')
  await waitFor('.procedureLines')
  assert(!one('dialog'))
  assert(one('.plotSVG'))
  assert(one('.feed[inert]'))
  assert(one('.procedureText:focus'))
  assert(!one('.desk > .fold'))
  assert.equal(one('.procedure header small').textContent, def.name)
  const facts = one('.procedureFacts').textContent
  for (const part of [reading(def.limits[2], def.limits[0]), exact(def.limits[0]), levelText[3]])
    assert(facts.includes(part), facts)
  assert.deepEqual(
    [...panel.querySelectorAll('.procedureLines p')].map((p) => [p.dataset.kind, p.textContent]),
    [
      ['head', 'לפני הכול:'],
      ['step', '1צעד ראשון'],
      ['step', '2צעד שני'],
      ['point', 'נקודה'],
    ],
  )
  await key('.procedure', 'Escape')
  await waitFor('.desk:not(.withProcedure)')
  await waitFor('.picked .procedureCall:focus')
  assert(!one('.feed[inert]'))
  // The details window offers the same button.
  await click('.detailsLink')
  await click('dialog .procedureCall')
  await waitFor('.procedureLines')
  assert(!one('dialog'))
  assert.equal(one('.procedure header small').textContent, def.name)
  // Leaving the page takes the panel along.
  await click('.tabs button:nth-of-type(1)')
  await waitFor('.desk.civil')
  assert(!one('.procedure'))
})

test('with the procedure open, another alert switches its text, and a folded list makes room', async (t) => {
  const { state, waitFor, click, key, one } = mount(t)
  const other = catalog[1]
  state.procedure = text('כללי', { [def.id]: 'טקסט ראשון' })
  state.snapshot.rows = [
    row(end - HOUR, def.limits[2]),
    { ...row(end, other.limits[0]), category: other.id },
  ]
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton.merged')
  await waitFor('.plotSVG')
  await click('.desk > .fold')
  await waitFor('.desk.folded')
  await click('.actions .info')
  await click('.procedureAccess')
  await waitFor('.procedureLines', (el) => el.textContent === 'כללי')
  assert(!one('.desk.folded'))
  assert(!one('.procedure header small'))
  await click('.procedure .square')
  await waitFor('.desk.folded')
  await click('.desk > .fold')
  // This category has no text of its own, so it gets the general one.
  await click('.eventLine')
  await click('.procedureCall')
  await waitFor('.procedure header small', (el) => el.textContent === other.name)
  assert.equal(one('.procedureLines').textContent, 'כללי')
  // Another alert chosen on the chart changes the text and opens no window.
  await key('.plotSVG', 'Home')
  await key('.plotSVG', 'Enter')
  const hours = await waitFor('dialog .hourInspector')
  ;[...hours.querySelectorAll('section')]
    .find((el) => el.textContent.includes(def.name))
    .querySelector('button')
    .click()
  await waitFor('.procedureLines', (el) => el.textContent === 'טקסט ראשון')
  assert(!one('dialog'))
  assert.equal(one('.procedure').dataset.level, '3')
  assert.equal(one('.procedure header small').textContent, def.name)
})

test('the open procedure keeps reading: changes stand out, outages keep the last text', async (t) => {
  const { state, waitFor, click, one, all, reread, reading } = mount(t)
  state.procedure = text('1. ראשון\n2. שני\n3. שלישי')
  const moment = Date.parse('2026-01-05T06:07:00Z')
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  assert(!reading())
  await click('.procedureLink')
  await waitFor('.procedure .torch[data-flame=kindling]')
  await waitFor('.procedureLines')
  await waitFor('.procedure .torch[data-flame=lit]')
  const calls = () => state.calls.filter((c) => c === '/api/v1/procedure').length
  const before = calls()
  const body = one('.procedureText'),
    first = one('.procedureLines p')
  body.scrollTop = 42
  assert.equal(all('[data-fresh=true]').length, 0)
  state.procedure = text('1. ראשון\n2. שני שונה\n3. שלישי\nחדש')
  await reread()
  assert.equal(calls(), before + 1)
  await waitFor('.procedureLines [data-fresh=true]')
  assert.deepEqual(
    all('[data-fresh=true]').map((p) => p.lastElementChild.textContent),
    ['שני שונה', 'חדש'],
  )
  assert(one('.procedure > [role=status]').textContent.includes('הטקסט עודכן'))
  // Unchanged lines and the reader's place stay as they were.
  assert.equal(one('.procedureLines p'), first)
  assert.equal(body.scrollTop, 42)
  // The app's own server is away.
  state.sourceDown = true
  await reread()
  await waitFor('.procedure footer[data-away=true]')
  assert(one('.procedureLines').textContent.includes('שני שונה'))
  await waitFor('.procedure .torch[data-flame=ember]')
  // The server answers, but its source is away. The text keeps its own time.
  state.sourceDown = false
  state.procedure = { ...state.procedure, stale: true, readAt: moment }
  await click('.procedureRefresh')
  await waitFor('.procedure footer', (el) => el.textContent.includes('המקור לא זמין'))
  assert(one('.procedure footer').textContent.includes('08:07'))
  state.procedure = text('1. ראשון')
  await waitFor('.procedureRefresh[data-busy=false]')
  await click('.procedureRefresh')
  await waitFor('.procedure footer[data-away=false]')
  assert.equal(all('.procedureLines p').length, 1)
  await click('.procedure .square')
  await waitFor('.desk:not(.withProcedure)')
  assert(!reading())
})

test('with no text at all the panel says so, retries, and ignores a second press while reading', async (t) => {
  const { state, waitFor, click, one } = mount(t)
  let release
  state.holdText = new Promise((r) => (release = r))
  state.sourceDown = true
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await click('.procedureLink')
  await waitFor('.procedure .empty[role=status]')
  const calls = () => state.calls.filter((c) => c === '/api/v1/procedure').length
  await click('.procedureRefresh')
  await click('.procedureRefresh')
  assert.equal(calls(), 1)
  release()
  state.holdText = undefined
  await waitFor('.procedure .empty[role=alert]')
  assert(one('.procedure .empty').textContent.includes('הטקסט לא זמין כרגע'))
  state.sourceDown = false
  // An answer in the wrong shape is not shown as a procedure.
  state.procedure = { version: 1, general: 'חלקי' }
  await click('.procedureRefresh')
  await waitFor('.procedureRefresh[data-busy=false]')
  assert(one('.procedure .empty[role=alert]'))
  state.procedure = text('', { [catalog[1].id]: 'רק לקטגוריה אחרת' })
  await click('.procedureRefresh')
  await waitFor('.procedure .empty', (el) => el.textContent.includes('אין טקסט לקטגוריה הזאת'))
  state.procedure = text('הגיע')
  await waitFor('.procedureRefresh[data-busy=false]')
  await click('.procedureRefresh')
  await waitFor('.procedureLines', (el) => el.textContent === 'הגיע')
})

test('the torch kindles while waiting, follows the connection and leads back to the map', async (t) => {
  let release
  const { state, one, all, click, waitFor, tick } = mount(t, false, (w, state) => {
    state.hold = new Promise((resolve) => {
      release = resolve
    })
  })
  const flame = (where) => one(where + ' .torch')?.dataset.flame
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  assert.equal(flame('.plot'), 'kindling')
  assert.equal(flame('.home'), 'ember')
  // Nothing has arrived, so no hour may be reported as missing.
  assert.equal(one('.analysis').dataset.idle, 'true')
  assert(!one('.unmeasured,.coverage'))
  state.snapshot.rows = [row(end, 20)]
  release()
  await waitFor('.home .torch[data-flame="lit"]')
  assert(!one('.plot .torch') && !one('.torchSpark'))
  assert.equal(one('.analysis').dataset.idle, 'false')
  assert.equal(one('.unmeasured bdi').textContent, '2')
  // One reading cannot be magnified.
  assert(!one('.verticalToggle') && !one('.valueAxis'))
  // A quiet period is a steady flame.
  assert.equal(flame('.quiet'), 'lit')
  const ids = all('linearGradient').map((g) => g.id)
  assert.equal(new Set(ids).size, ids.length)
  state.failed = true
  await tick()
  await waitFor('.home .torch[data-flame="ember"]')
  assert(one('.plotSVG'))
  state.failed = false
  await click('.offline button')
  await waitFor('.home .torch[data-flame="lit"]')
  await click('.home')
  assert.equal(one('main').dataset.page, 'map')
  assert.equal(state.errors.length, 0)
})

test('one flame on the first load: the header lights when it lands, and leaving midway lands it', async (t) => {
  const box = (w) => {
    w.Element.prototype.getBoundingClientRect = () => ({
      ...{ left: 20, top: 30, x: 20, y: 30, width: 44, height: 58, right: 64, bottom: 88 },
    })
  }
  for (const leave of [false, true]) {
    let release
    const { state, waitFor, click, one, all } = mount(t, true, (w, state) => {
      box(w)
      state.hold = new Promise((r) => (release = r))
    })
    const flame = () => one('.home .torch').dataset.flame
    await click('.tabs button:nth-of-type(2)')
    await click('.appButton')
    await waitFor('.plot .torch[data-waiting][data-flame=kindling]')
    await waitFor('html:not([data-motion])', () => true)
    await sleep(1400)
    assert.equal(flame(), 'ember')
    state.hold = undefined
    release()
    await waitFor('.torchSpark')
    // The content is there before the flame has left, and the header still waits.
    assert(one('.plotSVG'))
    assert(one('.network.connected'))
    assert.equal(flame(), 'ember')
    if (leave) {
      await click('.home')
      assert.equal(all('.torchAir').length, 0)
      assert.equal(flame(), 'lit')
    } else {
      await waitFor('.home .torch[data-flame=lit]')
      assert(!one('.torchSpark'))
      await waitFor('body:not(:has(.torchAir))')
    }
    // From here on the header burns, whatever is loading elsewhere.
    await click('.tabs button:nth-of-type(1)')
    assert.equal(flame(), 'lit')
  }
})

test('the flame passes from the button to the procedure and never holds back the text', async (t) => {
  const { state, waitFor, click, one } = mount(t, true, (w) => {
    w.Element.prototype.getBoundingClientRect = () => ({ left: 20, top: 30, width: 30, height: 40 })
  })
  state.snapshot.rows = [row(end, def.limits[1])]
  await waitFor('.network.connected')
  await click('.tabs button:nth-of-type(2)')
  await click('.appButton')
  await sleep(1400)
  await click('.eventLine')
  await click('.procedureCall')
  await waitFor('.procedure header .torch[data-await]')
  assert(one('.torchSpark'))
  await waitFor('.procedureLines')
  await waitFor('.procedure header .torch:not([data-await])')
  assert(!one('.torchSpark'))
  // Closing at once takes a flame that is still on its way along.
  await click('.procedure .square')
  await waitFor('.desk:not(.withProcedure)')
  await click('.procedureCall')
  await waitFor('.torchSpark')
  await click('.tabs button:nth-of-type(1)')
  await waitFor('.desk.civil')
  assert(!one('.torchAir'))
})
