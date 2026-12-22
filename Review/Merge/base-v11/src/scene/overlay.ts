import { type Atlas, type XY, atlasPalette } from '../atlas/boundaries'
import { Relief, clamp } from './relief.js'
import { design } from './style'

export type Frame = { atlas: Atlas; selected: number }
export type Target = { index: number }
export type RenderSettings = { labels: boolean; outlines: boolean; opacity: number }
export const defaultSettings: RenderSettings = {
  labels: true,
  outlines: true,
  opacity: design.atlasOpacity,
}
export const none: Target = { index: -1 }
type Label = {
  anchor: XY
  title: string
  ink: string
  index: number
  score: number
}
type Box = { x: number; y: number; w: number; h: number }
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w + 6 && a.x + a.w + 6 > b.x && a.y < b.y + b.h + 4 && a.y + a.h + 4 > b.y
export class Overlay {
  ctx: CanvasRenderingContext2D
  paths: Path2D[][] = []
  bounds: Box[] = []
  labels: (Box & { index: number })[] = []
  w = 0
  h = 0
  dpr = 1
  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
  }
  project(map: Relief, scene: Frame, w: number, h: number, fast: boolean) {
    this.w = w
    this.h = h
    const c = this.ctx,
      dpr = (this.dpr = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1), 2800 / w))
    if (c.canvas.width !== Math.ceil(w * dpr) || c.canvas.height !== Math.ceil(h * dpr)) {
      c.canvas.width = Math.ceil(w * dpr)
      c.canvas.height = Math.ceil(h * dpr)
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
          for (const point of ring) {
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
    const index = map.hitTest(x, y)
    if (index < 0) return none
    const hit = this.paths.findLastIndex((ps, i) => {
      const b = this.bounds[i]
      return (
        b &&
        x >= b.x &&
        x <= b.x + b.w &&
        y >= b.y &&
        y <= b.y + b.h &&
        ps.some((p) => this.ctx.isPointInPath(p, x * this.dpr, y * this.dpr, 'evenodd'))
      )
    })
    return { index: hit }
  }
  draw(map: Relief, scene: Frame, focus: Target, settings: RenderSettings, fade: number) {
    const c = this.ctx,
      selected = scene.selected
    c.clearRect(0, 0, this.w, this.h)
    c.save()
    c.globalAlpha = fade
    this.labels = []
    const labels: Label[] = []
    {
      c.save()
      c.clip(map.rim)
      c.lineJoin = 'round'
      c.lineCap = 'round'
      // Two passes keep the thin light edge consistent along shared boundaries.
      for (let pass = 0; pass < 3; pass++) {
        this.paths.forEach((shapes, i) => {
          const on = selected === i || focus.index === i
          const ink = atlasPalette[i % atlasPalette.length]
          for (const p of shapes) {
            if (pass === 0) {
              c.globalAlpha =
                fade * Math.min(0.8, settings.opacity * (on ? 1.6 : selected >= 0 ? 0.55 : 1))
              c.fillStyle = ink
              c.fill(p, 'evenodd')
            } else if (settings.outlines || on) {
              c.globalAlpha = fade
              c.strokeStyle = pass === 1 ? design.darkStroke : on ? design.selected : design.stroke
              c.lineWidth = pass === 1 ? 3.1 : on ? 2.3 : 1.14
              c.stroke(p)
            }
          }
        })
      }
      c.restore()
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
    const overview = labels.length > 1 && labels.length <= 7 && selected < 0 && map.zoom < 1.5
    const rank = (l: Label) =>
      l.index === focus.index ? 2e10 : l.index === selected ? 1e10 : l.score
    labels.sort((a, b) => rank(b) - rank(a))
    for (const item of labels) {
      const hot = item.index === focus.index || item.index === selected
      if (!settings.labels && !hot) continue
      this.label(item, hot, overview, anchors, order.get(item.index)!)
    }
    c.restore()
  }
  label(label: Label, hot: boolean, overview: boolean, anchors: XY[], position: number) {
    const [ax, ay] = label.anchor,
      c = this.ctx,
      narrow = this.w < design.mobile
    if (ax < 0 || ay < 0 || ax > this.w || ay > this.h) return
    const compact = overview && narrow && this.h >= 315 && this.w >= 318
    const floating = overview && !narrow && this.h > 420
    const size = (narrow ? 13 : floating ? 16 : 15) + (hot ? 1 : 0)
    const font = '700 ' + size + 'px ' + design.nameFamily
    c.font = font
    let title = label.title
    if (c.measureText(title).width > 165) {
      while (title.length > 1 && c.measureText(title + '…').width > 165) title = title.slice(0, -1)
      title += '…'
    }
    const tw = c.measureText(title).width
    const w = Math.ceil(tw + (floating ? 45 : 35)),
      h = narrow ? 31 : floating ? 42 : 35
    const dy = h + 14,
      dx = w / 2 + 18
    const trials = !overview
      ? [
          [0, 0],
          [0, -dy],
          [0, dy],
          [dx, 0],
          [-dx, 0],
        ]
      : [
          [0, -22],
          [0, 19],
          [dx, -12],
          [-dx, 9],
          [0, 0],
          [0, -dy],
          [0, dy],
        ]
    // Place overview text on alternating sides of the long axis. The
    // camera, screen and other labels can all change independently.
    if (floating || compact) {
      const a = anchors[0],
        b = anchors.at(-1)!
      const u = a[0] - b[0],
        v = a[1] - b[1],
        l = Math.hypot(u, v) || 1
      const side = position % 2 === 0 ? 1 : -1
      const dir = compact
        ? -side * clamp(Math.min(this.w * 0.305, this.h * 0.265), 88, 136)
        : side * clamp(Math.min(this.w * 0.135, this.h * 0.17), 72, 150)
      const X = (-v * dir) / l,
        Y = (u * dir) / l
      if (compact) {
        trials.unshift([X, Y * 0.7], [X * 1.15, Y * 0.44], [X * 0.86, Y * 0.62], [-X, -Y * 0.68])
        if (position === anchors.length - 1) trials.unshift([-X, -Y * 0.6], [-X, -Y * 0.41])
      } else trials.unshift([X, Y], [X * 0.65, Y * 0.65], [-X * 0.84, -Y * 0.84])
    }
    let slot: Box | undefined
    for (const [x, y] of trials) {
      const b = {
        x: clamp(ax + x - w / 2, 6, this.w - w - 6),
        y: clamp(ay + y - h / 2, 8, this.h - h - 8),
        w,
        h,
      }
      if (compact) {
        if (b.y < 52 && b.x < 146) b.x = Math.min(146, this.w - w - 6)
        if (b.x < 55 && b.y + h > this.h - 218) b.x = 55
        if (b.y + h > this.h - 79 && b.x + b.w > this.w - 166) continue
      }
      if (floating && b.y + b.h > this.h - 93 && (b.x < 275 || b.x + b.w > this.w - 260)) continue
      if (this.labels.some((o) => overlaps(b, o))) continue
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
      if (floating) {
        c.beginPath()
        c.arc(ax, ay, hot ? 11 : 8, 0, Math.PI * 2)
        c.fillStyle = '#10212b79'
        c.fill()
        c.strokeStyle = '#e5f5ff85'
        c.stroke()
      }
      c.fillStyle = floating || compact ? label.ink : '#132b33'
      c.strokeStyle = '#f3f5eb'
      c.lineWidth = 1.65
      c.beginPath()
      c.arc(ax, ay, floating ? 4.2 : 3, 0, Math.PI * 2)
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
    c.roundRect(x, y, w, h, floating ? 12 : 9)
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
    c.fillText(title, x + w - (floating ? 15 : 11), y + h / 2 + 0.8)
    c.beginPath()
    c.arc(x + (floating ? 16 : 12), y + h / 2, 4, 0, Math.PI * 2)
    c.fillStyle = label.ink
    c.fill()
    c.strokeStyle = hot ? '#10212c66' : '#ffffff4a'
    c.stroke()
    c.restore()
  }
}
