import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { readAtlas, resolveName, project } from '../src/atlas/boundaries.ts'
const sourceLayer = JSON.parse(fs.readFileSync('src/config/civil.geojson', 'utf8'))
// Geometry tests use a local fixture, so editing the configured layer never
// forces a particular feature count, geometry type or place name in production.
const polygon = [
  [34.437, 31.502],
  [34.448, 31.502],
  [34.448, 31.515],
  [34.437, 31.515],
  [34.437, 31.502],
]
const dataset = {
  type: 'FeatureCollection',
  features: Array.from({ length: 5 }, (_, i) => ({
    type: 'Feature',
    properties: { 'name:he': i === 1 ? 'עזה' : 'בדיקה' },
    geometry: { type: 'MultiPolygon', coordinates: [[polygon]] },
  })),
}
test('all configured administrative boundaries can be rendered', () => {
  const configured = readAtlas(sourceLayer, 'civil.geojson')
  assert.equal(configured.skipped, 0)
  assert.equal(configured.places.length, sourceLayer.features?.length ?? 1)
})
const parse = (raw) => readAtlas(raw, 'sample.geojson')
test('name priority, associated dictionary, safe fallback', () => {
  assert.equal(resolveName({ 'name:he': 'שם מקורי', name: 'Daraj' }, 1).name, 'שם מקורי')
  for (const n of ['Tuffah', 'Al-Tuffah', 'التفاح'])
    assert.equal(resolveName({ name: n }, 1).name, 'א־תופאח')
  for (const n of ['Daraj', 'الدرج', 'Ad Daraj'])
    assert.equal(resolveName({ name_en: n }, 1).name, 'א־דרג׳')
  assert.equal(resolveName({ name: 'Unknown' }, 3).name, 'אזור 3')
})
test('district source, single feature, dynamically changing count and excluded attributes', () => {
  const all = parse(dataset)
  assert.equal(all.places.length, 5)
  assert.equal(all.places[1].name, 'עזה')
  const f = structuredClone(dataset.features[1])
  f.properties = { name_he: 'שם לדוגמה', deviation: 999, events: [{}] }
  const p = parse(f)
  assert.equal(p.places.length, 1)
  assert.equal(p.places[0].name, 'שם לדוגמה')
  assert(!('deviation' in p.places[0]) && !('events' in p.places[0]))
  const g = {
    type: 'FeatureCollection',
    features: [f, ...dataset.features.slice(2), { geometry: { type: 'Point' } }],
  }
  assert.equal(parse(g).places.length, 4)
  assert.equal(parse(g).skipped, 1)
})
test('file geometry, holes and separated parts, anchored on solid land', () => {
  const poly = dataset.features[1].geometry.coordinates[0]
  const source = parse({ type: 'Polygon', coordinates: poly }).places[0]
  const [x, y] = source.anchor
  const inverse = (u, v) => [
    ((u / 256 + 4874) * 360) / 8192 - 180,
    (Math.atan(Math.sinh(Math.PI * (1 - (v / 256 + 3337) / 4096))) * 180) / Math.PI,
  ]
  const box = (w, h, start = 0) =>
    [
      [-w, -h],
      [w, -h],
      [w, h],
      [-w, h],
      [-w, -h],
    ].map(([a, b]) => inverse(x + a + start, y + b))
  const shape = parse({
    type: 'MultiPolygon',
    coordinates: [[box(18, 18), box(12, 12)], [box(4, 4, 28)]],
  })
  const p = shape.places[0]
  assert.equal(p.polygons.length, 2)
  assert.equal(p.polygons[0].length, 2)
  assert(Math.max(Math.abs(p.anchor[0] - x), Math.abs(p.anchor[1] - y)) >= 11.999)
  const [u, v] = project(...inverse(x, y))
  assert(Math.abs(u - x) < 1e-5 && Math.abs(v - y) < 1e-5)
})
test('open rings, malformed inputs, unsupported projections and off-map data', () => {
  for (const v of [
    null,
    [],
    {},
    { type: 'FeatureCollection', features: [] },
    {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 1],
          [2, 2],
          [2, 1],
        ],
      ],
    },
    {
      type: 'Polygon',
      coordinates: [
        [
          [1, 1],
          [1, 2],
          [2, 2],
          [1, 1],
        ],
      ],
    },
    { ...dataset, crs: { name: 'EPSG:3857' } },
  ])
    assert.throws(() => parse(v))
})

test('a multipart feature cannot silently lose an invisible component', () => {
  const feature = structuredClone(dataset.features[0])
  feature.geometry.coordinates.push([
    [
      [20, 10],
      [20.001, 10],
      [20.001, 10.001],
      [20, 10.001],
      [20, 10],
    ],
  ])
  assert.throws(() => parse(feature), /חלקי הגבול/)
})
