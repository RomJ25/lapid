import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  screenDensity,
  exportDensity,
  motionDensity,
  movingInkDensity,
  pixelSize,
} from '../src/scene/resolution.js'
import { flightClock, motionBudget } from '../src/scene/pacing.js'
import { coastColumns, elevationAt, decodeElevation, paintTerrain } from '../src/scene/raster.js'
import { Relief } from '../src/scene/relief.js'
import { topology } from '../src/scene/topology.js'
import { readAtlas } from '../src/atlas/boundaries.ts'

test('screen and print budgets respect pixel limits across landscape, portrait and fractional DPR', () => {
  const size = (w, h, d) => pixelSize(w, h, screenDensity(w, h, d))
  assert.deepEqual(size(1010, 716, 1), [2020, 1432])
  assert.deepEqual(size(390, 427, 3), [1170, 1281])
  assert.deepEqual(size(3840, 2160, 1), [3864, 2174])
  for (const [w, h] of [
    [4000, 900],
    [810, 4000],
    [1100, 1100],
    [400, 730],
    [3740, 2278],
  ]) {
    for (const [d, side, area] of [
      [screenDensity(w, h, 2.25), 4096, 8_400_000],
      [exportDensity(w, h), 3840, 11_000_000],
      [exportDensity(w, h, true), 2560, 5_100_000],
      [motionDensity(w, h, 1), 1120, 755_000],
      [movingInkDensity(w, h, 1), 2400, 2_500_000],
    ]) {
      const [x, y] = pixelSize(w, h, d)
      assert(Math.max(x, y) <= side && x * y <= area + side)
    }
  }
  assert.deepEqual(pixelSize(1120, 730, exportDensity(1120, 730)), [3840, 2503])
  assert.deepEqual(pixelSize(1120, 730, exportDensity(1120, 730, true)), [2560, 1669])
})
test('lossless rasters have matching footprints with a two-to-one grid ratio', () => {
  for (const [name, div] of [
    ['relief', 2],
    ['surface', 1],
    ['regions', 1],
  ]) {
    const data = readFileSync('public/assets/' + name + '.png')
    assert.equal(data.toString('ascii', 1, 4), 'PNG')
    assert.equal(data.readUInt32BE(16), topology.W / div)
    assert.equal(data.readUInt32BE(20), topology.H / div)
    if (name !== 'regions') assert.equal(data[25], 2)
  }
})
test('Terrarium preserves signed and fractional heights, bilinear sampling uses centre coordinates', () => {
  const values = decodeElevation(
    Uint8ClampedArray.from([127, 254, 64, 255, 128, 3, 128, 255, 0, 0, 0, 0, 128, 0, 1, 255]),
  )
  assert.deepEqual([...values], [-1.75, 3.5, 0, 1 / 256])
  const width = topology.W / 2
  const grid = new Float32Array(width * 3)
  grid.set([1, 2])
  grid.set([3, 4], width)
  assert.equal(elevationAt(grid, 1, 1), 1)
  assert.equal(elevationAt(grid, 3, 3), 4)
  assert.equal(elevationAt(grid, 2, 2), 2.5)
  assert.equal(elevationAt(grid, 0, 0), 1)
})
test('a concave vector perimeter gives separate, clipped spans at projected pixel centres', () => {
  const ring = [
    [0, 0],
    [5, 0],
    [5, 1],
    [1, 1],
    [1, 4],
    [5, 4],
    [5, 5],
    [0, 5],
    [0, 0],
  ]
  const cuts = coastColumns(ring, (p) => p, 1, 0, 6, 0)
  assert.deepEqual(cuts[0], [0, 5])
  assert.deepEqual(cuts[2], [0, 1, 4, 5])
  assert.deepEqual(cuts[5], [])
  assert.deepEqual(coastColumns(ring, (p) => p, 2, 3, 1, 1)[0], [-1, 1, 7, 9])
})
test('overhead preserves axes, removes depth, and export cannot alias live pick buffers', () => {
  const map = new Relief({})
  map.height = new Float32Array(1152 * 1408).fill(40)
  map.overhead = true
  map.rotation = 0.75
  map.heightScale = 1.8
  const cam = map.camera(900, 670),
    p = [1120, 1130]
  assert.equal(cam.tilt, 1)
  assert.equal(cam.rot, 0)
  assert.equal(cam.lens, 0)
  assert.deepEqual(cam.surface(p), cam.surface(p, true))
  assert.equal(cam.surface(p)[1], cam.surface([1400, 1130])[1])
  assert(cam.surface(p)[1] < cam.surface([1120, 1210])[1])
  map.hit = { ids: new Uint8Array(10) }
  const copy = map.copyTo({})
  assert.equal(copy.height, map.height)
  assert.equal(copy.hit, undefined)
  assert.notEqual(copy.canvas, map.canvas)
})
test('the side wall belongs to the model but cannot pick a district, both views select all five interior anchors', () => {
  const map = new Relief({})
  const layer = readAtlas(JSON.parse(readFileSync('src/config/civil.geojson')), 'civil')
  const size = topology.W * topology.H
  Object.assign(map, {
    height: new Float32Array(size / 4),
    land: new Uint8Array(size),
    natural: new Uint32Array(size),
    half: new Uint32Array(size / 4),
    quarter: new Uint32Array(size / 16),
  })
  const bw = 450,
    bh = 320
  for (const flat of [false, true]) {
    map.overhead = flat
    const cam = map.camera(bw, bh)
    const ids = new Uint8Array(bw * bh)
    map.hit = { bw, bh, l: 0, t: 0, dpr: 1, ids }
    paintTerrain(cam, map, { ...map.hit, data: new Uint32Array(bw * bh) }, false)
    assert.equal(layer.places.length, 5)
    for (const place of layer.places)
      assert.equal(map.hitTest(...cam.surface(place.anchor), true), 0)
    assert.equal(map.hitTest(0, 0), -1)
    const wall = ids.indexOf(2)
    if (flat) assert.equal(wall, -1)
    else {
      assert(wall >= 0)
      assert.equal(map.hitTest(wall % bw, Math.floor(wall / bw), true), -1)
      assert.equal(map.hitTest(wall % bw, Math.floor(wall / bw)), 0)
    }
  }
})
test('a blocked first frame, background pause or clock reversal never consumes the camera journey', () => {
  const time = flightClock(610)
  assert.equal(time(5000), 0)
  assert.equal(time(5016), 16 / 610)
  assert.equal(time(5866), 96 / 610)
  assert.equal(time(5890), 120 / 610)
  assert.equal(time(5889), 120 / 610)
  assert.equal(time(50000), 200 / 610)
  assert.equal(time(50100), 280 / 610)
  const normal = flightClock(610)
  assert.equal(normal(0), 0)
  for (let i = 10; i <= 610; i += 10) assert.equal(normal(i), i / 610)
  const quick = flightClock(240)
  quick(100)
  assert.equal(quick(1000), 1 / 6)
})
test('motion quality decreases quickly with slow paints and recovers only after sustained fast ones', () => {
  const step = motionBudget()
  assert.equal(step(20), 1)
  assert.equal(step(70), 0.7)
  assert.equal(step(70), 0.48)
  assert.equal(step(55), 0.4)
  for (let i = 0; i < 6; i++) assert.equal(step(9), 0.4)
  assert.equal(step(8), 0.48)
  for (let i = 0; i < 55; i++) step(10)
  assert.equal(step(24), 1)
})

