// Everything a flame does once: travel, catch, lean and settle. What repeats is in
// torch.css. Nothing here delays content, and nothing starts when motion is off.
import { reducedMotion, tween } from './motion'

const home = () => document.querySelector<HTMLElement>('.brand .torch')
const part = (el: Element | null | undefined, name: string) =>
  el?.querySelector<SVGElement>('.torch' + name)
// One movement at a time. A newer one, or a change of state, replaces it.
const moving = new WeakMap<Element, Animation>()
function play(el: Element | null | undefined, frames: Keyframe[], duration: number) {
  if (!el || reducedMotion() || typeof el.animate !== 'function') return
  moving.get(el)?.cancel()
  moving.set(el, el.animate(frames, { duration, easing: 'cubic-bezier(.3,.05,.3,1)' }))
}
export const stillFlame = (torch: Element) => {
  const flame = part(torch, 'Flame')
  if (flame) moving.get(flame)?.cancel()
}
// The flame swells where another one has just landed. It is there at once, without
// the slow growth of a torch that catches by itself.
function flare(torch: HTMLElement) {
  const flame = part(torch, 'Flame')
  if (!flame) return
  flame.style.transition = 'none'
  window.setTimeout(() => (flame.style.transition = ''), 150)
  play(
    flame,
    [
      { transform: 'scale(1.16, 1.24)' },
      { transform: 'scale(.95, .93)', offset: 0.38 },
      { transform: 'scale(1.03, 1.05)', offset: 0.68 },
      { transform: 'none' },
    ],
    820,
  )
}
// Leans away from the move, as a carried flame does, then stands again.
export function leanHome(side: 1 | -1) {
  const torch = home()
  if (torch?.dataset.flame !== 'lit') return
  play(
    part(torch, 'Flame'),
    [
      { transform: 'none' },
      { transform: `skewX(${side * 15}deg) scale(1.02, .93)`, offset: 0.24 },
      { transform: `skewX(${side * -7}deg) scale(.98, 1.05)`, offset: 0.54 },
      { transform: `skewX(${side * 3}deg)`, offset: 0.78 },
      { transform: 'none' },
    ],
    980,
  )
}

// A flame at rest gets a breath of air now and then. Between breaths nothing runs.
export function breathe(torch: HTMLElement) {
  const breath = () => {
    if (!document.hidden && !reducedMotion()) torch.dataset.air = 'true'
  }
  const calm = (e: AnimationEvent) => {
    if (e.animationName === 'torchAirTall') delete torch.dataset.air
  }
  const first = window.setTimeout(breath, 1600),
    next = window.setInterval(breath, 7800)
  torch.addEventListener('animationend', calm)
  return () => {
    window.clearTimeout(first)
    window.clearInterval(next)
    torch.removeEventListener('animationend', calm)
    delete torch.dataset.air
  }
}

// The header's torch, before the first flame has reached it.
let lit = false,
  served = false,
  waiting = 0,
  watchers: (() => void)[] = []
const tell = () => watchers.forEach((w) => w())
export function watchHome(changed: () => void) {
  watchers = [...watchers, changed]
  return () => {
    watchers = watchers.filter((w) => w !== changed)
  }
}
export const homeHeld = () => !lit && !reducedMotion() && (waiting > 0 || !!flight)
export const serveHome = (ready: boolean) => void (served = ready)
export function homeLit() {
  lit = true
  tell()
}
export function holdHome() {
  waiting++
  tell()
  return () => {
    waiting--
    tell()
  }
}

type Left = { name: string; svg: Element; rect: DOMRect; at: number }
let left: Left | undefined
let flight: (() => void) | undefined
export function keepFlame(name: string, el: Element) {
  const svg = el.querySelector('svg'),
    rect = el.getBoundingClientRect()
  if (svg && rect.width > 0) left = { name, svg, rect, at: performance.now() }
}
function take(name: string) {
  const from = left
  left = undefined
  if (!from || from.name !== name || performance.now() - from.at > 250) return
  if (!document.hidden && !reducedMotion()) return from
}
// A new action puts the flame straight in its place, with nothing left in the air.
export function landFlame() {
  flight?.()
  document.querySelectorAll('.torchAir').forEach((el) => el.remove())
}

