import { topology } from '../scene/topology.js'
import { civicIndex } from './lexicon.js'

export type XY = [number, number]
export type Polygon = XY[][]
export type Extent = [number, number, number, number]
export type Place = {
  name: string
  origin: 'hebrew' | 'dictionary' | 'missing'
  sourceName: string
  polygons: Polygon[]
  anchor: XY
  bounds: Extent
  size: number
}
export type Atlas = { file: string; places: Place[]; bounds: Extent; skipped: number }
type Json = Record<string, unknown>
const object = (x: unknown): x is Json => !!x && typeof x === 'object' && !Array.isArray(x)
function invalid(message: string): never {
  throw new Error(message)
}
const limits = { features: 1500, vertices: 180000, segments: 420000 }
const edge = topology.perimeter as XY[]
export { atlasPalette } from '../config/map.ts'

// Pixel grid of the bundled elevation and photo assets. Changing the raster
// crop requires updating these three metadata fields together.
const crop = { z: 13, tileX: 4874, tileY: 3337, tileSize: 256 }
export function project(lon: number, lat: number): XY {
  const n = 2 ** crop.z
  return [
    (((lon + 180) / 360) * n - crop.tileX) * crop.tileSize,
    (((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * n) / 2 - crop.tileY) *
      crop.tileSize,
  ]
}
export function extent(points: XY[]): Extent {
  const b: Extent = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of points) {
    b[0] = Math.min(b[0], x)
    b[1] = Math.min(b[1], y)
    b[2] = Math.max(b[2], x)
    b[3] = Math.max(b[3], y)
  }
  return b
}
const key = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/[\u064b-\u065f]/gu, '')
    .replace(/[^\p{L}\d]/gu, '')
const aliases = new Map<string, string>()
type Word = { he: string; ar: string; en: string; parts: Word[] }
function register(item: Word) {
  for (const name of [item.ar, item.en]) {
    aliases.set(key(name), item.he)
    if (/^(al|ad|az|at|ash|ar|an|as) /i.test(name))
      aliases.set(key(name.replace(/^\w+ /, '')), item.he)
  }
  item.parts.forEach(register)
}
for (const district of civicIndex) (district.items as Word[]).forEach(register)
for (const label of [
  'Daraj',
  'Ad Daraj',
  'Al-Daraj',
  'Darraj',
  'Al Darraj',
  'Ed Daraj',
  'درج',
  'الدرج',
])
  aliases.set(key(label), 'א־דרג׳')
for (const label of [
  'Tuffah',
  'Tufah',
  'Touffah',
  'Tuffa',
  'al Tuffah',
  'Al Tufah',
  'At Tuffah',
  'تفاح',
  'التفاح',
])
  aliases.set(key(label), 'א־תופאח')
const fields = [
  'name:he',
  'name_he',
  'he_name',
  'name_hebrew',
  'nameheb',
  'name_heb',
  'heb_name',
  'hebrew_name',
  'hebrew',
  'heb',
  'שם',
  'שם_שכונה',
  'שם שכונה',
  'שם עברי',
  'name',
  'name:ar',
  'name_ar',
  'name:en',
  'name_en',
  'neighbourhood',
  'neighborhood',
  'label',
]
const clean = (s: string) =>
  s
    .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
    .slice(0, 90)
