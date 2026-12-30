import assert from 'node:assert/strict'
import test from 'node:test'
import {
  clock,
  hourlyClock,
  monthEdge,
  stops,
  presets,
  windowStart,
  MAX_MINUTES,
  HOUR,
  DAY,
  hour,
  duration,
  recentPeriod,
  dialIndex,
} from '../src/insights/time.ts'
const iso = (date) => new Date(date).toISOString()
test('calendar months clamp end dates and maintain the local Israel hour', () => {
  assert.equal(iso(monthEdge(Date.parse('2024-08-31T09:41:00Z'), 6)), '2024-02-29T10:00:00.000Z')
  assert.equal(iso(monthEdge(Date.parse('2025-08-31T09:41:00Z'), 6)), '2025-02-28T10:00:00.000Z')
  assert.equal(
    iso(windowStart(Date.parse('2026-12-21T07:10:30Z'), MAX_MINUTES)),
    '2026-06-21T06:00:00.000Z',
  )
  assert.equal(duration(MAX_MINUTES), '6 חודשים')
})
test('repeated fall-back hours have different display names and different UTC bins', () => {
  const before = Date.parse('2026-10-24T22:00:00Z')
  assert.equal(clock(before), clock(before + HOUR))
  assert.notEqual(hourlyClock(before), hourlyClock(before + HOUR))
  assert.equal(windowStart(before + HOUR, 120), before)
})
test('spring gap normalizes to the next civil hour', () => {
  const at = monthEdge(Date.parse('2026-09-26T23:00:00Z'), 6)
  assert.equal(clock(at), '03:00')
})
test('hourly time windows include the open hour once', () => {
  const now = Date.parse('2026-04-13T15:32:00Z')
  for (const n of [60, 180, DAY, DAY * 14])
    assert.equal((hour(now) - windowStart(now, n)) / HOUR + 1, n / 60)
  assert.throws(() => windowStart(now, 5))
})
test('dial round-trips every detent, including keyboard bounds and preset positions', () => {
  assert(presets.every((n) => stops.includes(n)))
  assert.equal(stops.at(-1), MAX_MINUTES)
  stops.forEach((v, i) => {
    assert(!i || stops[i - 1] < v)
    const a = ((-136 + (272 * i) / (stops.length - 1)) * Math.PI) / 180
    assert.equal(dialIndex(Math.sin(a), -Math.cos(a)), i)
  })
})

test('Hebrew lookback copy covers singular, dual and full calendar ranges', () => {
  assert.deepEqual(
    [60, 120, 180, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 20 * DAY, 30 * DAY, 60 * DAY, MAX_MINUTES].map(
      recentPeriod,
    ),
    [
      'בשעה האחרונה',
      'בשעתיים האחרונות',
      'ב־3 השעות האחרונות',
      'ביממה האחרונה',
      'ביומיים האחרונים',
      'בשבוע האחרון',
      'בשבועיים האחרונים',
      'ב־20 הימים האחרונים',
      'בחודש האחרון',
      'בחודשיים האחרונים',
      'ב־6 החודשים האחרונים',
    ],
  )
  for (const n of stops) assert(!/undefined|NaN/.test(recentPeriod(n)))
})
