// Check the exact embedded React application and manual controls.
// jsdom checks state and events only. Use a browser to judge motion and paint.
import { catalog } from '../src/config/catalog.ts'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { readFileSync } from 'node:fs'
import { runInContext } from 'node:vm'
import { setTimeout as sleep } from 'node:timers/promises'
const html = readFileSync('artifacts/Graph-Review.html', 'utf8')
const dom = new JSDOM(html, {
  url: 'file:///Graph-Review.html',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
})
const w = dom.window,
  d = w.document
let errors = []
w.addEventListener('error', (e) => errors.push(e.message))
w.console.error = (...args) => errors.push(String(args[0]).slice(-250))
Object.assign(w, {
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
  matchMedia: () => ({ matches: false }),
  Response,
  structuredClone,
})
w.HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
w.HTMLDialogElement.prototype.close = function () {
  this.open = false
}
w.HTMLElement.prototype.scrollIntoView = () => {}
const q = (s) => d.querySelector(s),
  click = async (s) => {
    assert(q(s), s)
    q(s).click()
    await sleep(65)
  }
Object.defineProperties(w.HTMLElement.prototype, {
  clientWidth: {
    get() {
      return 861
    },
  },
  clientHeight: {
    get() {
      return 375
    },
  },
})
try {
  assert.equal(d.scripts.length, 1)
  runInContext(d.scripts[0].textContent, dom.getInternalVMContext(), { filename: 'fixture.js' })
  for (let i = 0; i < 100 && !q('.plotSVG'); i++) await sleep(30)
  assert.deepEqual(errors, [])
  assert(q('.plotSVG'))
  assert(q('.reviewFlag').textContent.includes('להמחשה'))
  assert(q('.plotSVG [data-layer=excess]'))
  assert.equal(d.querySelectorAll('[data-hour]').length, 24)
  assert(q('.eventLine'))
  assert(q('.overview'))
  assert(q('.plotIcon'))
  assert(q('.valueOverview'))
  assert(q('[data-context-mode="peak"]'))
  assert(q('.edgeMarks [data-edge-hour]'))
  assert.equal(q('.plotGrid').dataset.axisHigh, '400')
  await click('.verticalModes button:last-child')
  assert.equal(q('.plotGrid').dataset.axisLow, '187.5')
  await click('.exitVertical')
  assert.equal(q('.plotGrid').dataset.axisHigh, '1000')
  assert.equal(d.querySelectorAll('link[rel=stylesheet], script[src]').length, 0)
  assert.equal(q('.home .torch').dataset.flame, 'lit')
  assert.equal(d.querySelectorAll('img').length, 0)
  assert.equal(q('.plotTitle strong').textContent, catalog[0].name)
  await click('.eventLine')
  await click('.inlineDetail .procedureCall')
  for (let i = 0; i < 50 && !q('.procedureLines'); i++) await sleep(20)
  assert(q('.procedureLines').textContent.includes('נוסח לדוגמה עבור ' + catalog[0].name))
  await click('.procedure .square')
  for (let i = 0; i < 50 && q('.procedure'); i++) await sleep(20)
  assert(!q('.procedure'))
  await click('.switch button:nth-child(2)')
  assert.equal(d.querySelectorAll('[data-bin]').length, 10)
  await click('.plotHome')
  await click('.merged')
  q('.plotSVG').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  await sleep(100)
  assert.equal(d.querySelectorAll('.hourInspector section').length, catalog.length)
  assert.deepEqual(errors, [])
  await click('dialog .square')
  await click('#replay')
  assert.equal(q('#replay').getAttribute('aria-pressed'), 'true')
  for (let i = 0; i < 80 && !q('.appMatrix'); i++) await sleep(40)
  assert(q('.appMatrix'))
  await click('#replay')
  assert.equal(q('#replay').getAttribute('aria-pressed'), 'false')
  await click('#replay')
  const views = [
    '.launcher',
    '.plotSVG',
    '.overview[aria-valuemax="12"]',
    '.overview[aria-valuemax="0"]',
    '[data-bin]',
    '[data-layer="trend"]',
    '.launcher',
    '.plotTitle strong',
    '[data-layer="comparison"]',
  ]
  if (catalog.length === 1) views.pop()
  for (const [index, sel] of views.entries()) {
    for (let i = 0; i < 70 && !q(sel); i++) await sleep(40)
    assert(q(sel), sel)
    assert.equal(
      q('#stageIndex').textContent,
      String(index + 1).padStart(2, '0') + ' / ' + String(views.length).padStart(2, '0'),
    )
    console.log(sel, q('#scene').textContent)
  }
  assert.equal(q('.plotTitle strong').textContent, 'כל הקטגוריות')
  for (let i = 0; i < 80 && q('#replay').getAttribute('aria-pressed') === 'true'; i++)
    await sleep(40)
  assert.equal(q('#replay').getAttribute('aria-pressed'), 'false')
  assert.equal(q('#stageIndex').textContent, '')
  if (catalog.length > 1) {
    assert.equal(d.querySelectorAll('[data-track]').length, catalog.length)
    q('.plotSVG').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    await sleep(80)
    assert.equal(d.querySelectorAll('[data-reading]').length, catalog.length)
    assert(q('[data-reading-tag]'))
  }
  await click('#replay')
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  assert.equal(q('#replay').getAttribute('aria-pressed'), 'false')
  assert.deepEqual(errors, [])
  console.log('Replay: stop, restart, all steps, auto-stop passed.')
  console.log(
    'Local file fixture: SVG, 24 points, metadata, procedure, alerts, histogram, category comparison and local assets passed.',
  )
} finally {
  w.close()
}
