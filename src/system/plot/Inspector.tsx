import { useState } from 'react'
import { ChartSpline, FileText } from 'lucide-react'
import { type Category, exact, levelText, reading, unitNote } from '../../config/catalog'
import { day, hourlyClock, stamp, HOUR } from '../../insights/time'
import { Glyph, Modal } from '../../ui/common'
import type { Incident, Summary } from '../contract'
import { relative, type Sample } from '../series'
import { axisNumber, byHour } from './model'
import { categoryTint } from '../../ui/art.js'
import { meterScale } from './trackModel'

export function HourInspector({
  hour,
  summary,
  def,
  show,
  close,
}: {
  hour: number
  summary: Summary
  def?: Category
  show: (p: Incident) => void
  close: () => void
}) {
  const at = byHour(summary, hour)
  const items = def ? at.filter((p) => p.category === def.id) : at
  const before = byHour(summary, hour - HOUR)
  const scale = meterScale(items)
  return (
    <Modal title={def?.name ?? 'השוואת קטגוריות'} close={close}>
      <div className="hourInspector">
        <h3>
          {day(hour)} · <bdi dir="ltr">{hourlyClock(hour)}</bdi>
        </h3>
        {!items.length && <p role="status">אין נתונים לשעה שנבחרה בטווח הזמן הנוכחי.</p>}
        {!def && items.length > 0 && (
          <p>אורך הפס מציג את השיא ביחס לסף ההתרעה של אותה קטגוריה. הקו הכתום הוא הסף.</p>
        )}
        {items.map((p) => {
          const ratio = relative(p)
          const prior = before.find((v) => v.category === p.category)
          const delta = prior ? p.peak - prior.peak : undefined
          const color = categoryTint(p.def.icon)
          return (
            <section key={p.key} data-level={p.severity}>
              <header>
                <Glyph index={p.def.icon} small />
                <strong>{p.def.name}</strong>
                <span className="sideSr">{levelText[p.severity]}</span>
                <small>{unitNote(p.def.unit)}</small>
              </header>
              <div className="ratioMeter" dir="ltr" aria-hidden="true">
                <i
                  style={{
                    width: scale.width(p) + '%',
                    background: p.severity ? 'var(--tone)' : color,
                  }}
                />
                <span className="meterLimit" style={{ left: scale.mark + '%' }} />
              </div>
              <dl>
                {[
                  ['שיא', exact(p.peak)],
                  ['סף התרעה', exact(p.def.limits[0])],
                  ['ממוצע', exact(p.total / p.checks)],
                  ['אחוז מהסף', reading(ratio, 100)],
                  ['בדיקות', p.checks],
                  [
                    'לעומת השעה הקודמת',
                    delta === undefined ? '—' : (delta > 0 ? '+' : '') + exact(delta),
                  ],
                ].map(([label, v]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd dir="ltr">{v}</dd>
                  </div>
                ))}
              </dl>
              {!def && (
                <button className="tool" onClick={() => show(p)}>
                  {p.severity ? (
                    <>
                      <FileText />
                      פרטי החריגה
                    </>
                  ) : (
                    <>
                      <ChartSpline />
                      לגרף הקטגוריה
                    </>
                  )}
                </button>
              )}
            </section>
          )
        })}
      </div>
    </Modal>
  )
}
export function BinInspector({
  range,
  limit,
  data,
  open,
  close,
}: {
  range: { lo: number; hi: number }
  limit: number
  data: Sample[]
  open: (s: Sample) => void
  close: () => void
}) {
  const [shown, expand] = useState(48)
  const members = data.filter((p) => p.value >= range.lo && p.value < range.hi).reverse()
  return (
    <Modal title="שעות בטווח הנבחר" close={close}>
      <p>
        שיא שעתי מ־
        <bdi dir="ltr">{axisNumber(range.lo)}</bdi>{' '}
        עד פחות מ־
        <bdi dir="ltr">{axisNumber(range.hi)}</bdi>
      </p>
      <div className="binHours">
        {!members.length && <p role="status">לאחר העדכון אין מדידות בטווח שנבחר.</p>}
        {members.slice(0, shown).map((sample) => (
          <button key={sample.hour} data-level={sample.item.severity} onClick={() => open(sample)}>
            <span>
              <bdi dir="ltr">{stamp(sample.hour)}</bdi>
              <small>{sample.item.def.name}</small>
            </span>
            <span>
              <bdi dir="ltr">{reading(sample.value, limit)}</bdi>
              <span className="sideSr">{levelText[sample.item.severity]}</span>
            </span>
          </button>
        ))}
      </div>
      {shown < members.length && (
        <button className="panelFoot" onClick={() => expand((n) => n + 48)}>
          הצגת שעות נוספות
        </button>
      )}
    </Modal>
  )
}
