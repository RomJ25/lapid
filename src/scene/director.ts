import { ease, mixPose, tourFrame, type Pose } from './flight'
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

const home = (): Pose => ({ rotation: 0, pitch: design.restPitch, zoom: 1, shift: [0, 0] })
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
  private visibleLayer = 1
  touring = false
  onTourChange?: (active: boolean) => void
  private setTouring(active: boolean) {
    if (active === this.touring) return
    this.touring = active
    if (!this.dead) this.onTourChange?.(active)
  }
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
    this.setTouring(false)
    cancelAnimationFrame(this.raf)
    clearTimeout(this.settle)
    this.settle = 0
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
      this.pose = {
        ...target,
        pitch: target.pitch - 0.075,
        rotation: target.rotation - 0.12,
        zoom: target.zoom * 1.23,
      }
      this.animate(target, design.blendMs)
    } else {
      introduced = true
      // Start low and close to the surface, then pull out to the fitted frame.
      this.pose = {
        ...target,
        pitch: 0.52,
        rotation: target.rotation - 0.235,
        zoom: target.zoom * (this.w < 560 ? 1.57 : 1.93),
        shift: [target.shift[0] - 0.043 * this.w, target.shift[1] + 0.08 * this.h],
      }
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
    // Measure from the first painted frame. Slow asset decoding should never
    // consume the flight before the viewer has seen it.
    let start: number | undefined
    let settled = false
    const initial = this.pose,
      serial = this.renderID
    const tick = (now: number) => {
      if (this.dead || serial !== this.renderID) return
      start ??= now
      const progress = clamp((now - start) / ms, 0, 1)
      const travel = intro ? Math.min(1, progress / 0.76) : progress
      const t = ease(travel)
      this.pose = mixPose(initial, target, t)
      const fade = intro ? ease(clamp((progress - 0.76) / 0.24, 0, 1)) : 0.45 + 0.55 * t
      if (!settled) {
        this.render(travel < 1, fade)
        settled = travel === 1
      } else this.redraw(fade)
      this.raf = progress < 1 ? requestAnimationFrame(tick) : 0
    }
    this.raf = requestAnimationFrame(tick)
  }
  // Orbit around the selected place in world space rather than rotating
  // an old screen offset. The place stays at the same pixel as pitch changes.
  private pivot(from: Pose, to: Pose, anchor: XY) {
    const oldCam = this.map.camera(this.w, this.h, from)
    const nextCam = this.map.camera(this.w, this.h, to)
    const a = oldCam.surface(anchor),
      b = nextCam.surface(anchor)
    return { ...to, shift: [to.shift[0] + a[0] - b[0], to.shift[1] + a[1] - b[1]] as XY }
  }
  playTour() {
    if (this.dead || !this.loaded || !this.w) return
    if (this.touring) {
      this.stop()
      this.request = this.pose
      this.render(false, 1)
      return
    }
    const start = this.pose,
      target = this.fitted()
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.animate(target, 0)
      return
    }
    this.stop()
    this.focus = none
    this.setTouring(true)
    const serial = this.renderID,
      anchor = this.frame.atlas.places[this.frame.selected]?.anchor
    let begin: number | undefined,
      landed = false
    const tick = (now: number) => {
      if (this.dead || serial !== this.renderID) return
      begin ??= now
      const t = clamp((now - begin) / design.tourMs, 0, 1)
      const { pose, fade } = tourFrame(start, target, t, this.w < 560, !!anchor)
      if (anchor && t > 0 && t < 0.895) {
        // Compensate only for the orbit, never for intentional reframing.
        const base = mixPose(start, target, ease(Math.min(1, t / (0.895 * 0.46))))
        this.pose = this.pivot(base, pose, anchor)
      } else this.pose = pose
      this.request = this.pose
      if (!landed) {
        landed = t >= 0.895
        this.render(!landed, fade)
      } else this.redraw(fade)
      if (t < 1) this.raf = requestAnimationFrame(tick)
      else {
        this.raf = 0
        this.setTouring(false)
      }
    }
    this.raf = requestAnimationFrame(tick)
  }
  setSettings(next: RenderSettings) {
    const resample = next.heightScale !== this.settings.heightScale
    this.settings = next
    if (resample && this.loaded && this.w) {
      this.map.heightScale = next.heightScale
      this.change(this.request)
    } else this.redraw()
  }
  render(fast: boolean, fade: number) {
    if (!this.loaded || !this.w || this.dead) return
    const before = performance.now()
    Object.assign(this.map, this.pose)
    this.map.heightScale = this.settings.heightScale
    this.map.render(this.w, this.h, fast)
    this.map.background(this.canvases.background, fast)
    if (!fast || fade > 0) this.overlay.project(this.map, this.frame, this.w, this.h, fast)
    if (fade > 0 || this.visibleLayer > 0 || !fast) this.redraw(fade)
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
  redraw(fade = this.visibleLayer) {
    this.visibleLayer = fade
    if (this.loaded && this.map.cam && !this.dead)
      this.overlay.draw(this.map, this.frame, this.focus, this.settings, fade)
  }
  point(x: number, y: number) {
    return this.loaded && this.map.cam && this.visibleLayer > 0.35
      ? this.overlay.hit(this.map, x, y)
      : none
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
      const next = {
        ...r,
        pitch: clamp(r.pitch + dy * 0.0028, 0.44, 1),
        rotation: r.rotation + dx * 0.004,
      }
      const anchor = this.frame.atlas.places[this.frame.selected]?.anchor
      this.change(anchor ? this.pivot(r, next, anchor) : next)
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
