import type { XY } from '../atlas/boundaries'
import { clamp } from './relief.js'

export type Box = { x: number; y: number; w: number; h: number }
export type Slot = Box & { index: number }
export const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w + 7 && a.x + a.w + 7 > b.x && a.y < b.y + b.h + 5 && a.y + a.h + 5 > b.y
type Waterline = (x: number, y: number) => number

// Labels stay outside the terrain where space allows. Try both sides of the
// projected long axis. The caller measures the controls that lie on the map,
// so a label never hides under a toolbar that moved or turned with the screen.
export function placeName(
  width: number,
  height: number,
  anchor: XY,
  anchors: XY[],
  rank: number,
  w: number,
  h: number,
  others: Slot[],
  surface: Waterline,
  controls: readonly Box[],
) {
  const mobile = width < 610
  const [ax, ay] = anchor
  const first = anchors[0],
    last = anchors.at(-1)!
  const vx = last[0] - first[0],
    vy = last[1] - first[1]
  const len = Math.hypot(vx, vy)
  const normal: XY = len ? [-vy / len, vx / len] : [-0.67, -0.75]
  const range = clamp(Math.min(width * 0.188, height * 0.292), 82, 242)
  const margin = mobile ? 9 : 23
  const side = rank % 2 === 0 ? 1 : -1
  const elbow = mobile ? 15 : 32
  let best: Box | undefined,
    price = Infinity
  for (const sign of [side, -side]) {
    const nx = normal[0] * sign,
      ny = normal[1] * sign
    for (const angle of [0, -0.39, 0.39, -0.76, 0.76, -1.14, 1.14, -1.55, 1.55]) {
      const u = nx * Math.cos(angle) - ny * Math.sin(angle)
      const v = nx * Math.sin(angle) + ny * Math.cos(angle)
      const direction = u > 0 ? 1 : -1
      for (const radius of [1, 0.78, 1.26, 0.54, 1.64, 2.05]) {
        const x = clamp(
          ax + u * range * radius + direction * (elbow + w / 2) - w / 2,
          margin,
          width - margin - w,
        )
        const y = clamp(
          ay + v * range * radius - h / 2,
          mobile ? 12 : clamp(height * 0.047, 16, 48),
          height - h - 25,
        )
        const box = { x, y, w, h }
        if (others.some((o) => overlaps(o, box)) || controls.some((o) => overlaps(o, box))) continue
        const dx = x + w / 2 - ax,
          dy = y + h / 2 - ay
        if (Math.abs(dx) < w / 2 + 10 && Math.abs(dy) < h + 0.2 * range) continue
        const distance = Math.hypot(Math.max(0, Math.abs(dx) - w / 2 - elbow), dy)
        const alignment = (dx * nx + dy * ny) / (Math.hypot(dx, dy) || 1)
        let cost = 12 * Math.abs(distance / range - 1) + Math.abs(angle) * 3 + (1 - alignment) * 9
        cost += sign === side ? 0 : 17
        cost += Math.abs(dx) < w / 2 + elbow + 8 ? 18 : 0
        if (distance < 0.36 * range) cost += 19
        if (cost >= price) continue
        for (const fy of [-4, h / 2, h + 4]) {
          for (const fx of [-5, w * 0.28, w * 0.68, w + 5]) {
            if (surface(x + fx, y + fy) >= 0) cost += 9
          }
        }
        for (const [u, v] of anchors) {
          if (u > x - 14 && u < x + w + 14 && v > y - 13 && v < y + h + 13) cost += 70
        }
        if (cost < price) {
          price = cost
          best = box
        }
      }
    }
  }
  return best
}

// A close-up label moves sideways, clear of any control it would lie under.
export function clearOf(box: Box, controls: readonly Box[], width: number): Box | undefined {
  const hit = controls.find((o) => overlaps(box, o))
  if (!hit) return box
  const x = hit.x + hit.w / 2 < width / 2 ? hit.x + hit.w + 8 : hit.x - box.w - 8
  const moved = { ...box, x }
  if (x < 6 || x + box.w > width - 6 || controls.some((o) => overlaps(moved, o))) return
  return moved
}

export function drawCallout(
  c: CanvasRenderingContext2D,
  box: Box,
  anchor: XY,
  title: string,
  ink: string,
  hot: boolean,
  compact: boolean,
) {
  const { x, y, w, h } = box
  const [ax, ay] = anchor
  const dir = x + w / 2 > ax ? 1 : -1
  const tx = dir === 1 ? x - 1 : x + w + 1,
    ty = y + h / 2
  const reach = Math.max(0, dir * (tx - ax) - 5)
  const kink = tx - dir * Math.min(compact ? 15 : 36, reach * 0.36)
  const size = compact ? 3.3 : 4
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(ax, ay)
  c.lineTo(kink, ty)
  c.lineTo(tx, ty)
  c.strokeStyle = '#04151988'
  c.lineWidth = 2.65
  c.stroke()
  c.lineWidth = hot ? 1.7 : 1.05
  c.strokeStyle = hot ? '#ffefcb' : '#d2e6efdc'
  c.stroke()
  // A small enamel pin and a coloured terminal visually tie the two ends.
  const dot = (x: number, y: number, r: number, fill: string, edge?: string, l = 1) => {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
    if (edge) {
      c.strokeStyle = edge
      c.lineWidth = l
      c.stroke()
    }
  }
  if (hot) dot(ax, ay, size + 9, ink + '51', '#ffffffe6')
  dot(ax, ay, size + 4.4, '#0c283985')
  dot(ax, ay, size + 2, '#0b2232', '#f1fbff', 1.45)
  dot(ax, ay, size - 0.85, ink)
  dot(tx, ty, compact ? 2.4 : 3.1, ink, '#081a2a96')
  c.direction = 'rtl'
  c.textBaseline = 'middle'
  c.textAlign = dir === 1 ? 'left' : 'right'
  const xx = dir === 1 ? x + 8 : x + w - 8
  c.shadowColor = '#020c17e8'
  c.shadowBlur = 6
  c.shadowOffsetY = 2
  c.lineWidth = 2.6
  c.strokeStyle = '#07162398'
  c.strokeText(title, xx, ty + 0.7)
  c.fillStyle = hot ? '#ffe6b8' : '#f1f8fb'
  c.fillText(title, xx, ty + 0.7)
  c.restore()
}
