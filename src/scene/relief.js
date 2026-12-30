import { decodeElevation, elevationAt, paintTerrain, lerp } from './raster.js'
import { screenDensity, motionDensity, pixelSize, backgroundDensity } from './resolution.js'
import { drawSea } from './sea.js'
import { lightTerrain, lightSurround, halfTexture } from './materials.js'
import { topology } from './topology.js'
// Surface picking and visible relief use the same projected samples.
const clamp = (x, l, h) => Math.max(l, Math.min(h, x))
const { W: TW, H: TH, perimeter: coast } = topology
const worldStep = (ring) => {
  const a = []
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1],
      [u, v] = ring[i],
      n = Math.ceil(Math.hypot(x - u, y - v) / 1.25)
    for (let j = 0; j < n; j++) a.push([lerp(x, u, j / n), lerp(y, v, j / n)])
  }
  return a
}
const outer = worldStep(coast)
let rasters = null
const sources = [
  { name: 'relief.png', width: TW / 2, height: TH / 2 },
  { name: 'surface.png', width: TW, height: TH },
  { name: 'regions.png', width: TW, height: TH, optional: true },
  { name: 'coast.jpg', width: 2048, height: 2048, optional: true },
]
function decoded(url, delay) {
  const img = new Image()
  return new Promise((resolve, reject) => {
    let ended = false
    const finish = (ok) => {
      if (ended) return
      ended = true
      clearTimeout(timer)
      img.onload = img.onerror = null
      if (ok) resolve(img)
      else reject(new Error('Map texture is unavailable'))
    }
    const timer = setTimeout(() => finish(false), delay)
    img.onload = () => finish(true)
    img.onerror = () => finish(false)
    img.src = url
    if (typeof img.decode === 'function') {
      img.decode().then(
        () => finish(true),
        () => finish(false),
      )
    }
  })
}
async function readRasters(asset) {
  const result = { missing: [] }
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw Error('Canvas 2D unavailable')
  // Consume each image as soon as it is decoded so there is no separate
  // retained array of full-size bitmaps in addition to the numeric samples.
  const jobs = sources.map(async ({ name, width, height, optional }, index) => {
    try {
      const img = await decoded(asset(name), optional ? 4800 : 16000)
      if (img.width !== width || img.height !== height) throw Error('Incorrect raster dimensions')
      canvas.width = width
      canvas.height = height
      ctx.drawImage(img, 0, 0)
      const arr = ctx.getImageData(0, 0, width, height).data
      if (index === 0) result.height = decodeElevation(arr)
      else if (index === 1) result.natural = new Uint32Array(arr.buffer)
      else if (index === 2) {
        result.land = new Uint8Array(width * height)
        for (let i = 0; i < width * height; i++) result.land[i] = arr[i * 4] ? 1 : 0
      } else result.far = new Uint32Array(arr.buffer)
    } catch (error) {
      if (!optional) throw error
      result.missing.push(name)
    } finally {
      canvas.width = canvas.height = 1
    }
  })
  await Promise.all(jobs)
  // Shade the margin too so sampling across a vector edge stays continuous.
  lightTerrain(result.natural, result.height, null, TW, 2)
  result.half = halfTexture(result.natural, TW)
  result.quarter = halfTexture(result.half, TW / 2)
  if (result.far) lightSurround(result.far)
  return result
}

