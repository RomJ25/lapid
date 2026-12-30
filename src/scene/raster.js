import { edgeLight, edgeTones } from './materials.js'
import { topology } from './topology.js'
// Avoid repeated global lookups inside the sampling loops.
const { min, max, ceil } = Math
export const lerp = (a, b, t) => a + (b - a) * t
const W = topology.W / 2,
  H = topology.H / 2

// Keep the native Terrarium RGB channels. Heights are signed metres with
// a 1/256 m storage increment, independent of the accuracy of the survey.
export function decodeElevation(data) {
  const out = new Float32Array(data.length / 4)
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    if (data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 0) continue
    out[j] = (data[i] - 128) * 256 + data[i + 1] + data[i + 2] / 256
  }
  return out
}

// The tile projection uses pixel edges. Elevation centres are at 1,3,5,...
// on the 2x photo grid. Photo centres are at 0.5,1.5,2.5,...
export function elevationAt(grid, x, y) {
  const u = max(0, min(W - 1, (x - 1) * 0.5)),
    v = max(0, min(H - 1, (y - 1) * 0.5))
  const ix = min(W - 2, u | 0),
    iy = min(H - 2, v | 0)
  const i = iy * W + ix,
    fx = u - ix,
    fy = v - iy
  const a = grid[i] + (grid[i + 1] - grid[i]) * fx
  const b = grid[i + W] + (grid[i + W + 1] - grid[i + W]) * fx
  return a + (b - a) * fy
}

// Intersect vertical pixel centres with the exact projected polygon, before
// elevation. A column may have several disjoint intervals at a concave coast.
// The half-open edge rule counts a shared vertex just once.
export function coastColumns(ring, surface, density, left, width, top) {
  const columns = Array.from({ length: width }, () => [])
  let [x, y] = surface(ring[ring.length - 1], true)
  x = x * density - left - 0.5
  y = y * density - top
  for (const pt of ring) {
    const next = surface(pt, true)
    const u = next[0] * density - left - 0.5,
      v = next[1] * density - top
    const from = max(0, ceil(min(x, u)))
    const to = min(width, ceil(max(x, u)))
    if (from < to) {
      const slope = (v - y) / (u - x)
      for (let i = from; i < to; i++) columns[i].push(y + (i - x) * slope)
    }
    x = u
    y = v
  }
  for (const list of columns) if (list.length > 1) list.sort((a, b) => a - b)
  return columns
}

