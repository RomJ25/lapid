// Compiled only by review.mjs. No imports into the hosted production entry.
import { createRoot } from 'react-dom/client'
import { Workspace } from '../src/App'
import { catalog } from '../src/config/catalog'
import { communication } from '../src/config/communication'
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

const asOf = Date.parse('2026-12-21T18:38:00+02:00')
const rows: Row[] = []
const pattern = [
  0.28, 0.43, 0.38, 0.29, 0.54, 1.62, 0.54, 0.42, 0.56, 0.38, 0.45, 1.08, 0.51, 0.33, 0.21, 0.48,
  0.52, 0.75, 2.98, 0.65, 0.42, 0.39, 0.72, 1.34,
]
for (let i = 24 * 21 - 1; i >= 0; i--) {
  if (i === 81 || i === 82) continue
  catalog.forEach((def, j) => {
    const value =
      def.limits[0] * pattern[(pattern.length - 1 - (i % pattern.length) + j * 7) % pattern.length]
    const peak = Math.min(
      def.unit === '%' ? 100 : Infinity,
      Number((value * (1 + 0.22 * Math.sin(i * 0.31 + j))).toFixed(3)),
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
window.fetch = async (input) =>
  String(input) === '/api/v1/communications' ? Response.json(communication) : Response.error()
const root = createRoot(document.getElementById('root')!)
const replay = document.querySelector<HTMLButtonElement>('#replay')!
const caption = document.querySelector<HTMLElement>('#scene')!
const counter = document.querySelector<HTMLElement>('#stageIndex')!
const progress = document.querySelector<HTMLElement>('#progress')!
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
let take = 0
let timer: number | undefined
function mount(page: 'study' | 'map' = 'study') {
  root.render(
    <Workspace
      key={++take}
      status={{ snapshot, failed: false, updating: false, retry() {} }}
      initial={{ page, category: page === 'map' ? '' : catalog[0].id, minutes: DAY }}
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
    if (document.hidden || reducedMotion.matches) return stop()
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
reducedMotion.addEventListener?.('change', stop)
replay.addEventListener('click', () => {
  if (timer !== undefined || reducedMotion.matches) return stop()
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
