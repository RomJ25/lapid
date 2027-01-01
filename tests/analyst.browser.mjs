// Interactive checks on the deterministic review file, isolated from the live site.
// Run after npm run review. Playwright is optional and is never shipped to clients.
import { strict as assert } from 'node:assert'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { reading } from '../src/config/catalog.ts'
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_PATH || undefined,
})
const errors = []
const viewports = [
  [1366, 768],
  [1280, 640],
  [1440, 900],
  [390, 844],
  [360, 690],
]
const url = new URL('../artifacts/Graph-Review.html', import.meta.url).href
// The screen rounds for a glance. The table keeps two decimals, the CSV everything.
const glance = (x, limit = 250) => reading(Number(x), limit)
const cell = (x) => Number(x).toFixed(2)
const sizes = []
const results = []
function pass(label) {
  results.push(label)
  console.log('PASS', label)
}
try {
  console.log('Chromium', browser.version())
  const page = await browser.newPage({
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    offline: true,
    reducedMotion: 'no-preference',
    acceptDownloads: true,
  })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  const el = (s) => page.locator(s)
  const contents = async (s) => (await el(s).innerText()).trim()
  const value = async (s, k) => Number(await el(s).getAttribute(k))
  const click = async (s) => el(s).click()
  const plot = el('.plotSVG')
  const coverage = () => contents('.coverage bdi')
  const axis = async () => [
    await value('.plotGrid', 'data-axis-low'),
    await value('.plotGrid', 'data-axis-high'),
  ]
  const settle = async () => {
    await page.waitForFunction(() => !document.documentElement.dataset.motion)
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
    )
  }
  const escape = async () => {
    await page.keyboard.press('Escape')
    await el('dialog[open]').waitFor({ state: 'detached' })
    await settle()
  }
  const pos = async (s, fx = 0.5, fy = 0.5) => {
    const b = await el(s).boundingBox()
    assert(b, s)
    return [b.x + b.width * fx, b.y + b.height * fy]
  }
  const drag = async (s, dx, dy, fx = 0.5, fy = 0.5) => {
    const [x, y] = await pos(s, fx, fy)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 9 })
    await page.mouse.up()
    await settle()
  }
  const csv = async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), click('.sheetTools button')])
    const body = await readFile(await d.path(), 'utf8')
    const split = (line) =>
      line
        .slice(1, -1)
        .split('","')
        .map((v) => v.replaceAll('""', '"'))
    const [keys, ...data] = body.trim().split(/\r?\n/).map(split)
    return data.map((row) => {
      assert.equal(row.length, keys.length)
      return Object.fromEntries(keys.map((k, i) => [k, row[i]]))
    })
  }
  const goto = async () => {
    await page.goto(url)
    await plot.waitFor()
    await page.evaluate(() => document.fonts.ready)
    await settle()
  }
  await goto()
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height })
    await settle()
    await page.waitForFunction(() => {
      const a = document.querySelector('.analysis'),
        p = document.querySelector('.plot'),
        svg = document.querySelector('.plotSVG')
      return (
        Math.abs(p.clientWidth - Number(svg.getAttribute('width'))) < 2 &&
        a.scrollHeight <= a.clientHeight + 1
      )
    })
    const layout = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect()
      const p = box('.plot'),
        o = box('.valueOverview'),
        n = box('.navigator'),
        a = box('.analysis')
      return [
        o.bottom - p.top,
        p.bottom - n.top,
        n.bottom - a.bottom,
        a.bottom - innerHeight,
        document.documentElement.scrollWidth - innerWidth,
      ]
    })
    assert(
      layout.every((n) => n <= 1),
      [width, height, layout].join(','),
    )
    sizes.push(width + '×' + height)
  }
  pass('Visible axes, overview, navigator and reset at ' + sizes.join(', '))
  await page.setViewportSize({ width: 1366, height: 768 })
  await settle()
  assert.deepEqual(await axis(), [0, 400])
  assert.equal(await coverage(), '24 / 24')
  await click('.studyTable')
  const rows = await csv()
  const table = await el('tbody tr').evaluateAll((trs) =>
    trs.map((r) => Array.from(r.cells, (c) => c.innerText.trim())),
  )
  assert.equal(rows.length, 24)
  assert.equal(table.length, 24)
  const alerts = rows.filter((r) => r.status === 'alert')
  assert.equal(alerts.length, 3)
  assert.deepEqual(
    alerts.map((r) => r.local_hour.slice(-5)),
    ['18:00', '13:00', '00:00'],
  )
  const byTime = [...rows].reverse()
  for (const [i, r] of rows.entries()) {
    assert.equal(r.category, 'database')
    assert.equal(r.threshold, '250')
    assert.equal(+r.checks, i ? 60 : 39)
    assert.equal(r.status, +r.peak >= 250 ? 'alert' : 'ok')
    assert(Math.abs(+r.peak_percent_of_limit - (100 * r.peak) / 250) < 1e-8)
    assert.deepEqual(table[i].slice(0, 5), [
      r.local_hour,
      cell(r.peak),
      cell(r.mean),
      r.checks,
      glance(r.peak_percent_of_limit, 100),
    ])
    assert(table[i][5].includes(cell(r.typical_low)) && table[i][5].includes(cell(r.typical_high)))
  }
  const ordered = rows.map((r) => Number(r.peak)).sort((a, b) => a - b)
  const summary = await el('.statistics').textContent()
  for (const n of [(ordered[11] + ordered[12]) / 2, ordered[22], ordered[23]])
    assert(summary.includes(': ' + glance(n)), summary)
  assert.equal(await contents('.aboveLimit bdi'), '3')
  pass('All 24 rows, 3 alerts, partial hour, median, P95 and peak agree with CSV')
  await escape()
  await page.mouse.move(0, 0)
  await plot.focus()
  for (const [i, r] of byTime.entries()) {
    await plot.press(i ? 'ArrowRight' : 'Home')
    const tip = await contents('.traceTip')
    assert(
      tip.includes(r.local_hour) &&
        (await contents('.traceTip strong')).replace(/^[↑↓] /, '') === glance(r.peak) &&
        tip.includes('ממוצע ' + reading(+r.mean)),
      [r.local_hour, tip].join(' '),
    )
    assert(!/ms|%/.test(tip), tip)
    if (i)
      assert(
        tip.includes(
          'הקודמת ' +
            (r.peak > +byTime[i - 1].peak ? '+' : '') +
            reading(r.peak - byTime[i - 1].peak),
        ),
        tip,
      )
    else assert(!tip.includes('הקודמת'))
    const popup = await el('.traceTip').boundingBox(),
      b = await plot.boundingBox()
    assert(popup.y >= b.y - 1 && popup.y + popup.height <= b.y + b.height + 1, tip)
    if (r.local_hour.endsWith('06:00')) {
      assert(+r.peak > +r.typical_high && +r.peak < 250)
      assert(tip.includes('תקין') && tip.includes('מעל הטווח'), tip)
    }
  }
  pass(
    'Keyboard inspection of 24 peaks and 23 consecutive changes, including a high but non-alerting hour',
  )
  const marker = await pos('.edgeMarks path')
  await page.mouse.move(...marker)
  const peak = await contents('.traceTip')
  assert(
    peak.includes('909') &&
      peak.includes('13:00') &&
      peak.includes('ממוצע 209') &&
      peak.includes('סף התרעה 250'),
    peak,
  )
  await page.mouse.click(...marker)
  await el('dialog .exception').waitFor()
  const detail = await contents('.exception')
  for (const v of ['908.87', '250', '209.19', '60', 'הערכים במילישניות'])
    assert(detail.includes(v), detail)
  await escape()
  await click('.verticalModes button:nth-child(2)')
  assert.deepEqual(await axis(), [187.5, 312.5])
  assert.equal(await el('.traceTip').getAttribute('data-pinned'), 'true')
  assert((await el('.traceTip').boundingBox()).height <= 65)
  assert.match(await contents('.event.picked'), /909[\s\S]*סף ההתרעה הוא 250\./)
  pass('Off-scale click, sidebar, alert threshold, clean values and compact selected reading')
  const low = '[data-handle="low"]',
    high = '[data-handle="high"]'
  await drag(high + ' .valueGrip', 0, -24)
  const [, h] = await axis()
  assert(h > 312.5)
  await drag(low + ' .valueGrip', 0, 8)
  const [l] = await axis()
  assert(l < 187.5)
  await drag('.bandSurface', 0, -9)
  const [a, b] = await axis()
  assert(a > l && Math.abs(b - a - (h - l)) < 0.00001)
  await drag('.valueAxis', 0, -48, 0.55, 0.75)
  const [aa, bb] = await axis()
  assert(aa > a && bb < b)
  assert.equal(await coverage(), '24 / 24')
  await el(high).press('ArrowUp')
  assert((await axis())[1] > bb)
  await el(high).press('Escape')
  assert((await axis())[1] >= 908.87)
  assert.equal(await el('.valueOverview').count(), 0)
  pass('Both Y handles, band panning, drag on Y axis, keyboard adjustment and reset preserve time')
  await plot.press('v')
  await drag('.plotSVG', (await plot.boundingBox()).width * 0.38, 0, 0.2, 0.48)
  assert.notEqual(await coverage(), '24 / 24')
  assert.equal(await contents('.feedToggle button:first-child bdi'), '3')
  const crop = await coverage()
  await click('.exitVertical')
  assert.equal(await coverage(), crop)
  await click('.resetView')
  assert.equal(await coverage(), '24 / 24')
  await click('.navigator [aria-label="הגדלה"]')
  assert.equal(await coverage(), '12 / 12')
  assert.equal(await el('.plotData').evaluate((n) => getComputedStyle(n).transform), 'none')
  await click('.navigator [aria-label="הקטנה"]')
  assert.equal(await coverage(), '24 / 24')
  pass('Time selection, independent vertical reset, anchored marks and full time reset')
  await click('.switch button:last-child')
  await el('[data-bin="9"]').waitFor({ state: 'attached' })
  await settle()
  const bins = await el('[data-bin]').evaluateAll((ns) =>
    ns.map((n) => [Number(n.dataset.share), Number(n.dataset.alertHours)]),
  )
  assert.equal(bins.length, 10)
  assert(Math.abs(bins.reduce((s, [v]) => s + v, 0) - 1) < 1e-9)
  assert.equal(
    bins.reduce((s, [, v]) => s + v, 0),
    3,
  )
  await page.mouse.click(...(await pos('[data-bin="3"] .barLift rect')))
  await el('.binHours').waitFor()
  assert.equal(await el('.binHours button').count(), 2)
  await click('.binHours button:first-child')
  await el('.exception').waitFor()
  assert((await contents('.exception')).includes('335'))
  await escape()
  pass('Histogram shares add to 100%, alert totals and drill-down hours match the trend')
  await click('[data-lookback="259200"]')
  await el('.unmeasured').waitFor()
  assert.equal(await coverage(), '4240 / 4394')
  assert.deepEqual(
    await el('[data-missing-hours]').evaluateAll((ns) =>
      ns.map((n) => +n.dataset.missingHours).sort((a, b) => a - b),
    ),
    [2, 44, 108],
  )
  await click('.studyTable')
  const all = await csv()
  assert.equal(all.length, 4394)
  const missing = all.filter((r) => r.status === 'missing')
  assert.equal(missing.length, 154)
  assert(missing.every((r) => r.mean === '' && r.peak === '' && r.checks === ''))
  assert.equal(all[154].peak, '0')
  assert.equal(all[154].status, 'ok')
  assert.equal(new Set(all.map((r) => r.hour_utc)).size, all.length)
  assert.equal(new Set(all.map((r) => r.local_hour)).size, all.length)
  assert.equal(all.filter((r) => r.status === 'alert').length, 339)
  await escape()
  await click('.jumpPeak')
  assert.equal(await coverage(), '24 / 24')
  assert.match(await contents('.traceTip'), /909/)
  await plot.press('0')
  assert.equal(await coverage(), '4240 / 4394')
  pass(
    'Six calendar months, repeated clock hour, 154 gaps, measured zero, peak jump and keyboard reset',
  )
  // Match the normalized lines to the raw category export, including hours
  // when a different category takes the lead. One table row can represent four observations.
  await goto()
  await el('.plotTitle select').selectOption('')
  await el('.compareToggle').waitFor()
  await settle()
  await click('.studyTable')
  const combined = await csv()
  assert.equal(combined.length, 96)
  const lead = await el('tbody tr td:nth-child(2)').allInnerTexts()
  assert.equal(lead.length, 24)
  await escape()
  await click('.compareToggle')
  await el('.trackLegend').waitFor()
  await settle()
  const ids = await el('.plotTitle option').evaluateAll((ns) =>
    ns.slice(1).map((n) => [n.value, n.textContent]),
  )
  const labels = await el('.trackLegend button span').allTextContents()
  const idByName = new Map(ids.map(([id, name]) => [name, id]))
  assert.equal(labels.length, 4)
  await page.mouse.move(0, 0)
  for (const [i, r] of byTime.entries()) {
    await plot.press(i ? 'ArrowRight' : 'Home')
    const at = combined.filter((t) => t.hour_utc === r.hour_utc)
    assert.equal(at.length, 4)
    const peakRow = at.reduce((best, t) =>
      Number(t.peak_percent_of_limit) > Number(best.peak_percent_of_limit) ? t : best,
    )
    assert.equal(peakRow.category, idByName.get(lead[23 - i]))
    const ratios = await el('.trackLegend bdi').allTextContents()
    assert.deepEqual(
      ratios,
      labels.map((name) => {
        const row = at.find((t) => t.category === idByName.get(name))
        return glance((row.peak / row.threshold) * 100, 100)
      }),
    )
  }
  await plot.press('Enter')
  await el('.hourInspector').waitFor()
  assert.equal(await el('.hourInspector section').count(), 4)
  await escape()
  pass('All 96 category percentages and 24 hourly leaders agree with raw readings and thresholds')
  // Check both the browser's native transition and the local fallback with a slow CPU.
  // CPU throttling is a stress scenario, not a measurement of hardware performance.
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  try {
    await goto()
    await page.evaluate(() => {
      window.takes = []
      document.addEventListener('animationstart', (e) => window.takes.push(e.animationName), true)
    })
    await click('.switch button:last-child')
    await el('[data-bin="9"]').waitFor({ state: 'attached' })
    await settle()
    assert.equal(await coverage(), '24 / 24')
    await page.evaluate(() =>
      Object.defineProperty(document, 'startViewTransition', {
        value: undefined,
        configurable: true,
      }),
    )
    await click('.switch button:first-child')
    await el('[data-layer="trend"]').waitFor({ state: 'attached' })
    await settle()
    await page.waitForFunction(() => window.takes.includes('lapidEntrance'))
    await page.evaluate(() =>
      Object.defineProperty(SVGElement.prototype, 'animate', {
        value: undefined,
        configurable: true,
      }),
    )
    await click('.verticalModes button:nth-child(2)')
    await page.waitForFunction(() => window.takes.includes('lapidZoom'))
    assert.deepEqual(await axis(), [187.5, 312.5])
    await click('.navigator [aria-label="הגדלה"]')
    await plot.press('0')
    assert.equal(await coverage(), '24 / 24')
    await page.waitForFunction(
      () =>
        !document.querySelector('[data-lapid-reveal]') && !document.documentElement.dataset.motion,
    )
    const took = await page.evaluate(() => window.takes)
    assert(took.includes('binsIn') && took.includes('drawHours'))
    console.log(
      'Animation paths at 4x CPU slowdown:',
      [
        ...new Set(
          took.filter((s) =>
            ['plotIn', 'binsIn', 'lapidEntrance', 'lapidZoom', 'drawHours'].includes(s),
          ),
        ),
      ].join(', '),
    )
    pass('4x CPU slowdown, missing page transitions and missing SVG animation API')
  } finally {
    await session.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    await session.detach()
  }

  const phone = await browser.newContext({
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    offline: true,
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  try {
    const small = await phone.newPage()
    small.on('pageerror', (e) => errors.push(e.message))
    await small.goto(url)
    for (const [width, height] of [
      [390, 844],
      [360, 640],
      [320, 568],
      [844, 390],
    ]) {
      await small.setViewportSize({ width, height })
      await small.waitForFunction(
        () =>
          Math.abs(
            document.querySelector('.plot').clientWidth -
              Number(document.querySelector('.plotSVG').getAttribute('width')),
          ) < 2,
      )
      const cut = await small.evaluate(() => {
        const shown = (e) => e.checkVisibility() && e.getBoundingClientRect().width > 0
        const name = (e) => e.className + ' ' + e.textContent.trim().slice(0, 24)
        const frame = document.querySelector('.analysis').getBoundingClientRect()
        const sides = (list, left, right) =>
          [...document.querySelectorAll(list)].filter(shown).filter((e) => {
            const r = e.getBoundingClientRect()
            return r.left < left - 1 || r.right > right + 1
          })
        // A finger reaches the drawn button and the invisible edge around it.
        const thin = [...document.querySelectorAll('.topbar button, .desk button')]
          .filter((e) => shown(e) && !e.closest('.feedItems, .sheet'))
          .filter((e) => {
            const r = e.getBoundingClientRect(),
              edge = getComputedStyle(e, ':after')
            const more =
              edge.content !== 'none' && edge.position === 'absolute'
                ? Math.max(0, -parseFloat(edge.top) - parseFloat(edge.bottom)) || 0
                : 0
            return r.height + more < 36
          })
        return [
          ...sides('.topbar button', 0, innerWidth),
          ...sides('.statistics, .statistics > *, .plotLegend > *', frame.left, frame.right),
          ...thin,
        ].map(name)
      })
      assert.deepEqual(cut, [], width + '×' + height)
    }
    await small.setViewportSize({ width: 360, height: 640 })
    await small.locator('.studyTable').tap()
    await small.locator('.tableScroll[data-more-x]').waitFor()
    const pinned = () =>
      small.evaluate(() => {
        const box = document.querySelector('.tableScroll').getBoundingClientRect(),
          cell = document.querySelector('tbody td').getBoundingClientRect()
        return Math.abs(box.right - cell.right) < 3
      })
    assert(await pinned())
    await small.evaluate(() => (document.querySelector('.tableScroll').scrollLeft = -2000))
    await small.locator('.tableScroll:not([data-more-x])').waitFor()
    assert(await pinned())
    await small.locator('dialog .square').tap()
    await small.locator('dialog').waitFor({ state: 'detached' })
    assert(await small.evaluate(() => document.activeElement?.matches('.studyTable')))
    pass('Phones cut no figure or button, touch areas reach 36px, table hours stay pinned')
  } finally {
    await phone.close()
  }

  await page.setViewportSize({ width: 1366, height: 768 })
  await goto()
  await el('.analysis').evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)))
  const chartBefore = await el('.chart').boundingBox()
  await el('.eventLine').first().click()
  await click('.picked .procedureCall')
  await el('.procedureLines').waitFor()
  // The flame lands in the title and leaves nothing in the air.
  await el('.procedure header .torch:not([data-await])').waitFor()
  await el('.torchAir').waitFor({ state: 'detached' })
  await settle()
  const panelBox = await el('.procedure').boundingBox(),
    chartBox = await el('.chart').boundingBox()
  assert.deepEqual(chartBox, chartBefore)
  assert(chartBox.x + chartBox.width <= panelBox.x)
  const facts = () => contents('.procedureFacts')
  assert((await facts()).includes('335') && (await facts()).includes('18:00'))
  assert((await contents('.procedureLines')).includes('נוסח לדוגמה עבור זמן תגובה'))
  // The stand-in source changes its last line on every second reading.
  for (let i = 0; i < 2; i++) {
    await el('.procedureRefresh[data-busy=false]').waitFor()
    await click('.procedureRefresh')
  }
  await el('.procedureLines [data-fresh=true]').first().waitFor()
  assert.equal(await el('.procedureLines [data-fresh=true]').count(), 1)
  // An alert chosen on the chart changes the text, without a window on top of it.
  await page.mouse.click(...(await pos('.edgeMarks path')))
  await page.waitForFunction(() =>
    document.querySelector('.procedureFacts')?.textContent.includes('909'),
  )
  assert.equal(await el('dialog').count(), 0)
  await el('.procedureText').focus()
  await page.keyboard.press('Escape')
  await el('.procedure').waitFor({ state: 'detached' })
  await page.waitForFunction(() => document.activeElement?.matches('.picked .procedureCall'))
  assert((await contents('.event.picked')).includes('909'))
  pass('An alert opens its procedure beside an unchanged chart, and a changed line is marked')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await goto()
  await click('.switch button:last-child')
  await el('[data-bin="9"]').waitFor({ state: 'attached' })
  await click('.switch button:first-child')
  await click('.verticalModes button:nth-child(2)')
  assert.deepEqual(await axis(), [187.5, 312.5])
  await settle()
  assert.equal(
    await el('.plotData').evaluate(
      (n) =>
        n
          .getAnimations({ subtree: true })
          .filter((a) => a.playState === 'running' && a.effect.getComputedTiming().endTime > 50)
          .length,
    ),
    0,
  )
  pass('Reduced motion preserves interactions')
  assert.deepEqual(errors, [])
  console.log(results.length, 'scenarios passed, no page or console errors')
} finally {
  await browser.close()
}