test('a sustained 150 ms cadence preserves tour duration while a suspended tab cannot skip it', () => {
  const tour = flightClock(6840)
  for (let ms = 0; ms < 6840; ms += 150) assert.equal(tour(ms), ms / 6840)
  assert.equal(tour(6900), 1)
  const resume = flightClock(6840)
  resume(0)
  assert.equal(resume(50000), 240 / 6840)
})

test('continuous projection preserves map registration while rotating toward north', () => {
  const map = new Relief({})
  map.height = new Float32Array((topology.W * topology.H) / 4).fill(72)
  const anchor = [1120, 1300]
  let last = 0
  for (let i = 0; i <= 24; i++) {
    map.north = i / 24
    const cam = map.camera(1210, 720)
    assert(cam.tilt > last)
    assert(cam.surface(anchor).every(Number.isFinite))
    assert(cam.surface(anchor)[1] <= cam.surface(anchor, true)[1])
    last = cam.tilt
  }
  const top = map.camera(1210, 720)
  assert.equal(top.tilt, 1)
  assert.equal(top.rot, 0)
  assert.deepEqual(top.surface(anchor), top.surface(anchor, true))
})
test('low motion budget still leaves more than one sample per CSS pixel on a small phone', () => {
  assert(motionDensity(390, 427, 0.4) > 1)
  assert(movingInkDensity(390, 427, 0.4) >= 1.25)
  assert(motionDensity(1120, 730, 0.4) * 1120 > 680)
})
