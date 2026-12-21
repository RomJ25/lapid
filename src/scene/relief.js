import { topology } from './topology.js'
/* Two-point perspective. The depth and region ID buffers use the same height samples as the visible terrain. */
const clamp = (x, l, h) => Math.max(l, Math.min(h, x))
const lerp = (a, b, t) => a + (b - a) * t
const { W: TW, H: TH, perimeter: coast } = topology
const worldStep = (ring) => {
  const a = []
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1],
      [u, v] = ring[i],
      n = Math.ceil(Math.hypot(x - u, y - v) / 3)
    for (let j = 0; j < n; j++) a.push([lerp(x, u, j / n), lerp(y, v, j / n)])
  }
  return a
}
const outer = worldStep(coast)
let rasters = null
async function readRasters(asset) {
  const result = {}
  const c = document.createElement('canvas'),
    ctx = c.getContext('2d', { willReadFrequently: true })
  const imgs = await Promise.all(
    ['relief.png', 'surface.jpg', 'regions.png', 'coast.jpg'].map(async (url) => {
      const img = new Image()
      img.src = asset(url)
      await img.decode()
      return img
    }),
  )
  imgs.forEach((img, index) => {
    let w = (c.width = img.width),
      h = (c.height = img.height)
    ctx.drawImage(img, 0, 0)
    const arr = ctx.getImageData(0, 0, w, h).data,
      n = w * h
    if (index === 3) {
      result.far = new Uint32Array(arr.buffer)
      return
    }
    if (index === 1) {
      result.natural = new Uint32Array(arr.buffer)
    } else {
      const raw = new Uint8Array(n)
      if (!index) {
        for (let i = 0; i < n; i++) raw[i] = arr[i * 4]
        result.height = raw
      } else {
        for (let i = 0; i < n; i++) raw[i] = arr[i * 4] ? 1 : 0
        result.land = raw
      }
    }
  })
  c.width = c.height = 1
  return result
}

