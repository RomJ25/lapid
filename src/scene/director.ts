import { clamp, Relief } from './relief.js'
import { topology } from './topology.js'
import { extent, type XY } from '../atlas/boundaries'
import {
  Overlay,
  type Frame,
  type Target,
  type RenderSettings,
  defaultSettings,
  none,
} from './overlay'
import { design, asset } from './style'

type Pose = { rotation: number; pitch: number; zoom: number; shift: XY }
const home = (): Pose => ({ rotation: 0, pitch: design.restPitch, zoom: 1, shift: [0, 0] })
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const mixPose = (a: Pose, b: Pose, t: number): Pose => ({
  rotation: mix(a.rotation, b.rotation, t),
  pitch: mix(a.pitch, b.pitch, t),
  zoom: Math.exp(mix(Math.log(a.zoom), Math.log(b.zoom), t)),
  shift: [mix(a.shift[0], b.shift[0], t), mix(a.shift[1], b.shift[1], t)],
})
export type Canvases = {
  background: HTMLCanvasElement
  terrain: HTMLCanvasElement
  ink: HTMLCanvasElement
}
let introduced = false
export class Director {
  map: Relief
  overlay: Overlay
  canvases: Canvases
  frame: Frame
  focus: Target = none
  settings: RenderSettings = defaultSettings
  w = 0
  h = 0
  dead = false
  loaded = false
  raf = 0
  settle = 0
  request: Pose = home()
  pose: Pose = home()
  renderID = 0
  shown = false
  constructor(canvases: Canvases, frame: Frame) {
    this.canvases = canvases
    this.frame = frame
    this.map = new Relief(canvases.terrain)
    this.overlay = new Overlay(canvases.ink)
  }
  async start() {
    await this.map.load(asset)
    if (this.dead) return
    this.loaded = true
    if (this.w > 0) this.enter()
  }
  destroy() {
    this.dead = true
    this.stop()
    this.loaded = false
  }
  stop() {
    cancelAnimationFrame(this.raf)
    clearTimeout(this.settle)
    this.renderID++
    this.raf = 0
  }
  resize(w: number, h: number) {
    if (w < 2 || h < 2 || (this.w === w && this.h === h)) return
    this.w = w
    this.h = h
    if (!this.loaded) return
    if (!this.shown) this.enter()
    else this.change(this.fitted())
  }
  enter() {
    this.shown = true
    const target = this.fitted()
    if (introduced) {
      this.pose = { ...target, zoom: target.zoom * 0.95 }
      this.animate(target, design.blendMs)
    } else {
      introduced = true
      this.pose = { ...home(), pitch: 0.97, rotation: -0.42, zoom: 0.7 }
      this.animate(target, design.introMs, true)
    }
  }
  setFrame(next: Frame) {
    const previous = this.frame
    this.frame = next
    if (!this.loaded || !this.w) return
    if (previous.atlas === next.atlas && previous.selected === next.selected) return
    this.focus = none
    this.animate(this.fitted(), design.flyMs)
  }
  // The fitted camera uses the same projection as the heightfield, instead of
  // scaling a flat rectangle to fake a zoom.
  fitted(): Pose {
    const frame = this.frame,
      idx = frame.selected
    const target = home()
    const bounds = frame.atlas.places[idx]?.bounds || frame.atlas.bounds
    const [x0, y0, x1, y1] = bounds
    if (idx < 0 && x1 - x0 > topology.W * 0.56 && y1 - y0 > topology.H * 0.55) return target
    const lowX = Math.max(x0, 0),
      lowY = Math.max(y0, 0),
      hiX = Math.min(x1, topology.W - 1),
      hiY = Math.min(y1, topology.H - 1)
    target.pitch = 0.805
    Object.assign(this.map, target)
    const cam = this.map.camera(this.w, this.h)
    let points: XY[] = [
      [lowX, lowY],
      [hiX, lowY],
      [hiX, hiY],
      [lowX, hiY],
      [(lowX + hiX) / 2, (lowY + hiY) / 2],
    ]
    {
      const parts = idx < 0 ? frame.atlas.places : [frame.atlas.places[idx]]
      const clipped = parts
        .flatMap((p) => p.polygons.flatMap((r) => r[0]))
        .filter(([x, y]) => x > 0 && y > 0 && x < topology.W && y < topology.H)
      if (clipped.length > 2) points = clipped
    }
    const [x, y, u, v] = extent(points.map((p) => cam.surface(p, false)))
    const zoom = clamp(
      Math.min((this.w * 0.82) / Math.max(1, u - x), (this.h * 0.73) / Math.max(1, v - y)),
      0.93,
      design.maxZoom,
    )
    const centerX = this.w * 0.5,
      centerY = this.h * (this.w < 560 ? 0.473 : 0.48)
    return {
      ...target,
      zoom,
      shift: [(centerX - (x + u) * 0.5) * zoom, (centerY - (y + v) * 0.5) * zoom],
    }
  }
  animate(target: Pose, ms: number, intro = false) {
    this.stop()
    this.settle = 0
    this.request = target
    if (!this.loaded || !this.w) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!ms || reduced) {
      this.pose = target
      this.render(false, 1)
      return
    }
    const start = performance.now(),
      initial = this.pose,
      serial = this.renderID
    const tick = (now: number) => {
      if (this.dead || serial !== this.renderID) return
      const progress = clamp((now - start) / ms, 0, 1)
      const t = ease(Math.min(1, progress / (intro ? 0.82 : 1)))
      this.pose = mixPose(initial, target, t)
      this.render(progress < 1, intro ? clamp((progress - 0.72) / 0.28, 0, 1) : 0.45 + 0.55 * t)
      this.raf = progress < 1 ? requestAnimationFrame(tick) : 0
    }
    this.raf = requestAnimationFrame(tick)
  }
  render(fast: boolean, fade: number) {
    if (!this.loaded || !this.w || this.dead) return
    const before = performance.now()
    Object.assign(this.map, this.pose)
    this.map.render(this.w, this.h, fast)
    this.map.background(this.canvases.background, fast)
    this.overlay.project(this.map, this.frame, this.w, this.h, fast)
    this.redraw(fade)
    const { rot, tilt } = this.map.cam
    this.canvases.terrain.parentElement?.parentElement?.style.setProperty(
      '--north',
      Math.atan2(Math.sin(rot), Math.cos(rot) * tilt) + 'rad',
    )
    // Use fewer samples only during motion. Every gesture ends with a full-quality frame.
    if (fast) {
      const elapsed = performance.now() - before
      const q = this.map.movingQuality ?? 1
      if (elapsed > 34 && q > 0.63) this.map.movingQuality = Math.max(0.62, q - 0.12)
      else if (elapsed < 15 && q < 1) this.map.movingQuality = Math.min(1, q + 0.065)
    }
  }
  redraw(fade = 1) {
    if (this.loaded && this.map.cam && !this.dead)
      this.overlay.draw(this.map, this.frame, this.focus, this.settings, fade)
  }
  point(x: number, y: number) {
    return this.loaded && this.map.cam ? this.overlay.hit(this.map, x, y) : none
  }
  hover(focus: Target) {
    if (focus.index === this.focus.index) return
    this.focus = focus
    if (!this.raf) this.redraw()
  }
  change(p: Pose) {
    this.request = p
    if (this.settle) clearTimeout(this.settle)
    if (!this.raf || !this.settle) {
      this.stop()
      this.raf = requestAnimationFrame(() => {
        this.pose = this.request
        this.render(true, 1)
        this.raf = 0
      })
    }
    this.settle = window.setTimeout(() => {
      this.settle = 0
      this.pose = this.request
      this.render(false, 1)
    }, 145)
  }
  zoom(factor: number, anchor?: XY, button = false) {
    const r = this.request,
      [x, y] = anchor || [this.w / 2, this.h / 2]
    const z = clamp(r.zoom * factor, 0.78, design.maxZoom),
      ratio = z / r.zoom
    const shift: XY = [x - this.w * 0.5, y - this.h * (this.w < 560 ? 0.473 : 0.48)]
    const next = { ...r, zoom: z, shift: shift.map((k, i) => k + (r.shift[i] - k) * ratio) as XY }
    if (button) this.animate(next, 240)
    else this.change(next)
  }
  move(dx: number, dy: number, orbit: boolean) {
    const r = this.request
    if (orbit) {
      const da = dx * 0.004,
        cos = Math.cos(da),
        sin = Math.sin(da),
        [x, y] = r.shift
      const pitch = clamp(r.pitch + dy * 0.0028, 0.44, 1)
      this.change({
        ...r,
        pitch,
        rotation: r.rotation + da,
        shift: [cos * x - (sin * y) / r.pitch, (sin * x + (cos * y) / r.pitch) * pitch],
      })
    } else
      this.change({
        ...r,
        shift: [
          clamp(r.shift[0] + dx, -this.w * r.zoom, this.w * r.zoom),
          clamp(r.shift[1] + dy, -this.h * r.zoom, this.h * r.zoom),
        ],
      })
  }
  image() {
    const canvas = document.createElement('canvas')
    canvas.width = this.canvases.ink.width
    canvas.height = this.canvases.ink.height
    const ctx = canvas.getContext('2d')!
    for (const c of [this.canvases.background, this.canvases.terrain, this.canvases.ink])
      ctx.drawImage(c, 0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#0c1c28e0'
    ctx.fillRect(0, canvas.height - 44, canvas.width, 44)
    ctx.fillStyle = 'white'
    ctx.font = '18px ' + design.nameFamily
    ctx.textAlign = 'right'
    ctx.direction = 'rtl'
    const source = this.frame.atlas.file
    ctx.fillText('הלפיד · ' + source, canvas.width - 20, canvas.height - 22, canvas.width - 34)
    ctx.textAlign = 'left'
    ctx.direction = 'ltr'
    ctx.font = '13px Inter, sans-serif'
    ctx.fillText(
      'EOX · Copernicus 2016–17 · Mapzen · OCHA / HDX',
      20,
      canvas.height - 6,
      canvas.width - 34,
    )
    return canvas
  }
}
