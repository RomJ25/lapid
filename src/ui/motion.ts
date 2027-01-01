// Motion policy and small, local counters. No device fingerprint or service calls.
import { reducedMotion, systemReduced, listenMotion } from './preference'
import { nextPaint, clockStats } from './playback'
export { reducedMotion }

const recent: number[] = []
let lastFull = 0,
  fullSize = '',
  movingSize = '',
  route = 'טרם בוצע מעבר',
  zoom = 'טרם הוגדל גרף'
let mapMode = 'טרם נטען'
export function noteMap(mode: string) {
  mapMode = mode
}
let preferLocal = false
export const localOnly = () => preferLocal
export function setLocal(value: boolean) {
  preferLocal = value
}
export function noteRoute(value: string) {
  route = value
}
export function noteZoom(value: string) {
  zoom = value
}
export function noteFrame(fast: boolean, ms: number, canvas: HTMLCanvasElement) {
  const size = canvas.width + ' × ' + canvas.height
  if (!fast) {
    lastFull = Math.round(ms)
    fullSize = size
    return
  }
  movingSize = size
  recent.push(ms)
  if (recent.length > 60) recent.shift()
}
export function motionReport() {
  const { browserTicks, backupTicks } = clockStats()
  const times = [...recent].sort((a, b) => a - b)
  const pct = (p: number) => Math.round(times[Math.floor((times.length - 1) * p)])
  const css = (selector: string, key: string) => {
    const el = document.querySelector(selector)
    if (!el) return 'המסך סגור'
    return getComputedStyle(el).getPropertyValue(key).trim() === '21' ? 'נטען' : 'חסר או מגרסה אחרת'
  }
  const fonts: FontFace[] = []
  document.fonts?.forEach?.((font) => {
    if (font.family.replace(/['"]/g, '') === 'LapidSans') fonts.push(font)
  })
  const loaded = fonts.filter((font) => font.status === 'loaded').length
  const probe = document.createElement('span')
  probe.className = 'lapidMotionProbe'
  probe.setAttribute('aria-hidden', 'true')
  document.body.appendChild(probe)
  const style = getComputedStyle(probe)
  const running =
    style.animationName &&
    style.animationName !== 'none' &&
    style.animationPlayState !== 'paused' &&
    parseFloat(style.animationDuration) * (style.animationDuration.endsWith('ms') ? 1 : 1000) >= 80
  probe.remove()
  return {
    'הפחתת תנועה במערכת': systemReduced() ? 'פעילה' : 'כבויה',
    'תנועה ביישום': reducedMotion() ? 'כבויה' : 'פעילה',
    'מנוע המפה': mapMode,
    'פעימות תנועה בלשונית': browserTicks + ' מהדפדפן · ' + backupTicks + ' מגיבוי',
    'הנפשה בגיליון הסגנון': running ? 'מוגדרת' : 'כבויה או חסרה',
    'עיצוב סביבת העבודה': css(':root', '--lapid-workspace'),
    'עיצוב הגרף': css(':root', '--lapid-plot'),
    'גופן עברי': fonts.length ? 'נטענו ' + loaded + ' מתוך ' + fonts.length + ' משקלים' : 'לא זוהה',
    'תמיכה במעבר מובנה':
      typeof document.startViewTransition === 'function' ? 'קיימת' : 'מעבר מקומי בלבד',
    'המעבר האחרון': route,
    'הגדלת גרף': zoom,
    'צפיפות המסך': String(window.devicePixelRatio || 1),
    'ציור בזמן תנועה': movingSize || 'טרם נמדד',
    'חציון וזמן באחוזון 90': times.length
      ? pct(0.5) + ' / ' + pct(0.9) + ' מ״ש · ' + times.length + ' דגימות'
      : 'טרם נמדד',
    'ציור סופי': fullSize ? fullSize + ' · ' + lastFull + ' מ״ש' : 'טרם הושלם',
  }
}

// An explicit time-based tween survives missing keyframes and partial SVG APIs.
// One owner per element prevents a late cleanup from cancelling a newer action.
const active = new WeakMap<Element, () => void>()
export function tween(duration: number, paint: (p: number) => void, done: () => void) {
  let elapsed = 0,
    last: number | undefined,
    stop = () => {},
    finished = false
  const release = listenMotion(() => {
    if (reducedMotion()) finish()
  })
  function finish() {
    if (finished) return
    finished = true
    stop()
    release()
    done()
  }
  function tick(now: number) {
    if (finished) return
    if (last !== undefined) elapsed += Math.min(65, Math.max(0, now - last))
    last = now
    const p = Math.min(1, elapsed / duration)
    if (reducedMotion() || p === 1) {
      finish()
      return
    }
    paint(1 - (1 - p) ** 3)
    stop = nextPaint(tick)
  }
  if (reducedMotion()) finish()
  else {
    paint(0)
    stop = nextPaint(tick)
  }
  return finish
}

export function localReveal(el: HTMLElement | SVGElement, kind: 'scene' | 'plot' | 'zoom') {
  active.get(el)?.()
  el.removeAttribute('data-lapid-reveal')
  el.getBoundingClientRect()
  el.setAttribute('data-lapid-reveal', kind)
  const computed = getComputedStyle(el)
  const duration =
    Number.parseFloat(computed.animationDuration) *
    (computed.animationDuration?.endsWith('ms') ? 1 : 1000)
  const native =
    computed.animationName?.includes(kind === 'zoom' ? 'lapidZoom' : 'lapidEntrance') &&
    duration >= 80 &&
    computed.animationPlayState !== 'paused'
  const { opacity, transform, transformOrigin } = el.style
  const reset = () => {
    el.removeAttribute('data-lapid-reveal')
    if (!native) Object.assign(el.style, { opacity, transform, transformOrigin })
    active.delete(el)
  }
  let cleanup: () => void
  if (native) {
    const timer = window.setTimeout(reset, Math.max(540, duration + 100))
    cleanup = () => {
      window.clearTimeout(timer)
      reset()
    }
  } else {
    cleanup = tween(
      kind === 'scene' ? 335 : kind === 'plot' ? 275 : 240,
      (p) => {
        el.style.opacity = String(0.47 + 0.53 * p)
        if (kind !== 'zoom') el.style.transform = 'translateY(' + 7 * (1 - p) + 'px)'
      },
      reset,
    )
  }
  active.set(el, cleanup)
  if (kind === 'zoom') noteZoom(native ? 'הנפשת CSS מקומית' : 'הנפשה מקומית לפי זמן')
  return () => {
    if (active.get(el) === cleanup) cleanup()
  }
}

export function iconBox(id: string) {
  const source = [...document.querySelectorAll<HTMLElement>('.appButton')].find(
    (b) => b.dataset.category === id,
  )
  const el =
    source?.querySelector<HTMLElement>('.appSymbol') ??
    document.querySelector<HTMLElement>('.plotIcon')
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.width > 0 && rect.height > 0) return { el, rect }
}
type Flight = {
  duration: number
  lift: number
  // Progress at which the copy starts to fade. Eased motion is almost home by then.
  fade: number
  className?: string
  paint?: (p: number) => void
}
// Moves a copy of an icon between two places on the screen. The copy reuses the
// gradient IDs of its source, which must already be detached from the page.
function fly(
  svg: Element,
  a: DOMRect,
  b: DOMRect,
  { duration, lift, fade, className = '', paint }: Flight,
  done: () => void,
) {
  const sprite = document.createElement('div')
  sprite.setAttribute('aria-hidden', 'true')
  sprite.className = className
  Object.assign(sprite.style, {
    position: 'fixed',
    zIndex: '1200',
    top: '0',
    left: '0',
    width: a.width + 'px',
    height: a.height + 'px',
    transformOrigin: '0 0',
    pointerEvents: 'none',
  })
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.style.cssText = 'display:block;width:100%;height:100%'
  sprite.appendChild(copy)
  document.body.appendChild(sprite)
  return tween(
    duration,
    (p) => {
      const x = a.left + (b.left - a.left) * p,
        y = a.top + (b.top - a.top) * p - lift * Math.sin(Math.PI * p)
      sprite.style.transform =
        'translate(' +
        x +
        'px,' +
        y +
        'px) scale(' +
        (1 + p * (b.width / a.width - 1)) +
        ',' +
        (1 + p * (b.height / a.height - 1)) +
        ')'
      if (p > fade) sprite.style.opacity = String((1 - p) / (1 - fade))
      paint?.(p)
    },
    () => {
      sprite.remove()
      done()
    },
  )
}
export function carryLocal(id: string, from: ReturnType<typeof iconBox>) {
  const dest = iconBox(id)
  if (!from || !dest || dest.el === from.el || reducedMotion()) return
  const svg = from.el.querySelector('svg')
  if (!svg || from.el.isConnected) return
  const previous = dest.el.style.opacity
  dest.el.style.opacity = '0'
  const paint = (p: number) => {
    if (p > 0.88) dest.el.style.opacity = String((p - 0.88) / 0.12)
  }
  return fly(svg, from.rect, dest.rect, { duration: 410, lift: 11, fade: 0.88, paint }, () => {
    dest.el.style.opacity = previous
  })
}

// A torch that waited for data leaves its flame behind. If the data arrived in the
// same update, the flame crosses the screen and flares the torch in the header.
let spark: { name: string; svg: Element; rect: DOMRect; at: number } | undefined
let endFlight: (() => void) | undefined
export function keepFlame(name: string, el: Element) {
  const svg = el.querySelector('svg'),
    rect = el.getBoundingClientRect()
  if (svg && rect.width > 0) spark = { name, svg, rect, at: performance.now() }
}
export const landFlame = () => endFlight?.()
export function lightHome(name: string) {
  const from = spark
  spark = undefined
  const home = document.querySelector<HTMLElement>('.brand .torch')
  const travelling = document.documentElement.dataset.motion
  if (!from || from.name !== name || performance.now() - from.at > 120) return
  if (!home || home.dataset.flame !== 'lit' || travelling || document.hidden || reducedMotion())
    return
  const to = home.getBoundingClientRect()
  if (!to.width) return
  landFlame()
  endFlight = fly(
    from.svg,
    from.rect,
    to,
    {
      duration: 640,
      lift: Math.min(70, from.rect.top / 4),
      fade: 0.985,
      className: 'torchSpark',
    },
    () => {
      endFlight = undefined
      if (reducedMotion()) return
      home.dataset.flare = 'true'
      window.setTimeout(() => delete home.dataset.flare, 700)
    },
  )
}