class Relief {
  constructor(canvas) {
    this.canvas = canvas
    this.pitch = 0.717
    this.rotation = 0
    this.zoom = 1
    this.heightScale = 1
    this.overhead = false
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
    const layers = await rasters
    Object.assign(this, layers)
    if (layers.missing.length) rasters = null
    this.ready = true
  }
  copyTo(canvas) {
    const copy = new Relief(canvas)
    for (const field of [
      'natural',
      'land',
      'height',
      'half',
      'quarter',
      'far',
      'heightScale',
      'overhead',
      'ready',
      'pitch',
      'rotation',
      'zoom',
      'shift',
    ])
      copy[field] = this[field]
    return copy
  }
  camera(w, h, pose = this) {
    const ratio = w / h,
      narrow = w < 560
    // Interpolate the actual camera angle, so projection changes stay in
    // registration with the coastline and never cross-dissolve two maps.
    const north = pose.north ?? (this.overhead ? 1 : 0)
    const rot = (1 - north) * (clamp(0.146 + (ratio - 1.43) * 0.58, -0.49, 0.65) + pose.rotation)
    const baseTilt = clamp(pose.pitch - 0.06 + (narrow ? 0.16 : 0), 0.32, 0.986)
    const co = Math.cos(rot),
      si = Math.sin(rot),
      tilt =
        north === 1
          ? 1
          : north === 0
            ? baseTilt
            : Math.sin(lerp(Math.asin(baseTilt), Math.PI / 2, north))
    const dz = Math.sqrt(1 - tilt * tilt),
      lens = dz / 5400,
      cx = 1125,
      cy = 1370,
      bed = 62,
      exag = 0.35 * this.heightScale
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
      // Fit the constant base envelope. Changing height must leave the camera still.
      y1 = Math.min((v * tilt - dz * (bed + 36)) * m, y1)
      y2 = Math.max(v * tilt * m, y2)
    }
    const padding = narrow ? Math.min(67, 0.128 * h) : Math.min(76, 0.093 * h)
    const scale =
      Math.min(
        ((narrow ? 0.815 : clamp(0.875 + (1.46 - ratio) * 0.018, 0.81, 0.89)) * w) / (x2 - x1),
        (h - 2 * padding) / (y2 - y1),
      ) * pose.zoom
    const dx = w * 0.5 - (x2 + x1) * 0.5 * scale + pose.shift[0],
      dy = h * (narrow ? 0.473 : 0.48) - (y2 + y1) * 0.5 * scale + pose.shift[1]
    const surface = ([x, y], base = false) => {
      let u = (x - cx) * co - (y - cy) * si,
        v = (y - cy) * co + (x - cx) * si,
        m = scale / (1 - v * lens)
      const z = base || north === 1 ? 0 : bed + elevationAt(this.height, x, y) * exag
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
  render(w, h, fast = false, density) {
    if (!this.ready || w < 2 || h < 2) return
    const cam = (this.cam = this.camera(w, h)),
      { dz, dx, dy, scale, x1, x2, y1, y2, surface, depth } = cam
    const dpr =
      density ??
      (fast
        ? motionDensity(w, h, this.movingQuality)
        : screenDensity(w, h, window.devicePixelRatio))
    const can = this.canvas,
      c = can.getContext('2d'),
      [W, H] = pixelSize(w, h, dpr)
    if (can.width !== W || can.height !== H) {
      can.width = W
      can.height = H
    } else {
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, W, H)
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    const path = (pts, base = false) => {
      let p = new Path2D()
      for (let pt of pts) {
        let [x, y] = surface(pt, base)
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
    // Keep the caster under the model. Only the penumbra projects past
    // the cut edge; translating the solid footprint gives a hard double rim.
    c.save()
    c.fillStyle = '#06131e'
    if (fast && !this.overhead) {
      // Retain a contact shadow under the plate during orbit without
      // performing the large, two-pass Gaussian blur on every frame.
      const reach = Math.min(depth, 50)
      c.save()
      for (let i = 3; i > 0; i--) {
        c.save()
        c.translate(reach * i * 0.07, reach * i * 0.12)
        c.globalAlpha = 0.1 + (3 - i) * 0.07
        c.fill(base)
        c.restore()
      }
      c.restore()
    }
    if (!fast && !this.overhead) {
      const reach = Math.min(depth, 65) * dpr
      c.shadowColor = '#000913c9'
      c.shadowBlur = Math.min(94, reach * 1.64)
      c.shadowOffsetX = reach * 0.48
      c.shadowOffsetY = reach * 0.72
      c.fill(base)
      c.shadowColor = '#010a11ed'
      c.shadowBlur = reach * 0.37
      c.shadowOffsetX = reach * 0.08
      c.shadowOffsetY = reach * 0.16
    }
    c.fill(base)
    c.restore()

    const q = dpr * scale,
      px = dpr * dx,
      py = dpr * dy
    const l = Math.max(0, Math.floor(px + x1 * q) - 3),
      right = Math.min(W, Math.ceil(px + x2 * q) + 3),
      t = Math.max(0, Math.floor(py + (y1 - dz * 192) * q) - 2),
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
    paintTerrain(cam, this, { ...this.hit, data }, fast)
    if (!this.buff) this.buff = document.createElement('canvas')
    let tmp = this.buff
    if (tmp.width !== bw || tmp.height !== bh) {
      tmp.width = bw
      tmp.height = bh
    }
    tmp.getContext('2d').putImageData(img, 0, 0)
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(tmp, l, t)
    if (density) {
      tmp.width = tmp.height = 1
      this.buff = null
      this.pixels = null
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (!fast && !this.overhead) {
      // Trace only the camera-facing portion of the foot. The depth mask
      // excludes rear edges and overlapping turns in a concave boundary.
      const lip = new Path2D()
      let p = surface(outer.at(-1), true),
        join = false
      for (const v of outer) {
        const next = surface(v, true)
        const x = (p[0] + next[0]) * 0.5,
          y = (p[1] + next[1]) * 0.5
        // Probe across the edge. A vertical probe stays inside a steep wall
        // and breaks its outline into dots.
        const reach = 2.5 / (Math.hypot(next[0] - p[0], next[1] - p[1]) || 1),
          nx = (p[1] - next[1]) * reach,
          ny = (next[0] - p[0]) * reach
        if (
          next[0] > p[0] &&
          this.hitTest(x + nx, y + ny) < 0 &&
          this.hitTest(x - nx, y - ny) >= 0
        ) {
          if (!join) lip.moveTo(...p)
          lip.lineTo(...next)
          join = true
        } else join = false
        p = next
      }
      stroke(lip, '#79d3ee86', 1.12, 3.4, '#5fc7dcaa')
      stroke(rim, '#7dd6e562', 1.6, 5, '#84d9efaa')
    }
    stroke(rim, '#fff5ddc4', 0.94)
    if (!this.overhead) {
      c.save()
      c.clip(rim)
      let sunlight = c.createLinearGradient(0, 0, w * 0.34, h)
      sunlight.addColorStop(0, '#fff4da20')
      sunlight.addColorStop(0.6, '#f9eac901')
      sunlight.addColorStop(1, '#0a172513')
      c.fillStyle = sunlight
      c.fillRect(0, 0, w, h)
      c.restore()
    }
  }
  hitTest(x, y, surfaceOnly = false) {
    if (!this.hit) return -1
    let { l, t, bw, bh, ids, dpr } = this.hit,
      u = Math.floor(x * dpr) - l,
      v = Math.floor(y * dpr) - t
    if (u < 0 || v < 0 || u >= bw || v >= bh) return -1
    const value = ids[v * bw + u]
    return value === 1 || (!surfaceOnly && value === 2) ? 0 : -1
  }
  background(el, fast = false, printing = false) {
    if (!this.cam) return
    const { w, h, dx, dy, co, si, scale, tilt, cx, cy, lens } = this.cam
    const dpr = fast
      ? Math.min(0.85, 1100 / w, 800 / h) * this.movingQuality
      : backgroundDensity(w, h, printing)
    const [W, H] = pixelSize(w, h, dpr)
    const signature = [W, H, dx, dy, co, si, scale, tilt, fast].join('|')
    if (el.dataset.a === signature) return
    el.dataset.a = signature
    if (el.width !== W || el.height !== H) {
      el.width = W
      el.height = H
    }
    if (!this.far) {
      const ctx = el.getContext('2d')
      const gradient = ctx.createLinearGradient(0, 0, W * 0.8, H)
      gradient.addColorStop(0, '#12384b')
      gradient.addColorStop(0.54, '#0a2433')
      gradient.addColorStop(1, '#07121d')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, W, H)
      if (!this.overhead) drawSea(ctx, this.cam, dpr)
      return
    }
    const ctx = el.getContext('2d'),
      img =
        this.sky?.width === W && this.sky?.height === H
          ? this.sky
          : (this.sky = ctx.createImageData(W, H)),
      surf = new Uint32Array(img.data.buffer),
      far = this.far
    for (let j = 0; j < H; j++) {
      const v0 = ((j + 0.5) / dpr - dy) / scale,
        m = tilt + v0 * lens,
        v = v0 / m,
        inc = tilt / (scale * m),
        u = (0.5 / dpr - dx) * inc
      let x = 639.5 + (cx + u * co + v * si) * 0.25,
        y = 575.5 + (cy - u * si + v * co) * 0.25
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
    if (!this.overhead && (!fast || this.movingQuality >= 0.7)) drawSea(ctx, this.cam, dpr)
    const vign = ctx.createRadialGradient(
      w * dpr * 0.4,
      h * dpr * 0.425,
      0,
      w * dpr * 0.4,
      h * dpr * 0.425,
      Math.max(W, H) * 0.76,
    )
    vign.addColorStop(0, '#12243410')
    vign.addColorStop(0.45, '#091c2b27')
    vign.addColorStop(0.79, '#08182aba')
    vign.addColorStop(1, '#0a1219ff')
    ctx.fillStyle = vign
    ctx.fillRect(0, 0, W, H)
  }
}

export { Relief, clamp }
