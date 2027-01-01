import { useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Focus, Table2 } from 'lucide-react'
import { reading } from '../../config/catalog'
import { DAY, HOUR, MAX_MINUTES, monthToken, stamp, duration } from '../../insights/time'
import { Modal, download, useMore } from '../../ui/common'
import { relative, type Sample } from '../series'
import type { Summary } from '../contract'
import { byHour, lengthOf, type WindowHours } from './model'
import { describe, type ReferenceMap } from './analysis'

const presets: [number, string][] = [
  [180, '3 ש׳'],
  [DAY, 'יממה'],
  [7 * DAY, 'שבוע'],
  [monthToken(1), 'חודש'],
  [MAX_MINUTES, '6 חודשים'],
]
export function nextRange(minutes: number) {
  return presets.find(([n]) => n > minutes)?.[0]
}
export function RangeBar({
  minutes,
  change,
  view,
  zoomed,
  open,
}: {
  minutes: number
  change: (value: number) => void
  view: WindowHours
  zoomed: boolean
  open: () => void
}) {
  return (
    <div className="rangeBar">
      <div className="studyTimes" role="group" aria-label="טווח הזמן">
        {presets.map(([n, text]) => (
          <button
            key={n}
            type="button"
            title={'שינוי טווח הזמן · ' + duration(n)}
            aria-pressed={n === minutes}
            onClick={() => change(n)}
            data-lookback={n}
          >
            {text}
          </button>
        ))}
      </div>
      <bdi className="timeSpan" dir="ltr" data-cropped={zoomed}>
        {stamp(view.from)}
        {view.to > view.from ? ' – ' + stamp(view.to) : ''}
      </bdi>
      <button
        className="studyTable"
        aria-label="טבלת מדידות"
        title="טבלת מדידות וייצוא"
        onClick={open}
      >
        <Table2 />
        <span>טבלה</span>
      </button>
    </div>
  )
}
export function Statistics({
  data,
  limit,
  locate,
  view,
  fitData,
  fitAvailable,
  idle,
}: {
  idle: boolean
  data: Sample[]
  limit: number
  locate: (s: Sample) => void
  view: WindowHours
  fitData: () => void
  fitAvailable: boolean
}) {
  const stats = useMemo(() => describe(data), [data])
  const missing = lengthOf(view) - data.length
  return (
    <div className="statistics" aria-label="סיכום השיאים במקטע המוצג">
      {stats && (
        <>
          <span title="חציון השיאים השעתיים">
            חציון: <bdi dir="ltr">{reading(stats.median, limit)}</bdi>
          </span>
          <span title="הערך הנמוך ביותר ש־95% מהשיאים השעתיים אינם עולים עליו">
            אחוזון 95: <bdi dir="ltr">{reading(stats.p95, limit)}</bdi>
          </span>
          <button
            type="button"
            className="jumpPeak"
            aria-label="מיקוד בשעת השיא"
            title={'מיקוד בשיא · ' + stamp(stats.peak.hour)}
            onClick={() => locate(stats.peak)}
          >
            <Focus />
            שיא: <bdi dir="ltr">{reading(stats.peak.value, limit)}</bdi>
          </button>
          <span className="aboveLimit" data-alert={stats.alerts > 0}>
            שעות עם התרעה: <bdi dir="ltr">{stats.alerts}</bdi>
          </span>
        </>
      )}
      {!idle && missing > 0 && (
        <span className="unmeasured" title="שעות ללא מדידות מסומנות בקווים אלכסוניים">
          <i />
          ללא מדידה: <bdi>{missing}</bdi>
        </span>
      )}
      {fitAvailable && (
        <button className="fitData" onClick={fitData}>
          מיקוד בשעות שנמדדו
        </button>
      )}
    </div>
  )
}
// Fixed decimals keep the points of a column under one another.
const cell = (n: number) => n.toFixed(2)
const pageSize = 48
export function ReadingTable({
  data,
  title,
  unit,
  view,
  refs,
  close,
  inspect,
  combined,
  summary,
  category,
}: {
  data: Sample[]
  title: string
  unit: string
  view: WindowHours
  refs: ReferenceMap
  close: () => void
  inspect: (s: Sample) => void
  combined: boolean
  summary: Summary
  category?: string
}) {
  const [page, turn] = useState(0),
    sheet = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => new Map(data.map((p) => [p.hour, p])), [data])
  const count = lengthOf(view),
    pages = Math.ceil(count / pageSize),
    current = Math.min(page, pages - 1)
  useMore(sheet, current)
  const start = current * pageSize
  const at = (i: number) => view.to - i * HOUR
  function save() {
    const lines = [
      [
        'hour_utc',
        'local_hour',
        'category',
        'peak',
        'unit',
        'mean',
        'checks',
        'threshold',
        'peak_percent_of_limit',
        'typical_low',
        'typical_high',
        'status',
      ],
    ]
    for (let i = 0; i < count; i++) {
      const t = at(i),
        s = rows.get(t),
        b = refs.get(t)
      const readings = combined && s ? byHour(summary, t) : [s?.item]
      for (const r of readings)
        lines.push(
          [
            new Date(t).toISOString(),
            stamp(t),
            r?.category ?? category ?? '',
            r?.peak,
            r?.def.unit,
            r ? r.total / r.checks : undefined,
            r?.checks,
            r?.def.limits[0],
            r ? relative(r) : undefined,
            b?.lo,
            b?.hi,
            r ? (r.severity ? 'alert' : 'ok') : 'missing',
          ].map((v) => (v === undefined ? '' : String(v))),
        )
    }
    const csv = lines
      .map((line) => line.map((v) => '"' + v.replaceAll('"', '""') + '"').join(','))
      .join('\r\n')
    download(
      new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }),
      'Halapid-hours-' + new Date(view.to).toISOString().slice(0, 10) + '.csv',
    )
  }
  return (
    <Modal title={'מדידות לפי שעה · ' + title} close={close}>
      <div className="readingSheet">
        <div className="sheetTools">
          <span>
            שעות עם מדידות ·{' '}
            <bdi dir="ltr">
              {data.length} / {count}
            </bdi>
          </span>
          <button type="button" className="tool" onClick={save}>
            <Download />
            ייצוא CSV
          </button>
        </div>
        <p>
          {combined
            ? 'מוצגת הקטגוריה עם השיא הגבוה ביותר ביחס לסף בכל שעה. לחיצה על שעה תציג את שאר המדידות. קובץ ה־CSV כולל את כל הקטגוריות שנמדדו.'
            : 'הטווח האופייני מחושב לפי השיאים באותה שעה ב־28 הימים הקודמים, בין אחוזון 10 לאחוזון 90. נדרשים לפחות 7 ימי מדידה.'}
        </p>
        <div className="tableScroll" key={current} ref={sheet}>
          <table>
            <thead>
              <tr>
                <th>מועד</th>
                {combined && <th className="categoryCell">קטגוריה</th>}
                <th>שיא שעתי{!combined && ' ·\u00a0' + unit}</th>
                <th>ממוצע</th>
                <th>בדיקות</th>
                <th>אחוז מהסף</th>
                {!combined && <th>טווח אופייני</th>}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: Math.min(pageSize, count - start) }, (_, i) => {
                const h = at(i + start),
                  s = rows.get(h),
                  b = refs.get(h),
                  r = s?.item
                if (!s || !r)
                  return (
                    <tr key={h} data-gap="true">
                      <td dir="ltr">{stamp(h)}</td>
                      <td colSpan={6}>אין מדידה</td>
                    </tr>
                  )
                return (
                  <tr key={h} data-level={r.severity}>
                    <td>
                      <button onClick={() => inspect(s)} dir="ltr">
                        {stamp(h)}
                      </button>
                      {combined && <small>{r.def.name}</small>}
                    </td>
                    {combined && <td className="categoryCell">{r.def.name}</td>}
                    <td dir="ltr">{cell(r.peak)}</td>
                    <td dir="ltr">{cell(r.total / r.checks)}</td>
                    <td>{r.checks}</td>
                    <td dir="ltr" className="tableRatio">
                      {reading(relative(r), 100)}
                    </td>
                    {!combined && <td dir="ltr">{b ? cell(b.lo) + '–' + cell(b.hi) : '—'}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="sheetPaging">
            <button disabled={!current} onClick={() => turn(current - 1)}>
              <ChevronRight />
              שעות מאוחרות יותר
            </button>
            <bdi dir="ltr">
              {current + 1} / {pages}
            </bdi>
            <button disabled={current === pages - 1} onClick={() => turn(current + 1)}>
              שעות מוקדמות יותר
              <ChevronLeft />
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}