class Relief {
  constructor(canvas) {
    this.canvas = canvas
    this.pitch = 0.717
    this.rotation = 0
    this.zoom = 1
    this.shift = [0, 0]
    this.movingQuality = 1
    this.ready = false
  }
  async load(asset) {
    // Only immutable base rasters are shared. Selection, colors, hit maps
    // and the input file always belong to the individual view.
    if (!rasters)
      rasters = readRasters(asset).catch((error) => {
        rasters = null
        throw error
      })
    Object.assign(this, await rasters)
    this.ready = true
  }
  camera(w, h) {
    const ratio = w / h,
      narrow = w < 560
    const rot = clamp(0.238 + (ratio - 1.43) * 0.57, -0.42, 0.65) + this.rotation
    const co = Math.cos(rot),
      si = Math.sin(rot),
      tilt = clamp(this.pitch - 0.06 + (narrow ? 0.16 : 0), 0.32, 0.986)
    const dz = Math.sqrt(1 - tilt * tilt),
      lens = dz / 4640,
      cx = 1125,
      cy = 1370,
      bed = 41,
      exag = 0.298
    let x1 = 1e8,
      x2 = -1e8,
      y1 = 1e8,
      y2 = -1e8
    for (let [x, y] of coast) {
      let u = (x - cx) * co - (y - cy) * si,
        v = (y - cy) * co + (x - cx) * si,
        m = 1 / (1 - v * lens)
      x1 = Math.min(u * m, x1)
      x2 = Math.max(u * m, x2)
      y1 = Math.min((v * tilt - dz * (bed + 30)) * m, y1)
      y2 = Math.max(v * tilt * m, y2)
    }
    const padding = narrow ? Math.min(67, 0.128 * h) : Math.min(76, 0.093 * h)
    const scale =
      Math.min(
        ((narrow ? 0.795 : clamp(0.87 + (1.46 - ratio) * 0.018, 0.81, 0.89)) * w) / (x2 - x1),
        (h - 2 * padding) / (y2 - y1),
      ) * this.zoom
    const dx = w * 0.5 - (x2 + x1) * 0.5 * scale + this.shift[0],
      dy = h * (narrow ? 0.473 : 0.48) - (y2 + y1) * 0.5 * scale + this.shift[1]
    const surface = ([x, y], base = false) => {
      let u = (x - cx) * co - (y - cy) * si,
        v = (y - cy) * co + (x - cx) * si,
        m = scale / (1 - v * lens)
      let z = base
        ? 0
        : bed +
          (this.height[
            Math.max(0, Math.min(TH - 1, y | 0)) * TW + Math.max(0, Math.min(TW - 1, x | 0))
          ] || 0) *
            exag
      return [dx + u * m, dy + (v * tilt - z * dz) * m]
    }
    return {
      w,
      h,
      co,
      si,
      rot,
      tilt,
      dz,
      dx,
      dy,
      scale,
      cx,
      cy,
      bed,
      exag,
      lens,
      x1,
      x2,
      y1,
      y2,
      surface,
      depth: scale * bed * dz,
    }
  }
  render(w, h, fast = false) {
    if (!this.ready || w < 2 || h < 2) return
    const cam = (this.cam = this.camera(w, h)),
      { co, si, tilt, dz, dx, dy, scale, cx, cy, bed, exag, lens, x1, x2, y1, y2, surface, depth } =
        cam
    const dpr = fast
      ? Math.min(1.2, 920 / w, 730 / h) * (this.movingQuality ?? 1)
      : Math.min(2, Math.max(1.65, window.devicePixelRatio || 1), 2700 / w, 1950 / h)
    const can = this.canvas,
      c = can.getContext('2d'),
      W = Math.ceil(w * dpr),
      H = Math.ceil(h * dpr)
    if (can.width !== W || can.height !== H) {
      can.width = W
      can.height = H
    } else {
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, W, H)
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    const path = (pts, base = false, i = -1) => {
      let p = new Path2D()
      for (let pt of pts) {
        let [x, y] = surface(pt, base, i)
        p.lineTo(x, y)
      }
      p.closePath()
      return p
    }
    const rim = path(fast ? coast : outer),
      base = path(coast, true)
    this.rim = rim
    const stroke = (p, col, l, blur = 0, sc = col) => {
      c.lineJoin = 'round'
      c.strokeStyle = col
      c.lineWidth = l
      c.shadowColor = sc
      c.shadowBlur = blur * dpr
      c.stroke(p)
      c.shadowBlur = 0
    }
    // Sun at upper left. Diffuse occlusion and a tight contact shadow on the ground.
    c.save()
    if (!fast) {
      c.translate(depth * 0.62, depth * 0.6)
      c.shadowColor = '#020813bb'
      c.shadowBlur = depth * dpr * 1.8
      c.fillStyle = '#070e12ab'
      c.fill(base)
      c.translate(-depth * 0.55, -depth * 0.48)
      c.shadowColor = '#01090ded'
      c.shadowBlur = 6 * dpr
      c.fill(base)
    } else {
      c.translate(2, 4)
      c.fillStyle = '#040c1390'
      c.fill(base)
    }
    c.restore()
    const q = dpr * scale,
      px = dpr * dx,
      py = dpr * dy
    const l = Math.max(0, Math.floor(px + x1 * q) - 3),
      right = Math.min(W, Math.ceil(px + x2 * q) + 3),
      t = Math.max(0, Math.floor(py + (y1 - dz * 140) * q) - 2),
      bottom = Math.min(H, Math.ceil(py + y2 * q) + 3)
    const bw = right - l,
      bh = bottom - t
    if (bw <= 0 || bh <= 0) {
      this.hit = null
      return
    }
    // Reuse the scan buffers on color and pan changes. The terrain has
    // transparent pixels so clear the old footprint before drawing a new one.
    const reuse = this.pixels?.width === bw && this.pixels?.height === bh
    const img = reuse ? this.pixels : (this.pixels = c.createImageData(bw, bh))
    const data = new Uint32Array(img.data.buffer)
    if (reuse) data.fill(0)
    const ids = this.hit?.ids.length === bw * bh ? this.hit.ids.fill(0) : new Uint8Array(bw * bh)
    this.hit = { l, t, bw, bh, ids, dpr }
    const { height, land, natural } = this
    const step = fast ? 1 : Math.min(0.84, Math.max(0.45, q * 0.75))
    let prev = new Int32Array(bw),
      was = new Uint8Array(bw),
      grain = new Float32Array(bw)
    for (let i = 0; i < bw; i++)
      grain[i] =
        Math.sin(i * 0.179) * 0.058 + Math.cos(i * 0.63) * 0.049 + Math.sin(i * 3.921) * 0.043
    const first = Math.max(t, py + (y1 - 5) * q) - t,
      end = Math.min(py + y2 * q + 4, H + q * dz * (bed + exag * 255) * 1.45) - t
    // Scan the ground plane from back to front. Each row has its own vanishing scale.
    for (let j = first; j <= end + step; j += step) {
      const screenV = (j + t - py) / q,
        m = tilt + screenV * lens
      if (m <= 0) continue
      const v = screenV / m,
        inc = m === 0 ? 0 : tilt / (q * m),
        u = (l + 0.5 - px) * inc
      let x = cx + u * co + v * si,
        y = cy - u * si + v * co
      const z = (q * dz * m) / tilt,
        xstep = inc * co,
        ystep = -inc * si
      for (let i = 0; i < bw; i++, x += xstep, y += ystep) {
        const a = (y | 0) * TW + (x | 0),
          id = x >= 0 && x < TW && y >= 0 && y < TH && j <= end ? land[a] : 0,
          last = was[i]
        if (!id && !last) continue
        const yy = id ? Math.floor(j - z * (bed + height[a] * exag)) : Math.floor(j)
        const prevY = prev[i]
        was[i] = id
        prev[i] = yy
        if (last && last !== id && yy > prevY + 1) {
          let span = yy - prevY
          for (let sy = Math.max(0, prevY + 1); sy <= yy && sy < bh; sy++) {
            let f = (sy - prevY) / span,
              idx = sy * bw + i
            // Stratified cut face with an occlusion falloff; no emissive border.
            const band = sy * 0.58 - yy * 0.49 + Math.sin(i * 0.013) + 0.48 * Math.sin(i * 0.066)
            const lum =
              (0.28 +
                0.61 * (1 - f) +
                0.068 * Math.cos(band) +
                0.064 * Math.cos(band * 0.29) +
                grain[i] * 0.71 +
                0.063 * Math.sin(band * 3.19 + i * 2.53)) *
              (f > 0.9 ? 0.76 : 1)
            data[idx] =
              0xff000000 | ((13 + 46 * lum) << 16) | ((12 + 52 * lum) << 8) | (10 + 59 * lum) | 0
            ids[idx] = last
          }
        }
        if (!id || yy < 0) continue
        const col = natural[a]
        for (
          let p = last === id ? Math.max(0, Math.min(yy, prevY + 1)) : yy;
          p <= yy && p < bh;
          p++
        ) {
          const k = p * bw + i
          data[k] = col
          ids[k] = id
        }
      }
    }
    if (!this.buff) this.buff = document.createElement('canvas')
    let tmp = this.buff
    if (tmp.width !== bw || tmp.height !== bh) {
      tmp.width = bw
      tmp.height = bh
    }
    tmp.getContext('2d').putImageData(img, 0, 0)
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(tmp, l, t)
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    stroke(rim, '#ffedd99e', 0.91)
    if (!fast) {
      c.save()
      c.clip(rim)
      let sunlight = c.createLinearGradient(0, 0, w * 0.34, h)
      sunlight.addColorStop(0, '#fff4da27')
      sunlight.addColorStop(0.6, '#f9eac901')
      sunlight.addColorStop(1, '#0a172507')
      c.fillStyle = sunlight
      c.fillRect(0, 0, w, h)
      c.restore()
    }
  }
  hitTest(x, y) {
    if (!this.hit) return -1
    let { l, t, bw, bh, ids, dpr } = this.hit,
      u = Math.floor(x * dpr) - l,
      v = Math.floor(y * dpr) - t
    return u < 0 || v < 0 || u >= bw || v >= bh ? -1 : ids[v * bw + u] - 1
  }
  background(el, fast = false) {
    if (!this.cam || !this.far) return
    const { w, h, dx, dy, co, si, scale, tilt, cx, cy, lens } = this.cam
    const dpr = this.print
        ? 1.75
        : fast
          ? Math.min(0.63, 980 / w, 720 / h) * (this.movingQuality ?? 1)
          : Math.min(1.32, 1700 / w, 1230 / h),
      W = Math.ceil(w * dpr),
      H = Math.ceil(h * dpr)
    const signature = [W, H, dx, dy, co, si, scale, tilt].join('|')
    if (el.dataset.a === signature) return
    el.dataset.a = signature
    if (el.width !== W || el.height !== H) {
      el.width = W
      el.height = H
    }
    const ctx = el.getContext('2d'),
      img =
        this.sky?.width === W && this.sky?.height === H
          ? this.sky
          : (this.sky = ctx.createImageData(W, H)),
      surf = new Uint32Array(img.data.buffer),
      far = this.far
    for (let j = 0; j < H; j++) {
      const v0 = (j / dpr - dy) / scale,
        m = tilt + v0 * lens,
        v = v0 / m,
        inc = tilt / (scale * m),
        u = -dx * inc
      let x = 640 + (cx + u * co + v * si) * 0.25,
        y = 576 + (cy - u * si + v * co) * 0.25
      const xi = (inc * co) / (dpr * 4),
        yi = (-inc * si) / (dpr * 4)
      for (let i = j * W, k = 0; k < W; k++, i++, x += xi, y += yi) {
        if (x < 0 || y < 0 || x >= 2047 || y >= 2047 || m <= 0) {
          surf[i] = 0xff231a12
          continue
        }
        const off = (y | 0) * 2048 + (x | 0)
        if (fast) {
          surf[i] = far[off]
          continue
        }
        const a = far[off],
          b = far[off + 1],
          c = far[off + 2048],
          d = far[off + 2049],
          f = x - (x | 0),
          g = y - (y | 0)
        const u0 = (1 - f) * (1 - g),
          u1 = f * (1 - g),
          u2 = (1 - f) * g,
          u3 = f * g
        const r = u0 * (a & 255) + u1 * (b & 255) + u2 * (c & 255) + u3 * (d & 255)
        const z =
          u0 * ((a >> 8) & 255) +
          u1 * ((b >> 8) & 255) +
          u2 * ((c >> 8) & 255) +
          u3 * ((d >> 8) & 255)
        const t =
          u0 * ((a >> 16) & 255) +
          u1 * ((b >> 16) & 255) +
          u2 * ((c >> 16) & 255) +
          u3 * ((d >> 16) & 255)
        surf[i] = 0xff000000 | (t << 16) | (z << 8) | r | 0
      }
    }
    ctx.putImageData(img, 0, 0)
    const vign = ctx.createRadialGradient(
      w * dpr * 0.4,
      h * dpr * 0.425,
      0,
      w * dpr * 0.4,
      h * dpr * 0.425,
      Math.max(W, H) * 0.76,
    )
    vign.addColorStop(0, '#19253206')
    vign.addColorStop(0.45, '#101c2624')
    vign.addColorStop(0.79, '#0b141fbf')
    vign.addColorStop(1, '#0a1219ff')
    ctx.fillStyle = vign
    ctx.fillRect(0, 0, W, H)
  }
}

export { Relief, clamp }
