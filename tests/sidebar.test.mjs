import test from 'node:test'
import assert from 'node:assert/strict'
import { nameKey, feedMode } from '../src/ui/sidebar.ts'

test('names tolerate points, punctuation, case and spelling separators', () => {
  assert.equal(nameKey('רָפִיחַ'), nameKey('רפיח'))
  assert.equal(nameKey('דיר־אַל־בַלַח'), nameKey('דיר אל בלח'))
  assert.equal(nameKey('Al–Bálaḥ'), nameKey('AL BALAH'))
  assert.equal(nameKey('غَزَّة'), nameKey('غزة'))
})
test('missing checks differ from a clean measured range and explicit tab choices persist', () => {
  assert.equal(feedMode(undefined, false, 0), 'alerts')
  assert.equal(feedMode(undefined, true, 0), 'readings')
  assert.equal(feedMode(undefined, true, 4), 'alerts')
  for (const mode of ['alerts', 'readings']) {
    for (const [has, n] of [
      [false, 0],
      [true, 0],
      [true, 4],
    ])
      assert.equal(feedMode(mode, has, n), mode)
  }
})
