// Compiled only by review.mjs. No imports into the hosted production entry.
import { createRoot } from 'react-dom/client'
import { initMotion, listenMotion, reducedMotion } from '../src/ui/preference'
import { Workspace } from '../src/App'
import { catalog } from '../src/config/catalog'
import { sampleProcedure } from '../src/config/procedure'
import { DAY, HOUR, hour, monthEdge } from '../src/insights/time'
import { parseSnapshot, type Row } from '../src/system/contract'
import '../src/styles/base.css'
import '../src/styles/map.css'
import '../src/styles/analysis.css'
import '../src/styles/responsive.css'
import '../src/styles/clock.css'
import '../src/styles/finish.css'
import '../src/styles/service.css'
import '../src/styles/workspace.css'
import '../src/styles/plot.css'
import '../src/styles/procedure.css'
import '../src/styles/torch.css'

const asOf = Date.parse('2026-12-21T18:38:00+02:00')
const rows: Row[] = []
const pattern = [
  0.28, 0.43, 0.38, 0.29, 0.54, 1.62, 0.54, 0.42, 0.56, 0.38, 0.45, 1.08, 0.51, 0.33, 0.21, 0.48,
  0.52, 0.75, 2.98, 0.65, 0.42, 0.39, 0.72, 1.34,
]
// Synthetic data exists only in the local review. Keep gaps, zeros,
// a sporadic peak and a gradual change so long-range views are testable.
const hours = Math.round((hour(asOf) - monthEdge(asOf, 6)) / HOUR)
for (let i = hours; i >= 0; i--) {
  if ((i >= 81 && i <= 82) || (i >= 936 && i < 980) || (i >= 2712 && i < 2820)) continue
  catalog.forEach((def, j) => {
    const localHour = (18 + 24 - (i % 24)) % 24
    const pulse = Math.exp(-(((localHour - 12 - j * 1.3) / 3.7) ** 2))
    const cycle = Math.sin(i / 175 + j * 0.9) * 0.13 + 0.07 * Math.cos(i / 25)
    const baseline = 0.33 + pulse * 0.26 + cycle + 0.09 * Math.cos(i * 1.7 + j * 0.6)
    const rare = Math.max(0, 1 - Math.abs(((i + 31 * j) % 529) - 268) / 6)
    const short = Math.max(0, 1 - Math.abs(((i + j * 8) % 117) - 71) / 4)
    const bump = Math.exp(-(((i - 1280 + j * 46) / 140) ** 2))
    const old = Math.max(0, baseline + rare * 1.85 + short * 0.69 + bump * 0.98)
    const recent =
      pattern[(pattern.length - 1 - (i % pattern.length) + j * 7) % pattern.length] *
      (1 + 0.22 * Math.sin(i * 0.31 + j))
    const peak = Math.min(
      def.unit === '%' ? 100 : Infinity,
      Number((def.limits[0] * (i < 24 ? recent : i === 154 ? 0 : old)).toFixed(3)),
    )
    const checks = i ? 60 : 39
    rows.push({
      hour: hour(asOf) - HOUR * i,
      category: def.id,
      peak,
      total: peak * checks * (0.38 + 0.16 * Math.cos(i * 0.7)),
      checks,
    })
  })
}
const snapshot = parseSnapshot({ version: 1, from: monthEdge(asOf, 6), asOf, rows })
// A stand-in for the text source. Its last line changes, so a refresh can be seen.
let readings = 0
window.fetch = async (input) => {
  if (String(input) !== '/api/v1/procedure') return Response.error()
  const changing = '\n\nשורה לדוגמה שמתעדכנת מהמקור: נוסח ' + (1 + (readings++ >> 1))
  return Response.json({
    version: 1,
    general: sampleProcedure + changing,
    categories: Object.fromEntries(
      catalog.map((def) => [
        def.id,
        'נוסח לדוגמה עבור ' + def.name + ':\n' + sampleProcedure + changing,
      ]),
    ),
    readAt: Date.now(),
    stale: false,
    sample: false,
  })
}
const root = createRoot(document.getElementById('root')!)
const replay = document.querySelector<HTMLButtonElement>('#replay')!
const caption = document.querySelector<HTMLElement>('#scene')!
const counter = document.querySelector<HTMLElement>('#stageIndex')!
const progress = document.querySelector<HTMLElement>('#progress')!
initMotion()
let take = 0
let timer: number | undefined
function mount(page: 'study' | 'map' = 'study') {
  root.render(
    <Workspace
      key={++take}
      status={{ snapshot, failed: false, updating: false, retry() {} }}
      initial={{
        page,
        category: page === 'map' ? '' : catalog[0].id,
        minutes: DAY,
        vertical: page === 'study',
      }}
    />,
  )
}

