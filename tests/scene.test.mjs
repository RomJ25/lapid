import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Relief } from '../src/scene/relief.js'
import { topology } from '../src/scene/topology.js'
import { halfTexture, edgeTones, lightTerrain } from '../src/scene/materials.js'
import { tourFrame } from '../src/scene/flight.ts'
import { placeName, overlaps, clearOf } from '../src/scene/callouts.ts'

const home = { zoom: 1, pitch: 0.717, rotation: 0, shift: [0, 0] }
function terrain() {
  const map = new Relief({})
  map.height = new Float32Array((topology.W / 2) * (topology.H / 2)).fill(65)
  return map
}
test('changing relief height displaces the surface without moving its footprint or editing the DEM', () => {
  const map = terrain(),
    anchor = [1150, 1310]
  const base = map.camera(1040, 680)
  const before = base.surface(anchor),
    floor = base.surface(anchor, true)
  assert(before[1] < floor[1])
  map.heightScale = 1.8
  const after = map.camera(1040, 680)
  assert(after.surface(anchor)[1] < before[1])
  assert.equal(after.surface(anchor)[0], before[0])
  assert.deepEqual(after.surface(anchor, true), floor)
  assert.equal(map.height[655 * (topology.W / 2) + 575], 65)
})
test('the orbital tour returns to its fitted position at each aspect ratio and never produces a nonfinite projection', () => {
  const map = terrain()
  for (const [w, h] of [
    [1280, 800],
    [375, 620],
    [1024, 470],
    [450, 354],
  ]) {
    const start = { ...home, zoom: 1.34, rotation: 0.61, shift: [38, 71] }
    const frame = (t) => tourFrame(start, home, t, w < 560)
    assert.deepEqual(frame(0), { pose: start, fade: 1 })
    assert.deepEqual(frame(1), { pose: home, fade: 1 })
    assert(frame(0.3).pose.rotation < 0)
    assert(frame(0.62).pose.rotation > 0)
    for (let i = 0; i <= 80; i++) {
      const { pose, fade } = frame(i / 80)
      assert(fade >= 0 && fade <= 1)
      const camera = map.camera(w, h, pose)
      for (const p of topology.perimeter.filter((_, j) => j % 90 === 0))
        assert(camera.surface(p).every(Number.isFinite))
    }
  }
})
test('the whole silhouette fits the default camera at rest and through the wide and portrait tours', () => {
  const map = terrain()
  for (const [w, h] of [
    [1280, 800],
    [390, 427],
    [370, 680],
    [890, 520],
  ]) {
    for (let i = 0; i <= 45; i++) {
      const { pose } = tourFrame(home, home, i / 45, w < 560)
      const camera = map.camera(w, h, pose)
      for (const pt of topology.perimeter) {
        const [x, y] = camera.surface(pt)
        assert(x > 0 && x < w && y > 0 && y < h)
      }
    }
  }
})
test('overview leaders reserve the map controls and do not cover other Hebrew labels', () => {
  const [w, h] = [1010, 716]
  const anchors = [
    [770, 115],
    [650, 182],
    [495, 265],
    [340, 395],
    [235, 475],
  ]
  const controls = [
    { x: 0, y: 0, w: 183, h: 68 },
    { x: 24, y: h - 64, w: 324, h: 50 },
    { x: w - 230, y: h - 30, w: 220, h: 20 },
  ]
  const slots = []
  for (const [rank, anchor] of anchors.entries()) {
    const box = placeName(w, h, anchor, anchors, rank, 124, 38, slots, () => -1, controls)
    assert(box)
    assert(box.x > 0 && box.x + box.w < w && box.y > 0 && box.y + box.h < h)
    assert(!slots.some((prev) => overlaps(prev, box)))
    assert(controls.every((o) => !overlaps(box, o)))
    slots.push(box)
  }
})
test('labels follow the toolbar when a phone turns it from a column into a row', () => {
  const row = (h) => [
    { x: 11, y: 11, w: 127, h: 34 },
    { x: 12, y: h - 48, w: 234, h: 38 },
    { x: 12, y: h - 76, w: 226, h: 18 },
  ]
  for (const [w, h] of [
    [525, 324],
    [348, 309],
    [470, 340],
  ]) {
    const controls = row(h)
    const anchors = [0.16, 0.34, 0.5, 0.68, 0.84].map((t) => [w * (0.72 - 0.42 * t), h * t])
    const slots = []
    for (const [rank, anchor] of anchors.entries()) {
      const box = placeName(w, h, anchor, anchors, rank, 88, 30, slots, () => -1, controls)
      if (!box) continue
      assert(controls.every((o) => !overlaps(box, o)))
      slots.push(box)
    }
    assert(slots.length >= 3)
    for (const o of controls) {
      const near = clearOf({ x: o.x + 4, y: o.y, w: 80, h: 30 }, controls, w)
      assert(!near || (controls.every((c) => !overlaps(near, c)) && near.x + near.w <= w))
    }
  }
  const open = { x: 300, y: 120, w: 80, h: 30 }
  assert.equal(clearOf(open, row(324), 525), open)
})
test('light preprocessing leaves masked pixels intact and each texture level preserves the mean color', () => {
  const photo = new Uint32Array(64 * 64).fill(0xff888888),
    land = new Uint8Array(photo.length)
  land[2013] = 1
  lightTerrain(photo, new Uint8Array(photo.length).fill(80), land, 64)
  assert.equal(photo[2012], 0xff888888)
  assert.notEqual(photo[2013], photo[2012])
  const level = halfTexture(Uint32Array.from([0xffff0000, 0xff00ff00, 0xff0000ff, 0xffffffff]), 2)
  assert.equal(level.length, 1)
  assert.equal(level[0], 0xff7f7f7f)
  assert.equal(edgeTones.length, 64 * 256)
  assert.equal(
    edgeTones.every((x) => x >>> 24 === 255),
    true,
  )
})
