import { topology } from './topology.js'

// All inputs are the original local photo, elevation and footprint. Lighting is
// in model space, so an orbit moves the camera without moving the sunlight.
const byte = (n) => Math.max(0, Math.min(255, n)) | 0
const rgba = (r, g, b) => 0xff000000 | byte(r) | (byte(g) << 8) | (byte(b) << 16)

// Smooth only the illumination normals. The original DEM remains unchanged
// for projection and picking. Light is calculated once and interpolated at
// the photograph's sample centres so the coarser height grid never tiles.
function lighting(heights, stride) {
  const light = new Float32Array(heights.length)
  const smoothed = new Float32Array(heights.length)
  for (let i = stride + 1; i < heights.length - stride - 1; i++) {
    smoothed[i] =
      (heights[i] * 4 +
        2 * (heights[i - stride] + heights[i + stride] + heights[i - 1] + heights[i + 1]) +
        heights[i - stride - 1] +
        heights[i - stride + 1] +
        heights[i + stride - 1] +
        heights[i + stride + 1]) /
      16
  }
  const near = stride * 2 + 2,
    wide = stride * 7 + 5,
    cross = stride * 7 - 5
  for (let i = wide; i < light.length - wide; i++) {
    const slope =
      (smoothed[i + near] - smoothed[i - near]) * 0.142 +
      (smoothed[i + wide] - smoothed[i - wide]) * 0.071
    const ridge =
      (4 * smoothed[i] -
        smoothed[i + wide] -
        smoothed[i - wide] -
        smoothed[i + cross] -
        smoothed[i - cross]) *
      0.036
    const key = slope / Math.sqrt(1 + slope * slope)
    light[i] = (key < 0 ? 48 : 43) * key + (16 * ridge) / Math.sqrt(1 + ridge * ridge)
  }
  return light
}
export function lightTerrain(photo, heights, land, stride = topology.W, gridStep = 1) {
  const hs = stride / gridStep
  const light = lighting(heights, hs)
  const luminance = new Uint8Array(photo.length)
  for (let i = 0; i < photo.length; i++) {
    const v = photo[i]
    luminance[i] = ((v & 255) * 72 + ((v >>> 8) & 255) * 143 + ((v >>> 16) & 255) * 41) >>> 8
  }
  for (let i = 2 * stride; i < photo.length - 2 * stride; i++) {
    const pixel = photo[i]
    if (land ? !land[i] : !(pixel & 0xffffff)) continue
    const x = ((i % stride) + 0.5) / gridStep - 0.5,
      y = (((i / stride) | 0) + 0.5) / gridStep - 0.5
    const a = (y | 0) * hs + (x | 0),
      u = x - (x | 0),
      v = y - (y | 0)
    const lit =
      (light[a] * (1 - u) + light[a + 1] * u) * (1 - v) +
      (light[a + hs] * (1 - u) + light[a + hs + 1] * u) * v
    const r = pixel & 255,
      g = (pixel >>> 8) & 255,
      b = (pixel >>> 16) & 255,
      lum = luminance[i]
    const detail =
      lum -
      (luminance[i - 2] +
        luminance[i + 2] +
        luminance[i - 2 * stride] +
        luminance[i + 2 * stride]) *
        0.25
    const level = 130 + (lum - 177) * 1.095 + Math.max(-16, Math.min(16, detail * 0.31)) + lit
    const shade = Math.max(0, 1 - level / 154)
    photo[i] = rgba(
      level + 0.64 * (r - lum) - shade * 19,
      level + 0.8 * (g - lum) + 2,
      level + 0.53 * (b - lum) + shade * 27 + 7,
    )
  }
}

// A subdued, cool surround for the relief. Preserve the embedded satellite
// texture and the sea/land distinction. The fringe is decorative, not depth data.
export function lightSurround(photo) {
  for (let i = 0; i < photo.length; i++) {
    const pixel = photo[i],
      r = pixel & 255,
      g = (pixel >>> 8) & 255,
      b = (pixel >>> 16) & 255
    const water = Math.max(0, Math.min(1, (g - r - 10) * 0.067))
    const shelf = Math.max(0, g - 37) * water
    const tone = (r + g + b) * 0.18
    photo[i] = rgba(
      3 + tone * 0.69 - 10 * water,
      10 + tone * 0.78 + water * (0.64 * g - 4) + shelf * 0.41,
      17 + tone * 0.87 + water * (0.72 * b - 6) + shelf * 0.31,
    )
  }
}

// Thin exposed strata, a polished lip and a dark foot. Interpolate the
// material in local height rather than screen rows to avoid a plaid pattern.
const profile = Array.from({ length: 256 }, (_, i) => {
  const t = i / 255
  const top = Math.exp(-t * 11)
  const glint = Math.exp(-((t - 0.042) ** 2) * 1700)
  const shelf = Math.exp(-((t - 0.16) ** 2) * 900)
  const lower = Math.exp(-((t - 0.89) ** 2) * 900)
  const seam = Math.exp(-((t - 0.94) ** 2) * 1200)
  return [
    11 + 76 * top + 27 * glint + 5 * shelf + 5 * lower + 6 * seam,
    29 + 65 * top + 37 * glint + 14 * shelf + 16 * lower + 20 * seam,
    42 + 41 * top + 39 * glint + 17 * shelf + 19 * lower + 26 * seam,
  ]
})
export const edgeTones = new Uint32Array(64 * 256)
for (let i = 0; i < 64; i++)
  for (let j = 0; j < 256; j++) {
    const [r, g, b] = profile[j],
      f = 0.62 + i / 64
    edgeTones[i * 256 + j] = rgba(r * f, g * f, b * f)
  }
export function edgeLight(land, a, stride = topology.W) {
  if (!land) return 19
  const dx = land[a - 6] - land[a + 6] + 0.65 * (land[a - 14] - land[a + 14])
  const dy =
    land[a - stride * 6] -
    land[a + stride * 6] +
    0.65 * (land[a - stride * 14] - land[a + stride * 14])
  return Math.min(57, Math.max(6, 39 - 9 * dx - 7 * dy))
}

// Small area-filtered levels keep the photographed surface stable during
// a camera move. The height field and picking mask stay at full resolution.
export function halfTexture(source, stride) {
  const result = new Uint32Array(source.length / 4)
  let j = 0
  for (let row = 0; row < source.length; row += 2 * stride) {
    for (let col = 0; col < stride; col += 2) {
      const i = row + col
      const a = source[i],
        b = source[i + 1],
        c = source[i + stride],
        d = source[i + stride + 1]
      const rb = (a & 0xff00ff) + (b & 0xff00ff) + (c & 0xff00ff) + (d & 0xff00ff)
      const g = (a & 0xff00) + (b & 0xff00) + (c & 0xff00) + (d & 0xff00)
      result[j++] = 0xff000000 | ((rb >>> 2) & 0xff00ff) | ((g >>> 2) & 0xff00)
    }
  }
  return result
}
