export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * 60
export const zone = 'Asia/Jerusalem'
const calendarParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
})
const formatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('he-IL', { ...options, timeZone: zone })
const hm = formatter({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const long = formatter({ year: 'numeric', month: 'short', day: 'numeric' })
const weekday = formatter({ weekday: 'long', day: 'numeric', month: 'long' })
const calendar = formatter({ day: '2-digit', month: '2-digit' })
export const day = (ts: number) => long.format(ts)
export const clock = (ts: number) => hm.format(ts)
export const dayTitle = (ts: number) => weekday.format(ts)
export const dateKey = (ts: number) => calendar.format(ts)
export function hourlyClock(ts: number) {
  const t = clock(ts)
  if (clock(ts - HOUR) === t) return t + ' ב׳'
  if (clock(ts + HOUR) === t) return t + ' א׳'
  return t
}
export const stamp = (ts: number) => dateKey(ts) + ' · ' + hourlyClock(ts)
export const hour = (ts: number) => Math.floor(ts / HOUR) * HOUR
// Calendar subtraction at the local wall clock. Clamp the date, resolve the
// earlier occurrence at a fall-back, and advance through a missing spring hour.
function civil(ts: number) {
  const p = Object.fromEntries(
    calendarParts.formatToParts(ts).map((x) => [x.type, Number(x.value)]),
  )
  return Date.UTC(p.year, p.month - 1, p.day, p.hour)
}
function calendarEdge(ts: number, months: number, retention: boolean) {
  const local = new Date(civil(ts)),
    y = local.getUTCFullYear(),
    m = local.getUTCMonth() - months
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  const d = Math.min(local.getUTCDate(), last)
  // Aug 28, 29, 30 and 31 can all map to Feb 28. Even at 23:00 the
  // next midnight can bring that morning back into the visible range.
  const repeated =
    d === last && local.getUTCDate() < new Date(Date.UTC(y, m + months + 1, 0)).getUTCDate()
  const wanted = Date.UTC(y, m, d, retention && repeated ? 0 : local.getUTCHours())
  const offsets = [-1, 1].map((i) => {
    const t = wanted + i * 24 * HOUR
    return civil(t) - t
  })
  const choices = offsets.map((offset) => wanted - offset).sort((a, b) => a - b)
  return choices.find((x) => civil(x) === wanted) ?? choices[1]
}
// Every local midnight inside a span. A civil day lasts 23 or 25 hours when the
// clock changes, so step a day at a time and settle on the hour that reads 00:00.
export function midnights(from: number, to: number) {
  const local = (ts: number) => new Date(civil(ts)).getUTCHours()
  const found: { at: number; date: Date }[] = []
  let t = Math.ceil(from / HOUR) * HOUR
  while (t <= to && local(t)) t += HOUR
  while (t <= to) {
    found.push({ at: t, date: new Date(civil(t)) })
    t += 24 * HOUR
    const off = local(t)
    t += off > 12 ? (24 - off) * HOUR : -off * HOUR
  }
  return found
}
export const monthEdge = (ts: number, months: number) => calendarEdge(ts, months, false)
export const purgeBefore = (ts: number) => calendarEdge(ts, 6, true)
// Fixed minute values select whole hourly bins including the current hour.
// Month tokens are display selectors, never literal 30-day windows.
export const monthToken = (m: number) => m * 30 * DAY
export const MAX_MINUTES = monthToken(6)
export const stops = [
  ...Array.from({ length: 24 }, (_, i) => (i + 1) * 60),
  ...Array.from({ length: 26 }, (_, i) => (i + 2) * DAY),
  ...Array.from({ length: 6 }, (_, i) => monthToken(i + 1)),
]
export const presets = [
  60,
  180,
  720,
  DAY,
  7 * DAY,
  14 * DAY,
  monthToken(1),
  monthToken(3),
  monthToken(6),
]
export function windowStart(end: number, n: number) {
  if (!stops.includes(n)) throw Error('Unknown time selection')
  return n >= monthToken(1) ? monthEdge(end, n / monthToken(1)) : hour(end) - (n - 60) * MINUTE
}
export function duration(n: number) {
  if (n >= monthToken(1))
    return ['', 'חודש', 'חודשיים', '3 חודשים', '4 חודשים', '5 חודשים', '6 חודשים'][
      n / monthToken(1)
    ]
  if (n === 60) return 'שעה'
  if (n === 120) return 'שעתיים'
  if (n < DAY) return n / 60 + ' שעות'
  if (n === DAY) return 'יממה'
  if (n === 2 * DAY) return 'יומיים'
  if (n === 7 * DAY) return 'שבוע'
  if (n === 14 * DAY) return 'שבועיים'
  return n / DAY + ' ימים'
}
// Hebrew time spans used in a sentence, as opposed to the short clock labels.
export function recentPeriod(n: number) {
  if (n === 60) return 'בשעה האחרונה'
  if (n === 120) return 'בשעתיים האחרונות'
  if (n < DAY) return 'ב־' + n / 60 + ' השעות האחרונות'
  if (n === DAY) return 'ביממה האחרונה'
  if (n === 2 * DAY) return 'ביומיים האחרונים'
  if (n === 7 * DAY) return 'בשבוע האחרון'
  if (n === 14 * DAY) return 'בשבועיים האחרונים'
  if (n < monthToken(1)) return 'ב־' + n / DAY + ' הימים האחרונים'
  if (n === monthToken(1)) return 'בחודש האחרון'
  if (n === monthToken(2)) return 'בחודשיים האחרונים'
  return 'ב־' + n / monthToken(1) + ' החודשים האחרונים'
}
export const compactDuration = duration
export function dialIndex(x: number, y: number) {
  const angle = (Math.atan2(x, -y) * 180) / Math.PI
  return Math.max(
    0,
    Math.min(stops.length - 1, Math.round(((angle + 136) / 272) * (stops.length - 1))),
  )
}
