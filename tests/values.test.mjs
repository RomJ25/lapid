import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, exact, reading, readingSpan, unitNote, level } from '../src/config/catalog.ts'

test('readings are short, have no unit and keep the decimals that small values need', () => {
  const cases = [
    [908.87, '909'],
    [96.5, '97'],
    [45, '45'],
    [1.96, '1.96'],
    [0.5, '0.5'],
    [0, '0'],
    [-142.4, '-142'],
    [1371.23, '1371'],
  ]
  for (const [value, text] of cases) assert.equal(reading(value), text)
  assert.equal(exact(908.8749), '908.87')
  assert.equal(exact(250), '250')
  assert.equal(readingSpan(70.39, 145.08), '70–145')
})
test('a rounded reading never lands on the other side of its alert limit', () => {
  assert.equal(reading(249.6, 250), '249.6')
  assert.equal(reading(249.996, 250), '249.99')
  assert.equal(reading(99.99999, 100), '99.99')
  assert.equal(reading(250, 250), '250')
  assert.equal(reading(0.9999, 1), '0.99')
  assert.equal(reading(12.4, 12.4), '12.4')
  for (const def of catalog)
    for (const limit of def.limits)
      for (const delta of [-1, -0.4, -0.03, -0.0004, 0, 0.0004, 0.03, 0.4, 1]) {
        const value = limit + delta
        if (value < 0) continue
        const shown = Number(reading(value, limit))
        assert.equal(shown < limit, value < limit, def.id + ' ' + value + ' → ' + shown)
      }
})
test('every catalog unit is named once in words for the details dialog', () => {
  for (const def of catalog) assert.match(unitNote(def.unit), /^הערכים ב/)
  assert.equal(level(catalog[0], catalog[0].limits[0]), 1)
})