// A projection interval is solved at every output pixel centre. Its
// position in the texture is interpolated continuously even on steep slopes.
// Draw from back to front so nearer ground occludes farther slopes.
export function paintTerrain(cam, raster, frame, fast) {
  const { co, si, tilt, dz, dx, dy, scale, cx, cy, bed, exag, lens, surface } = cam
  const { l, t, bw, bh, dpr, ids, data } = frame
  const q = dpr * scale,
    px = dpr * dx,
    py = dpr * dy
  const { height, natural, half, quarter } = raster
  const intervals = coastColumns(topology.perimeter, surface, dpr, l, bw, t)
  const step = fast ? 1.25 : min(0.95, max(0.42, q * 1.05))
  const maxY = bh + q * dz * (bed + exag * 160) * 1.65 + 3
  for (let i = 0; i < bw; i++) {
    const cuts = intervals[i]
    if (cuts.length < 2) continue
    const horiz = (l + i + 0.5 - px) / q
    for (let seg = 0; seg + 1 < cuts.length; seg += 2) {
      const start = max(0, cuts[seg])
      const end = min(maxY, cuts[seg + 1])
      if (start >= end) continue
      let lastX = 0,
        lastY = 0,
        lastRow = 0
      // Each sampling step is in projected ground pixels. The perspective
      // divisor recovers the local metres and scale at this particular row.
      const n = max(1, ceil((end - start) / step))
      const delta = (end - start) / n
      for (let k = 0; k <= n; k++) {
        const j = start + delta * k
        const ground = (j + t - py) / q
        const m = tilt + ground * lens
        const v = ground / m,
          u = (horiz * tilt) / m
        const x = cx + u * co + v * si,
          y = cy - u * si + v * co
        const scaleHere = (q * m) / tilt
        const row = dz === 0 ? j : j - scaleHere * dz * (bed + exag * elevationAt(height, x, y))
        if (k && row > lastRow) {
          const lo = max(0, ceil(lastRow - 0.5))
          const hi = min(bh, ceil(row - 0.5))
          if (lo < hi) {
            // Use locally appropriate prefiltered textures for minification.
            const lod = scaleHere * (fast ? 0.85 : 1)
            const div = fast
              ? lod < 0.235
                ? 4
                : lod < 0.49
                  ? 2
                  : 1
              : lod < 0.19
                ? 4
                : lod < 0.4
                  ? 2
                  : 1
            // Cross-fade filters over a short interval to avoid a horizontal seam.
            const blend = fast
              ? 0
              : div === 1
                ? max(0, (0.58 - lod) / 0.18)
                : div === 2
                  ? max(0, (0.28 - lod) / 0.09)
                  : 0
            const texture = div === 1 ? natural : div === 2 ? half : quarter
            const stride = topology.W / div
            const inv = 1 / (row - lastRow)
            for (let p = lo; p < hi; p++) {
              const f = (p + 0.5 - lastRow) * inv
              const tx = (lastX + f * (x - lastX)) / div - 0.5
              const ty = (lastY + f * (y - lastY)) / div - 0.5
              const idx = p * bw + i
              const fine = samplePhoto(texture, stride, tx, ty)
              if (blend > 0) {
                const coarse = samplePhoto(
                  div === 1 ? half : quarter,
                  stride / 2,
                  tx * 0.5 - 0.25,
                  ty * 0.5 - 0.25,
                )
                data[idx] =
                  0xff000000 |
                  (lerp(fine & 255, coarse & 255, blend) | 0) |
                  ((lerp((fine >>> 8) & 255, (coarse >>> 8) & 255, blend) | 0) << 8) |
                  ((lerp((fine >>> 16) & 255, (coarse >>> 16) & 255, blend) | 0) << 16)
              } else data[idx] = fine
              ids[idx] = 1
            }
          }
        }
        lastX = x
        lastY = y
        lastRow = row
      }
      if (end < cuts[seg + 1] || lastRow >= bh || end <= lastRow) continue
      // The face starts at the exact coastline. It never substitutes for
      // a selectable district on the surface.
      const face = edgeLight(raster.land, (lastY | 0) * topology.W + (lastX | 0))
      const phase =
        0.91 * Math.sin(lastX * 0.022 + lastY * 0.019) +
        0.48 * Math.sin(lastY * 0.075 - lastX * 0.03)
      const inv = 1 / (end - lastRow)
      const finish = min(bh, ceil(end - 0.5))
      for (let p = max(0, ceil(lastRow - 0.5)); p < finish; p++) {
        const f = (p + 0.5 - lastRow) * inv
        const layer = f * 37 + phase
        const level = fast
          ? face
          : face + Math.sin(layer) * 2.8 + Math.cos(layer * 2.79 + phase) * 1.9
        const idx = p * bw + i
        data[idx] = edgeTones[((level | 0) << 8) + ((f * 255) | 0)]
        ids[idx] = 2
      }
    }
  }
}

function samplePhoto(p, stride, x, y) {
  const left = x | 0,
    top = y | 0,
    u = x - left,
    v = y - top,
    a = top * stride + left
  const tl = p[a],
    tr = p[a + 1],
    bl = p[a + stride],
    br = p[a + stride + 1]
  const red = lerp(lerp(tl & 255, tr & 255, u), lerp(bl & 255, br & 255, u), v)
  const green = lerp(
    lerp((tl >> 8) & 255, (tr >> 8) & 255, u),
    lerp((bl >> 8) & 255, (br >> 8) & 255, u),
    v,
  )
  const blue = lerp(
    lerp((tl >> 16) & 255, (tr >> 16) & 255, u),
    lerp((bl >> 16) & 255, (br >> 16) & 255, u),
    v,
  )
  return 0xff000000 | (blue << 16) | (green << 8) | red
}