export function resolveName(
  properties: unknown,
  ordinal: number,
): Pick<Place, 'name' | 'origin' | 'sourceName'> {
  // Drop all non-label properties at the import boundary.
  const all = new Map<string, string>()
  if (object(properties))
    for (const [field, value] of Object.entries(properties)) {
      if (typeof value === 'string' && value.length < 400)
        all.set(field.trim().toLowerCase(), clean(value))
    }
  const available = fields.map((f) => all.get(f)).filter((v): v is string => !!v)
  const hebrew =
    available.find((v) => /[\u05d0-\u05ea]/.test(v)) ||
    [...all].find(
      ([k, v]) => /(?:name|שכונ|יישוב|שם|shem|^heb|_he$)/.test(k) && /[\u05d0-\u05ea]/.test(v),
    )?.[1]
  if (hebrew)
    return { name: hebrew, origin: 'hebrew', sourceName: available.find((n) => n !== hebrew) || '' }
  for (const value of available) {
    const mapped = aliases.get(key(value))
    if (mapped) return { name: mapped, origin: 'dictionary', sourceName: value }
  }
  return { name: 'אזור ' + ordinal, origin: 'missing', sourceName: available[0] || '' }
}
function spans(poly: Polygon, y: number) {
  const xs: number[] = []
  for (const ring of poly)
    for (let j = 0, k = ring.length - 1; j < ring.length; k = j++) {
      const [x1, y1] = ring[j],
        [x2, y2] = ring[k]
      if (y1 > y !== y2 > y) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1))
    }
  return xs.sort((a, b) => a - b)
}
// Pick a broad, interior horizontal interval, intersected with land. This
// respects holes and avoids centroids falling in the sea or in another part.
function placeAnchor(poly: Polygon) {
  const [x0, y0, x1, y1] = extent(poly[0])
  const top = Math.max(0, y0),
    bottom = Math.min(topology.H, y1)
  if (top >= bottom || x1 <= 0 || x0 >= topology.W) return null
  let result: XY | undefined,
    best = 0
  for (let i = 0; i < 27; i++) {
    const f = (i + 0.5) / 27,
      y = top + (bottom - top) * f
    const a = spans(poly, y),
      b = spans([edge], y)
    for (let m = 0; m + 1 < a.length; m += 2)
      for (let j = 0; j + 1 < b.length; j += 2) {
        const l = Math.max(a[m], b[j]),
          r = Math.min(a[m + 1], b[j + 1])
        const score = (r - l) * (1 - 0.85 * Math.abs(2 * f - 1))
        if (score > best) {
          best = score
          result = [(l + r) / 2, y]
        }
      }
  }
  return result ? { at: result, score: best * Math.min(best, bottom - top) } : null
}
export function readAtlas(input: unknown, file: string): Atlas {
  if (!object(input)) return invalid('נדרש קובץ GeoJSON עם גבולות סגורים.')
  if (input.crs && !/\b(?:4326|CRS84)\b/i.test(JSON.stringify(input.crs)))
    invalid('יש לייצא את השכבה ב־WGS84 בקווי אורך ורוחב.')
  const features =
    input.type === 'FeatureCollection'
      ? input.features
      : input.type === 'Feature'
        ? [input]
        : [{ geometry: input, properties: {} }]
  if (!Array.isArray(features) || !features.length || features.length > limits.features)
    return invalid('נדרשת שכבה הכוללת בין 1 ל־1,500 צורות.')
  let vertices = 0,
    segments = 0,
    skipped = 0,
    totalParts = 0
  const places: Place[] = []
  function ring(source: unknown, index: number): XY[] {
    const bad = () => invalid('צורה ' + (index + 1) + ' כוללת טבעת פתוחה או קואורדינטות לא תקינות.')
    if (!Array.isArray(source) || source.length < 4) return bad()
    vertices += source.length
    if (vertices > limits.vertices) invalid('השכבה מורכבת מדי. אפשר לטעון עד 180,000 קודקודים.')
    const out: XY[] = []
    for (const coord of source) {
      if (
        !Array.isArray(coord) ||
        !Number.isFinite(coord[0]) ||
        !Number.isFinite(coord[1]) ||
        Math.abs(coord[0]) > 180 ||
        Math.abs(coord[1]) > 85
      )
        return bad()
      const v = project(coord[0], coord[1])
      const prev = out.at(-1)
      const steps = prev
        ? Math.min(490, Math.max(1, Math.ceil(Math.hypot(prev[0] - v[0], prev[1] - v[1]) / 5)))
        : 1
      segments += steps
      if (segments > limits.segments) invalid('הקובץ גדול מדי לתצוגה. נסו לפשט את הגבולות.')
      if (prev)
        for (let k = 1; k < steps; k++)
          out.push([
            prev[0] + ((v[0] - prev[0]) * k) / steps,
            prev[1] + ((v[1] - prev[1]) * k) / steps,
          ])
      out.push(v)
    }
    if (out[0][0] !== out.at(-1)![0] || out[0][1] !== out.at(-1)![1]) bad()
    return out
  }
  for (const [i, f] of features.entries()) {
    const g = f?.geometry
    if (!g || !['Polygon', 'MultiPolygon'].includes(g.type)) {
      skipped++
      continue
    }
    const groups = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    if (!Array.isArray(groups) || !groups.length) invalid('חסרות טבעות גבול בצורה ' + (i + 1) + '.')
    totalParts += groups.length
    if (totalParts > 3500) invalid('אפשר להציג עד 3,500 חלקי שטח בקובץ אחד.')
    const polygons: Polygon[] = []
    let anchor: XY | undefined,
      size = 0
    for (const rings of groups) {
      if (!Array.isArray(rings) || !rings.length) invalid('טבעת גבול ריקה בצורה ' + (i + 1) + '.')
      const p = rings.map((r) => ring(r, i)),
        a = placeAnchor(p)
      if (!a) continue
      if (a.score > size) {
        size = a.score
        anchor = a.at
      }
      polygons.push(p)
    }
    if (polygons.length !== groups.length && polygons.length) {
      invalid('אחד מחלקי הגבול אינו נראה על התבליט בצורה ' + (i + 1) + '.')
    }
    if (!anchor) {
      skipped++
      continue
    }
    const bounds = extent(polygons.flatMap((p) => p[0]))
    places.push({ ...resolveName(f.properties, places.length + 1), size, anchor, bounds, polygons })
  }
  if (!places.length)
    invalid(
      'לא נמצאו שטחים על התבליט. בדקו שהקובץ מכיל Polygon או MultiPolygon ושסדר הצירים הוא אורך ואז רוחב ב־WGS84.',
    )
  const bounds = extent(
    places.flatMap(
      (p) =>
        [
          [p.bounds[0], p.bounds[1]],
          [p.bounds[2], p.bounds[3]],
        ] as XY[],
    ),
  )
  return { file, places, skipped, bounds }
}
