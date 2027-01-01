/** Stable identifiers are persisted. A measurement that changes units or meaning needs a new ID. */
export type Metric = 'databaseMs' | 'missingFilesPct' | 'missingHebrewPct' | 'clientKiB'
export interface Category {
  id: string
  name: string
  icon: number
  metric: Metric
  unit: 'ms' | '%' | 'KiB'
  limits: readonly [number, number, number]
  issue: string
  description: string
}
export const catalog: readonly Category[] = [
  {
    id: 'database',
    name: 'זמן תגובה',
    icon: 0,
    metric: 'databaseMs',
    unit: 'ms',
    limits: [250, 700, 2000],
    issue: 'זמן תגובה גבוה',
    description: 'משך הזמן שנדרש לשרת לקרוא את נתוני הבדיקות מבסיס הנתונים.',
  },
  {
    id: 'assets',
    name: 'קובצי מערכת',
    icon: 1,
    metric: 'missingFilesPct',
    unit: '%',
    limits: [1, 10, 25],
    issue: 'חסרים קובצי מערכת',
    description: 'שיעור קובצי הממשק, הגופנים והתמונות החסרים או הריקים בחבילת היישום.',
  },
  {
    id: 'labels',
    name: 'שמות בעברית',
    icon: 2,
    metric: 'missingHebrewPct',
    unit: '%',
    limits: [1, 15, 40],
    issue: 'חסרים שמות בעברית',
    description: 'שיעור הרשומות ללא שם עברי מפורש בקובץ הגבולות, לפני השלמה מהמילון.',
  },
  {
    id: 'client',
    name: 'משקל הממשק',
    icon: 3,
    metric: 'clientKiB',
    unit: 'KiB',
    limits: [512, 850, 1536],
    issue: 'חבילת הממשק גדולה מהיעד',
    description: 'גודל קוד הממשק וקובץ העיצוב לפני דחיסה, ללא תמונות וגופנים.',
  },
]
export function checkCatalog(entries: readonly Category[]) {
  const ids = new Set<string>()
  if (!entries.length || entries.length > 48) throw Error('Catalog must have 1–48 entries')
  for (const c of entries) {
    if (
      !/^[a-z][a-z0-9-]{1,44}$/.test(c.id) ||
      ids.has(c.id) ||
      !c.name.trim() ||
      !c.issue.trim() ||
      !c.description.trim() ||
      c.name.trim().length > 64 ||
      c.limits.some((n) => typeof n !== 'number' || n < 0.01) ||
      (c.unit === '%' && c.limits[2] > 100) ||
      !Number.isInteger(c.icon) ||
      c.icon < 0 ||
      c.icon > 7
    )
      throw Error('Invalid category: ' + c.id)
    if (
      c.limits.length !== 3 ||
      !c.limits.every((n, i) => Number.isFinite(n) && n > (i ? c.limits[i - 1] : 0))
    )
      throw Error('Invalid limits: ' + c.id)
    if (
      c.unit !==
      (
        { databaseMs: 'ms', clientKiB: 'KiB', missingFilesPct: '%', missingHebrewPct: '%' } as const
      )[c.metric]
    )
      throw Error('Invalid unit: ' + c.id)
    ids.add(c.id)
  }
}
checkCatalog(catalog)
export const categories = new Map(catalog.map((c) => [c.id, c]))
export type Level = 0 | 1 | 2 | 3
export const levelText = ['תקין', 'לתשומת לב', 'חריגה חמורה', 'חריגה קריטית'] as const
export function level(c: Category, peak: number): Level {
  const [first, second, third] = c.limits
  return peak >= third ? 3 : peak >= second ? 2 : peak >= first ? 1 : 0
}
// Values stand alone on screen. Each surface names the unit once, in its heading.
export const unitNote = (unit: Category['unit']) =>
  ({ ms: 'הערכים במילישניות', '%': 'הערכים באחוזים', KiB: 'הערכים ב־KiB' })[unit]
const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)))
export const exact = (n: number) => trim(n, 2)
// A reading for a glance. Rounding never moves a value to the other side of
// its alert limit: 249.6 with a limit of 250 keeps the decimal that matters.
export function reading(n: number, limit?: number) {
  const first = Math.abs(n) >= 10 ? 0 : 2
  if (limit === undefined) return trim(n, first)
  for (let digits = first; digits <= 2; digits++) {
    const text = trim(n, digits)
    if (Number(text) < limit === n < limit) return text
  }
  return exact((n < limit ? Math.floor(n * 100) : Math.ceil(n * 100)) / 100)
}
export const readingSpan = (lo: number, hi: number) => reading(lo) + '–' + reading(hi)