// A copy of the flame rises, bends towards its target and trails a few embers.
// The target is measured on every frame, because it may be moving as well.
function travel(from: Left, to: () => DOMRect, duration: number, trail: number, done: () => void) {
  landFlame()
  const air = document.createElement('div'),
    sprite = document.createElement('div')
  air.className = 'torchAir'
  sprite.className = 'torchSpark'
  air.setAttribute('aria-hidden', 'true')
  Object.assign(sprite.style, { width: from.rect.width + 'px', height: from.rect.height + 'px' })
  sprite.appendChild(from.svg.cloneNode(true))
  air.appendChild(sprite)
  document.body.appendChild(air)
  const a = from.rect,
    flame = part(sprite, 'Flame')
  let x = a.left,
    y = a.top,
    lean = 0,
    dropped = 0
  let b = to(),
    stop = () => {}
  const end = (flight = () => stop())
  stop = tween(
    duration,
    (p) => {
      const now = to(),
        q = 1 - p
      if (now.width) b = now
      // Up first, then across.
      const cx = a.left + (b.left - a.left) * 0.16,
        cy = b.top + (a.top - b.top) * 0.1
      const nx = q * q * a.left + 2 * q * p * cx + p * p * b.left,
        ny = q * q * a.top + 2 * q * p * cy + p * p * b.top
      const size = a.width + (b.width - a.width) * p
      const pull = Math.max(-34, Math.min(34, (nx - x) * 1.5))
      lean += (pull - lean) * 0.22
      const stretch = 1 + Math.min(0.24, Math.hypot(nx - x, ny - y) / 130)
      x = nx
      y = ny
      sprite.style.transform = `translate(${x}px,${y}px) scale(${size / a.width})`
      if (flame) flame.style.transform = `skewX(${lean}deg) scale(${2 - stretch},${stretch})`
      if (p * (trail + 1) > dropped + 1 && dropped < trail) {
        const ember = document.createElement('i')
        ember.style.left = x + size * (0.38 + 0.24 * (dropped % 2)) + 'px'
        ember.style.top = y + size * 0.72 + 'px'
        ember.style.setProperty('--drift', (dropped % 2 ? 9 : -7) + 'px')
        air.insertBefore(ember, sprite)
        dropped++
      }
    },
    () => {
      if (flight !== end) return
      flight = undefined
      sprite.remove()
      // The last embers finish on their own.
      window.setTimeout(() => air.remove(), 900)
      done()
    },
    (p) => p * p * (3 - 2 * p) * 0.55 + (1 - (1 - p) ** 3) * 0.45,
  )
}

// A torch that waited for data leaves its flame behind, and the flame lights the
// header. On later loads the header already burns, and only flares.
export function arrive(name: string) {
  const from = take(name),
    torch = home()
  if (!from || !torch || !served || document.documentElement.dataset.motion) return
  if (!torch.getBoundingClientRect().width) return
  travel(
    from,
    () => torch.getBoundingClientRect(),
    860,
    6,
    () => {
      homeLit()
      flare(torch)
      play(
        document.querySelector('.brandName'),
        [{ backgroundPosition: '118% 0, 0 0' }, { backgroundPosition: '-18% 0, 0 0' }],
        1150,
      )
    },
  )
}
// From the button of an alert to the title of its procedure.
export function passFlame(name: string, torch: HTMLElement | null) {
  const from = take(name)
  if (!from || !torch) return
  torch.dataset.await = 'true'
  travel(
    from,
    () => torch.getBoundingClientRect(),
    560,
    3,
    () => {
      delete torch.dataset.await
      flare(torch)
    },
  )
}
