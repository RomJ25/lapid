import { placeName, drawCallout, overlaps, clearOf, type Box } from './callouts'
import { type Atlas, type XY, atlasPalette } from '../atlas/boundaries'
import { Relief, clamp } from './relief.js'
import { design } from './style'
import { pixelSize, screenDensity, movingInkDensity } from './resolution.js'

export type Frame = { atlas: Atlas; selected: number }
export type Target = { index: number }
export type RenderSettings = {
  labels: boolean
  outlines: boolean
  opacity: number
  heightScale: number
  overhead: boolean
}
export const defaultSettings: RenderSettings = {
  labels: true,
  outlines: true,
  opacity: design.atlasOpacity,
  heightScale: 1,
  overhead: false,
}
export const none: Target = { index: -1 }
type Label = {
  anchor: XY
  title: string
  ink: string
  index: number
  score: number
}
export class Overlay {
  ctx: CanvasRenderingContext2D
  paths: Path2D[][] = []
  bounds: Box[] = []
  labels: (Box & { index: number })[] = []
  w = 0
  h = 0
  dpr = 1
  // Where the buttons, the title and the credits lie, in the same CSS pixels.
  controls: () => Box[] = () => []
  private blocked: Box[] = []
  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
  }
  project(map: Relief, scene: Frame, w: number, h: number, fast: boolean, density?: number) {
    this.w = w
    this.h = h
    const c = this.ctx,
      dpr = (this.dpr =
        density ??
        (fast
          ? movingInkDensity(w, h, map.movingQuality)
          : screenDensity(w, h, window.devicePixelRatio)))
    const [width, height] = pixelSize(w, h, dpr)
    if (c.canvas.width !== width || c.canvas.height !== height) {
      c.canvas.width = width
      c.canvas.height = height
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    // Only recompute projected outlines when the camera moves or the layer changes.
    this.bounds = []
    this.paths = scene.atlas.places.map((place) => {
      let x = Infinity,
        y = Infinity,
        right = -Infinity,
        bottom = -Infinity
      const pieces = place.polygons.map((poly) => {
        const path = new Path2D()
        for (const ring of poly) {
          let last: XY | undefined
          for (let j = 0; j < ring.length; j++) {
            const point = ring[j]
            // Follow variations in the surface between source vertices at high zoom.
            // This only refines the path projected for drawing and picking.
            if (last && !fast && !map.overhead && map.cam.scale * dpr > 0.7) {
              const previous = ring[j - 1]
              const u = point[0] - previous[0],
                v = point[1] - previous[1]
              const steps = Math.min(12, Math.ceil(Math.hypot(u, v) / 1.25))
              for (let k = 1; k < steps; k++) {
                const [sx, sy] = map.cam.surface([
                  previous[0] + (u * k) / steps,
                  previous[1] + (v * k) / steps,
                ])
                x = Math.min(x, sx)
                y = Math.min(y, sy)
                right = Math.max(right, sx)
                bottom = Math.max(bottom, sy)
                path.lineTo(sx, sy)
              }
            }
            const xy = map.cam.surface(point)
            x = Math.min(x, xy[0])
            y = Math.min(y, xy[1])
            right = Math.max(right, xy[0])
            bottom = Math.max(bottom, xy[1])
            if (last) {
              if (fast && Math.abs(xy[0] - last[0]) + Math.abs(xy[1] - last[1]) < 2.6) continue
              path.lineTo(...xy)
            } else path.moveTo(...xy)
            last = xy
          }
          path.closePath()
        }
        return path
      })
      this.bounds.push({ x, y, w: right - x, h: bottom - y })
      if (right < 0 || bottom < 0 || x > w || y > h) return []
      return pieces
    })
  }
  hit(map: Relief, x: number, y: number): Target {
    for (const b of this.labels)
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return { index: b.index }
    const index = map.hitTest(x, y, true)
    if (index < 0) return none
    // Back to front without depending on post-ES2022 array methods.
    for (let i = this.paths.length - 1; i >= 0; i--) {
      const ps = this.paths[i]
      const b = this.bounds[i]
      if (
        b &&
        x >= b.x &&
        x <= b.x + b.w &&
        y >= b.y &&
        y <= b.y + b.h &&
        ps.some((p) => this.ctx.isPointInPath(p, x * this.dpr, y * this.dpr, 'evenodd'))
      )
        return { index: i }
    }
    return none
  }
  draw(
    map: Relief,
    scene: Frame,
    focus: Target,
    settings: RenderSettings,
    fade: number,
    composite = false,
    touring = false,
  ) {
    const c = this.ctx,
      selected = scene.selected
    if (!composite) c.clearRect(0, 0, this.w, this.h)
    c.save()
    c.globalAlpha = fade
    this.labels = []
    // Hold the district washes and fine border lines during a tour. Only
    // the callouts withdraw, keeping labels from jumping between slots.
    const washFade = touring ? 0.66 + 0.34 * fade : fade
    if (washFade <= 0) {
      c.restore()
      return
    }
    // A saved image carries a caption along its lower edge and no buttons.
    this.blocked = composite ? [{ x: 0, y: this.h - 42, w: this.w, h: 42 }] : this.controls()
    const labels: Label[] = []
    {
      c.save()
      c.clip(map.rim)
      c.lineJoin = 'round'
      c.lineCap = 'round'
      // Separate tint, dark keyline and bright edge passes.
      for (let pass = 0; pass < 3; pass++) {
        this.paths.forEach((shapes, i) => {
          const on = selected === i || focus.index === i
          const ink = atlasPalette[i % atlasPalette.length]
          for (const p of shapes) {
            if (pass === 0) {
              c.globalAlpha =
                washFade * Math.min(0.8, settings.opacity * (on ? 1.1 : selected >= 0 ? 0.32 : 1))
              if (scene.atlas.places.length <= 60) {
                const center = map.cam.surface(scene.atlas.places[i].anchor)
                const b = this.bounds[i],
                  r = Math.max(1, Math.max(b.w, b.h) * 0.61)
                const wash = c.createRadialGradient(...center, 0, ...center, r)
                wash.addColorStop(0, ink + 'fe')
                wash.addColorStop(0.34, ink + 'dc')
                wash.addColorStop(0.72, ink + '97')
                wash.addColorStop(1, ink + '64')
                c.fillStyle = wash
              } else c.fillStyle = ink
              c.fill(p, 'evenodd')
            } else if (settings.outlines || on) {
              c.globalAlpha = washFade
              c.strokeStyle = pass === 1 ? design.darkStroke : on ? design.selected : design.stroke
              c.lineWidth = pass === 1 ? 2.5 : on ? 1.9 : 0.96
              c.stroke(p)
            }
          }
        })
      }
      c.restore()
      if (fade <= 0) {
        c.restore()
        return
      }
      scene.atlas.places.forEach((p, i) =>
        labels.push({
          anchor: map.cam.surface(p.anchor),
          index: i,
          score: p.size,
          title: p.name,
          ink: atlasPalette[i % atlasPalette.length],
        }),
      )
    }
    // Order the leader lines along the actual layer's longest dimension.
    const byAxis = [...labels].sort((a, b) => a.anchor[1] - b.anchor[1])
    const anchors = byAxis.map((item) => item.anchor)
    const order = new Map(byAxis.map((p, i) => [p.index, i]))
    const overview =
      labels.length <= 7 && this.w >= 300 && this.h >= 285 && map.zoom < 1.65 && selected < 0
    const rank = (l: Label) =>
      l.index === focus.index ? 2e10 : l.index === selected ? 1e10 : l.score
    // Hover should never rearrange the callouts under the pointer.
    if (!overview) labels.sort((a, b) => rank(b) - rank(a))
    for (const item of labels) {
      const hot = item.index === focus.index || item.index === selected
      if (!settings.labels && !hot) continue
      this.label(
        item,
        hot,
        overview || item.index === selected,
        anchors,
        order.get(item.index)!,
        map,
      )
    }
    if (
      settings.labels &&
      !map.overhead &&
      this.w >= 725 &&
      this.h >= 430 &&
      selected < 0 &&
      map.zoom < 1.35
    )
      this.seaName(map)
    c.restore()
  }
  private seaName(map: Relief) {
    // Rotate the type with the coastline, but never rotate it upside down.
    const c = this.ctx
    const a = map.cam.surface([175, 1970], true),
      b = map.cam.surface([1761, 142], true)
    const raw = Math.atan2(b[1] - a[1], b[0] - a[0])
    const angle = Math.atan(Math.tan(raw))
    const size = clamp(this.w * 0.015, 14, 20)
    for (const [u, v] of [
      [-25, 1050],
      [-100, 840],
      [40, 1140],
      [215, 665],
      [175, 550],
      [405, 460],
      [90, 895],
      [450, 315],
      [640, 410],
    ]) {
      const [x, y] = map.cam.surface([u, v], true)
      const width = 5.3 * size,
        height = 1.6 * size + Math.abs(Math.sin(angle)) * 3 * size
      const bb = { x: x - width, y: y - height, w: 2 * width, h: 2 * height }
      if (
        bb.x < 14 ||
        x + width > this.w - 22 ||
        bb.y < 66 ||
        y + height > this.h - 109 ||
        this.labels.some((l) => overlaps(l, bb))
      )
        continue
      c.save()
      c.translate(x, y)
      c.rotate(angle)
      c.textBaseline = 'middle'
      c.textAlign = 'center'
      c.direction = 'rtl'
      c.font = '400 ' + size + 'px ' + design.nameFamily
      c.fillStyle = '#aadce5b8'
      const text = 'הים התיכון'
      const edge = c.measureText(text).width / 2 + 12
      c.fillText(text, 0, 0)
      for (const side of [-1, 1]) {
        const grad = c.createLinearGradient(edge * side, 0, (edge + 38) * side, 0)
        grad.addColorStop(0, '#aadce57d')
        grad.addColorStop(1, '#aadce500')
        c.fillStyle = grad
        c.fillRect(edge * side, 0, 38 * side, 0.9)
      }
      c.restore()
      break
    }
  }
  label(
    label: Label,
    hot: boolean,
    overview: boolean,
    anchors: XY[],
    position: number,
    map: Relief,
  ) {
    const [ax, ay] = label.anchor,
      c = this.ctx,
      narrow = this.w < design.mobile
    if (ax < 0 || ay < 0 || ax > this.w || ay > this.h) return
    const size = overview
      ? clamp(Math.round(this.w * 0.018), narrow ? 14 : 16, 22)
      : narrow
        ? 13
        : 15
    const font = '700 ' + size + 'px ' + design.nameFamily
    c.font = font
    let title = label.title
    if (c.measureText(title).width > 165) {
      while (title.length > 1 && c.measureText(title + '…').width > 165) title = title.slice(0, -1)
      title += '…'
    }
    const tw = c.measureText(title).width
    if (overview) {
      const slot = placeName(
        this.w,
        this.h,
        label.anchor,
        anchors,
        position,
        Math.ceil(tw) + 16,
        narrow ? 30 : 38,
        this.labels,
        (x, y) => map.hitTest(x, y),
        this.blocked,
      )
      if (slot) {
        this.labels.push({ ...slot, index: label.index })
        drawCallout(c, slot, label.anchor, title, label.ink, hot, narrow)
        return
      }
    }
    const w = Math.ceil(tw + 35),
      h = narrow ? 31 : 35
    const dy = h + 14,
      dx = w / 2 + 18
    const trials = [
      [0, 0],
      [0, -dy],
      [0, dy],
      [dx, 0],
      [-dx, 0],
    ]
    let slot: Box | undefined
    for (const [x, y] of trials) {
      const spot = {
        x: clamp(ax + x - w / 2, 6, this.w - w - 6),
        y: clamp(ay + y - h / 2, 8, this.h - h - 8),
        w,
        h,
      }
      const b = clearOf(spot, this.blocked, this.w)
      if (!b || this.labels.some((o) => overlaps(b, o))) continue
      slot = b
      break
    }
    if (!slot) return
    this.labels.push({ ...slot, index: label.index })
    const { x, y } = slot
    c.save()
    if (ax < x || ay < y || ax > x + w || ay > y + h) {
      c.beginPath()
      c.moveTo(ax, ay)
      const mx = x + w / 2,
        my = y + h / 2
      c.lineTo(mx, my)
      c.strokeStyle = '#09222c92'
      c.lineWidth = 2.7
      c.stroke()
      c.lineWidth = 1.05
      c.strokeStyle = '#f7fffcec'
      c.stroke()
      c.fillStyle = label.ink
      c.strokeStyle = '#f3f5eb'
      c.lineWidth = 1.65
      c.beginPath()
      c.arc(ax, ay, 3, 0, Math.PI * 2)
      c.fill()
      c.stroke()
    }
    c.shadowColor = '#020d16a6'
    c.shadowBlur = 9
    c.shadowOffsetY = 3
    const bg = c.createLinearGradient(x, y, x + w * 0.25, y + h)
    bg.addColorStop(0, hot ? '#fffaf0' : '#203841f7')
    bg.addColorStop(1, hot ? '#dfefea' : '#0a1923f7')
    c.fillStyle = bg
    c.beginPath()
    c.roundRect(x, y, w, h, 9)
    c.fill()
    c.shadowBlur = 0
    c.shadowOffsetY = 0
    c.strokeStyle = hot ? '#f8ddaa' : '#deedee52'
    c.lineWidth = 1
    c.stroke()
    c.textBaseline = 'middle'
    c.font = font
    c.textAlign = 'right'
    c.direction = 'rtl'
    c.fillStyle = hot ? '#10252d' : '#f6fbf8'
    c.fillText(title, x + w - 11, y + h / 2 + 0.8)
    c.beginPath()
    c.arc(x + 12, y + h / 2, 4, 0, Math.PI * 2)
    c.fillStyle = label.ink
    c.fill()
    c.strokeStyle = hot ? '#10212c66' : '#ffffff4a'
    c.stroke()
    c.restore()
  }
}
