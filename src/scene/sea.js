// Decorative offshore lines follow the same camera as the imagery. They are
// not surveyed contours. The curve is relative to this raster crop only.
const curves = []
for (let i = 0; i < 31; i++) {
  const strip = []
  const offset = 44 + 23 * i + 1.85 * i * i
  for (let j = -16; j <= 44; j++) {
    const t = j / 28
    const bend =
      Math.sin(t * 6.28) * 28 + Math.sin(t * 13 + i * 0.17) * 6 + Math.sin(t * 22 + i * 0.22) * 3
    const inset = offset * (1 + 0.006 * Math.sin(10 * t + i * 0.16))
    strip.push([168 - inset + 1582 * t + bend, 1987 - inset - 1851 * t + bend])
  }
  curves.push(strip)
}
export function drawSea(c, cam, dpr) {
  const { surface, scale } = cam
  if (scale > 2.1) return
  c.save()
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.lineWidth = 0.85
  c.strokeStyle = '#8ce2ed'
  for (let i = 0; i < curves.length; i++) {
    c.globalAlpha = (0.095 - 0.0018 * i) * Math.min(1, (2.1 - scale) * 2)
    const curve = curves[i]
    c.beginPath()
    let [u, v] = surface(curve[0], true)
    c.moveTo(u, v)
    for (let j = 1; j < curve.length; j++) {
      const [x, y] = surface(curve[j], true)
      c.quadraticCurveTo(u, v, (u + x) / 2, (v + y) / 2)
      u = x
      v = y
    }
    c.stroke()
  }
  c.restore()
}