// A user-initiated, offline walkthrough of the same controls and transitions.
// Every step goes through the app itself. Stop on any manual intervention.
const sequence = [
  ['.plotHome', 'בחירת קטגוריה'],
  ['.appMatrix .appButton', 'מגמה שעתית'],
  ['.navigator [aria-label="הגדלה"]', 'הגדלת מקטע'],
  ['.navigator [aria-label="כל הטווח"]', 'כל הטווח'],
  ['.switch [aria-label="התפלגות"]', 'התפלגות השיאים'],
  ['.switch [aria-label="מגמה"]', 'חזרה למגמה'],
  ['.plotHome', 'בחירת קטגוריה'],
  ['.appButton.merged', 'כל הקטגוריות'],
  ...(catalog.length > 1 ? [['.compareToggle', 'השוואת קווים']] : []),
] as const
function stop() {
  window.clearTimeout(timer)
  timer = undefined
  replay.textContent = 'הדגמת המעברים'
  replay.setAttribute('aria-pressed', 'false')
  caption.textContent = ''
  counter.textContent = ''
  progress.style.transform = 'scaleX(0)'
}
// Allow for slow frames, CSS sweeps and native transitions. Wait only for
// finite effects and bound retries so an unrelated animation cannot stall us.
function schedule(index: number, delay: number, retries = 10) {
  timer = window.setTimeout(() => {
    if (document.hidden || reducedMotion()) return stop()
    const busy =
      document.documentElement.dataset.motion ||
      document
        .getAnimations?.()
        .some(
          (animation) =>
            animation.playState === 'running' &&
            Number.isFinite(animation.effect?.getComputedTiming().endTime),
        )
    if (busy && retries > 0) return schedule(index, 100, retries - 1)
    step(index)
  }, delay)
}
function step(index: number) {
  if (index === sequence.length || document.hidden) return stop()
  const [selector, label] = sequence[index]
  const button = document.querySelector<HTMLButtonElement>(selector)
  if (!button || button.disabled) return stop()
  caption.textContent = label
  counter.textContent =
    String(index + 1).padStart(2, '0') + ' / ' + String(sequence.length).padStart(2, '0')
  progress.style.transform = 'scaleX(' + (index + 1) / sequence.length + ')'
  button.click()
  schedule(index + 1, 1650)
}
listenMotion(stop)
replay.addEventListener('click', () => {
  if (timer !== undefined || reducedMotion()) return stop()
  mount()
  replay.textContent = 'עצירת ההדגמה'
  replay.setAttribute('aria-pressed', 'true')
  caption.textContent = 'מגמה שעתית'
  schedule(0, 1250)
})
document.addEventListener(
  'pointerdown',
  (e) => {
    if (timer !== undefined && e.target !== replay) stop()
  },
  true,
)
document.addEventListener(
  'keydown',
  (e) => {
    if (timer !== undefined && (e.target !== replay || e.key === 'Escape')) stop()
  },
  true,
)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop()
})
mount(document.documentElement.dataset.entry === 'atlas' ? 'map' : 'study')
