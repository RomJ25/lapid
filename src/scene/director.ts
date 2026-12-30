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
import { flightClock, motionBudget } from './pacing.js'
import { nextPaint } from '../ui/playback'
import { noteFrame, reducedMotion } from '../ui/motion'
import { exportDensity } from './resolution.js'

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
  private cancelPaint?: () => void
  private tourTarget?: Pose
  private get raf() {
    return !!this.cancelPaint
  }
  private schedule(fn: FrameRequestCallback) {
    if (this.dead) return
    this.cancelPaint = nextPaint((t) => {
      this.cancelPaint = undefined
      if (!this.dead) fn(t)
    })
  }
  onFailure?: (error: unknown) => void
  onPaint?: () => void
  private fail(error: unknown) {
    if (!this.onFailure) throw error
    if (this.dead) return
    this.destroy()
    this.onFailure(error)
  }
  settle = 0
  request: Pose = home()
  pose: Pose = home()
  renderID = 0
  shown = false
  private visibleLayer = 1
  private density = 0
  private budget = motionBudget()
  private fitting = false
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
    this.fitting = false
    this.cancelPaint?.()
    this.cancelPaint = undefined
    this.tourTarget = undefined
    clearTimeout(this.settle)
    this.settle = 0
    this.renderID++
  }
  resize(w: number, h: number) {
    if (w < 2 || h < 2) return
    const density = window.devicePixelRatio || 1
    if (this.w === w && this.h === h) {
      if (this.density !== density && this.loaded && !this.raf) this.render(false, 1)
      this.density = density
      return
    }
    this.density = density
    this.w = w
    this.h = h
    if (!this.loaded) return
    if (!this.shown) this.enter()
    else if (this.touring && this.tourTarget) Object.assign(this.tourTarget, this.fitted())
    else if (this.fitting && this.raf) {
      // The sidebar or a font can resize the stage halfway through the entrance.
      // Retarget that flight in place so a ResizeObserver cannot cancel it.
      Object.assign(this.request, this.fitted())
    } else this.change(this.fitted())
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
      this.animate(target, design.blendMs, false, true)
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
    this.animate(this.fitted(), design.flyMs, false, true)
  }
  // The fitted camera uses the same projection as the heightfield, instead of
  // scaling a flat rectangle to fake a zoom.
  fitted(): Pose {
    const frame = this.frame,
      idx = frame.selected
    const target: Pose = { ...home(), north: this.settings.overhead ? 1 : 0 }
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
  animate(target: Pose, ms: number, intro = false, fit = intro) {
    this.stop()
    this.settle = 0
    this.request = target
    if (!this.loaded || !this.w) return
    const reduced = reducedMotion()
    if (!ms || reduced) {
      this.pose = target
      this.render(false, 1)
      return
    }
    // Measure from the first painted frame. Slow asset decoding should never
    // consume the flight before the viewer has seen it.
    const progressAt = flightClock(ms)
    this.fitting = fit
    let settled = false
    const initial = this.pose,
      serial = this.renderID
    const tick = (now: number) => {
      if (this.dead || serial !== this.renderID) return
      const progress = reducedMotion() ? 1 : progressAt(now)
      const travel = intro ? Math.min(1, progress / 0.76) : progress
      const t = ease(travel)
      this.pose = mixPose(initial, target, t)
      const fade = intro ? ease(clamp((progress - 0.76) / 0.24, 0, 1)) : 0.45 + 0.55 * t
      // Keep the final, expensive paint out of the label fade.
      if (progress === 1) {
        this.fitting = false
        this.pose = target
        this.render(false, 1)
      } else if (!settled || this.map.cam.w !== this.w || this.map.cam.h !== this.h) {
        this.render(true, fade)
        settled = travel === 1 && fade > 0
      } else this.redraw(fade)
      if (progress < 1) this.schedule(tick)
    }
    this.schedule(tick)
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
    if (this.dead || !this.loaded || !this.w || this.settings.overhead) return
    if (this.touring) {
      this.stop()
      this.request = this.pose
      this.render(false, 1)
      return
    }
    const start = this.pose,
      target = this.fitted()
    if (reducedMotion()) {
      this.animate(target, 0)
      return
    }
    this.stop()
    this.focus = none
    this.tourTarget = target
    this.setTouring(true)
    const serial = this.renderID,
      anchor = this.frame.atlas.places[this.frame.selected]?.anchor
    const progressAt = flightClock(design.tourMs)
    let landed = false
    const tick = (now: number) => {
      if (this.dead || serial !== this.renderID) return
      const t = reducedMotion() ? 1 : progressAt(now)
      const { pose, fade } = tourFrame(start, target, t, this.w < 560, !!anchor)
      if (anchor && t > 0 && t < 0.895) {
        // Compensate only for the orbit, never for intentional reframing.
        const base = mixPose(start, target, ease(Math.min(1, t / (0.895 * 0.46))))
        this.pose = this.pivot(base, pose, anchor)
      } else this.pose = pose
      this.request = this.pose
      if (t === 1) this.render(false, 1)
      else if (!landed || this.map.cam.w !== this.w || this.map.cam.h !== this.h) {
        landed = t >= 0.895 && fade > 0
        this.render(true, fade)
      } else this.redraw(fade)
      if (t < 1) this.schedule(tick)
      else {
        this.tourTarget = undefined
        this.setTouring(false)
      }
    }
    this.schedule(tick)
  }
  setSettings(next: RenderSettings) {
    const changeProjection = next.overhead !== this.settings.overhead
    const resample = next.heightScale !== this.settings.heightScale
    this.settings = next
    this.map.overhead = next.overhead
    if (changeProjection && this.loaded && this.w) {
      this.map.heightScale = next.heightScale
      this.focus = none
      this.animate(this.fitted(), 535, false, true)
      return
    }
    if (resample && this.loaded && this.w) {
      this.map.heightScale = next.heightScale
      this.change(this.request)
    } else this.redraw()
  }
  render(fast: boolean, fade: number) {
    if (!this.loaded || !this.w || this.dead) return
    try {
      this.paint(fast, fade)
    } catch (error) {
      this.fail(error)
    }
  }
  private paint(fast: boolean, fade: number) {
    const before = performance.now()
    Object.assign(this.map, this.pose)
    this.map.heightScale = this.settings.heightScale
    this.map.overhead = (this.pose.north ?? 0) === 1
    this.map.render(this.w, this.h, fast)
    this.map.background(this.canvases.background, fast)
    if (this.touring || !fast || fade > 0)
      this.overlay.project(this.map, this.frame, this.w, this.h, fast)
    if (this.touring || fade > 0 || this.visibleLayer > 0 || !fast) this.drawOverlay(fade)
    const { rot, tilt } = this.map.cam
    this.canvases.terrain.parentElement?.parentElement?.style.setProperty(
      '--north',
      Math.atan2(Math.sin(rot), Math.cos(rot) * tilt) + 'rad',
    )
    // Use fewer samples only during motion. Every gesture ends with a full-quality frame.
    const elapsed = performance.now() - before
    if (fast) this.map.movingQuality = this.budget(elapsed)
    noteFrame(fast, elapsed, this.canvases.terrain)
    if (this.onPaint) {
      const first = this.onPaint
      this.onPaint = undefined
      first()
    }
  }
  redraw(fade = this.visibleLayer) {
    try {
      this.drawOverlay(fade)
    } catch (error) {
      this.fail(error)
    }
  }
  private drawOverlay(fade: number) {
    this.visibleLayer = fade
    if (this.loaded && this.map.cam && !this.dead)
      this.overlay.draw(this.map, this.frame, this.focus, this.settings, fade, false, this.touring)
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
    if (this.dead || !this.loaded) return
    // A gesture that interrupts a projection change adopts the selected view.
    this.request = { ...p, north: this.settings.overhead ? 1 : 0 }
    if (this.settle) clearTimeout(this.settle)
    if (!this.raf || !this.settle) {
      this.stop()
      this.schedule(() => {
        this.pose = this.request
        this.render(true, 1)
      })
    }
    this.settle = window.setTimeout(() => {
      // A throttled tab can run this timer before the queued preview frame.
      this.cancelPaint?.()
      this.cancelPaint = undefined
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
    const next = {
      ...r,
      north: this.settings.overhead ? 1 : 0,
      zoom: z,
      shift: shift.map((k, i) => k + (r.shift[i] - k) * ratio) as XY,
    }
    if (button) this.animate(next, 240)
    else this.change(next)
  }
  move(dx: number, dy: number, orbit: boolean) {
    const r = this.request
    if (orbit && !this.settings.overhead) {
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
  image(compact = false) {
    // Re-project the current pose into a separate target. This is independent
    // of screen DPR, in-flight low-resolution frames and transient hover.
    const { w, h } = this
    if (!this.loaded || !w || !h || this.dead) throw Error('Map is not ready')
    const scale = exportDensity(w, h, compact)
    const canvas = document.createElement('canvas')
    const snapshot = this.map.copyTo(canvas)
    Object.assign(snapshot, this.pose)
    snapshot.render(w, h, false, scale)
    const backdrop = document.createElement('canvas')
    snapshot.background(backdrop, false, true)
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'destination-over'
    ctx.drawImage(backdrop, 0, 0, canvas.width, canvas.height)
    ctx.globalCompositeOperation = 'source-over'
    backdrop.width = backdrop.height = 1
    const ink = new Overlay(canvas)
    ink.project(snapshot, this.frame, w, h, false, scale)
    ink.draw(snapshot, this.frame, none, this.settings, 1, true)
    const width = canvas.width,
      height = canvas.height,
      size = Math.max(12, Math.min(width / 65, height / 52, 32))
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const foot = ctx.createLinearGradient(0, height - 3 * size, 0, height)
    foot.addColorStop(0, '#07172300')
    foot.addColorStop(1, '#061623ee')
    ctx.fillStyle = foot
    ctx.fillRect(0, height - 3 * size, width, 3 * size)
    ctx.fillStyle = '#e7f5f5'
    ctx.font = '700 ' + size + 'px ' + design.nameFamily
    ctx.textAlign = 'right'
    ctx.direction = 'rtl'
    ctx.fillText(
      'הלפיד · ' + this.frame.atlas.file,
      width - size,
      height - size * 0.65,
      width * 0.35,
    )
    ctx.fillStyle = '#bbcfdb'
    ctx.textAlign = 'left'
    ctx.direction = 'ltr'
    ctx.font = size * 0.76 + 'px Inter, sans-serif'
    ctx.fillText(
      'EOX · Copernicus 2016–17 · Mapzen · OCHA / HDX',
      size,
      height - size * 0.65,
      width * 0.56,
    )
    return canvas
  }
}
