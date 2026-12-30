import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  BellRing,
  CheckCheck,
  TriangleAlert,
  OctagonAlert,
  RadioTower,
  FileText,
  RefreshCw,
} from 'lucide-react'
import { Glyph } from '../ui/common'
import { catalog, levelText, display, type Category, type Level } from '../config/catalog'
import type { Incident, Summary } from './contract'
import { hourlyClock, dateKey, dayTitle, duration } from '../insights/time'
type Info = { summary: Summary; minutes: number; available: boolean }
type Select = (id: string) => void
export function Launcher({ summary, minutes, available, choose }: Info & { choose: Select }) {
  const counts = useMemo(() => {
    const badges = new Map<string, { n: number; highest: Level }>()
    for (const p of summary.alerts)
      for (const id of [p.category, '']) {
        const old = badges.get(id)
        badges.set(id, {
          n: (old?.n || 0) + 1,
          highest: Math.max(old?.highest || 0, p.severity) as Level,
        })
      }
    return badges
  }, [summary])
  function tile(def?: Category) {
    const id = def?.id || '',
      label = def?.name || 'כל הקטגוריות',
      badge = counts.get(id)
    const has = available && (def ? summary.grouped.has(id) : !!summary.grouped.size)
    return (
      <button
        key={id}
        className={'appButton' + (!id ? ' merged' : '')}
        data-category={id}
        data-level={badge?.highest ?? 0}
        onClick={() => choose(id)}
      >
        <div className="appArt">
          <Glyph index={def?.icon ?? -1} />
          <bdi className={badge ? '' : 'zero'}>{has ? (badge?.n ?? 0) : '—'}</bdi>
        </div>
        <span>{label}</span>
      </button>
    )
  }
  return (
    <section className="launcher">
      <div className="launcherHead">
        <h2>ניתוח לפי קטגוריה</h2>
        <small>התרעות לפי שעה · {duration(minutes)}</small>
      </div>
      <div className="launchMiddle">
        <div className="appMatrix">{catalog.map(tile)}</div>
        {tile()}
      </div>
    </section>
  )
}
export function Feed({
  items,
  minutes,
  available,
  selected,
  select,
  details,
  guide,
  emptyReason,
}: Omit<Info, 'summary'> & {
  items: Incident[]
  selected?: string
  select: (i: Incident) => void
  details: (i: Incident) => void
  guide: () => void
  emptyReason: string
}) {
  // Jump to the page containing the chosen hour rather than mounting the
  // whole six-month feed when a point near the start of the chart is clicked.
  const pageSize = 48
  const [page, go] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const lastPage = Math.max(0, Math.ceil(items.length / pageSize) - 1)
  const current = Math.min(page, lastPage)
  const start = current * pageSize
  const visible = items.slice(start, start + pageSize)
  const index = selected ? items.findIndex((p) => p.key === selected) : -1
  useEffect(() => {
    go(0)
  }, [minutes])
  useEffect(() => {
    if (index >= 0) go(Math.floor(index / pageSize))
  }, [selected, index])
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0
    list.current?.querySelector('.picked')?.scrollIntoView?.({ block: 'nearest' })
  }, [selected, current, minutes])
  return (
    <aside className="side feed">
      <div className="sideTop">
        <h2>
          התרעות<bdi>{available ? items.length : '—'}</bdi>
        </h2>
        <small>{duration(minutes)}</small>
      </div>
      <div className="scroll feedItems" ref={list}>
        {current > 0 && (
          <button className="panelFoot" onClick={() => go(current - 1)}>
            התרעות חדשות יותר
          </button>
        )}
        {visible.map((p, i) => {
          const Icon = [BellRing, BellRing, TriangleAlert, OctagonAlert][p.severity]
          const active = selected === p.key
          return (
            <Fragment key={p.key}>
              {(i === 0 || dateKey(visible[i - 1].hour) !== dateKey(p.hour)) && (
                <div className="dateBreak">{dayTitle(p.hour)}</div>
              )}
              <article className={'event' + (active ? ' picked' : '')} data-level={p.severity}>
                <button className="eventLine" onClick={() => select(p)} aria-pressed={active}>
                  <span className="severityBadge">
                    <Icon />
                  </span>
                  <span className="eventText">
                    <small>{levelText[p.severity]}</small>
                    <strong>{p.def.issue}</strong>
                  </span>
                  <span className="reading">
                    <bdi dir="ltr">{display(p.peak, p.def.unit)}</bdi>
                    <time dateTime={new Date(p.hour).toISOString()}>{hourlyClock(p.hour)}</time>
                  </span>
                </button>
                {active && (
                  <div className="inlineDetail">
                    <p>
                      הסף לשעה זו הוא{' '}
                      <bdi dir="ltr">{display(p.def.limits[p.severity - 1], p.def.unit)}</bdi>.{' '}
                      {p.checks === 1 ? 'בוצעה בדיקה אחת.' : 'בוצעו ' + p.checks + ' בדיקות.'}
                    </p>
                    <div>
                      <button onClick={() => details(p)}>
                        <FileText />
                        פרטים ותו״ל תקשורת
                      </button>
                    </div>
                  </div>
                )}
              </article>
            </Fragment>
          )
        })}
        {current < lastPage && (
          <button className="panelFoot" onClick={() => go(current + 1)}>
            התרעות קודמות
          </button>
        )}
        {!items.length && (
          <div className="empty">
            {available ? <CheckCheck /> : <RefreshCw />}
            <strong>{available ? 'אין חריגות בטווח הנבחר' : emptyReason}</strong>
            <span>
              {available
                ? 'הבדיקות שהתקבלו עומדות בספים שהוגדרו.'
                : 'כאן יופיעו תוצאות הבדיקות השעתיות.'}
            </span>
          </div>
        )}
      </div>
      <button className="panelFoot" onClick={guide}>
        <RadioTower />
        תו״ל תקשורת
      </button>
    </aside>
  )
}
