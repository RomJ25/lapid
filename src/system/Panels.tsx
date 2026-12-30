import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  BellRing,
  CheckCheck,
  TriangleAlert,
  OctagonAlert,
  RadioTower,
  FileText,
  RefreshCw,
  ChartSpline,
  ChevronsUp,
} from 'lucide-react'
import { feedMode, navigateRows, type FeedMode } from '../ui/sidebar'
import { sharedIcon } from '../ui/transition'
import { Glyph } from '../ui/common'
import { catalog, levelText, display, type Category, type Level } from '../config/catalog'
import type { Incident, Summary } from './contract'
import { hourlyClock, dateKey, dayTitle, recentPeriod } from '../insights/time'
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
          <span className="appSymbol" style={sharedIcon(id)}>
            <Glyph index={def?.icon ?? -1} />
          </span>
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
        <small>התרעות לפי שעה {recentPeriod(minutes)}</small>
      </div>
      <div className="launchMiddle">
        <div className="appMatrix">{catalog.map(tile)}</div>
        {tile()}
      </div>
    </section>
  )
}
export function Feed({
  folded,
  category,
  drill,
  pin,
  items: alerts,
  readings,
  preview,
  highlighted,
  inspect,
  minutes,
  available,
  selected,
  select,
  details,
  guide,
  emptyReason,
}: Omit<Info, 'summary'> & {
  folded: boolean
  category?: string
  drill: (i: Incident) => void
  pin: (i: Incident) => void
  items: Incident[]
  readings: Incident[]
  preview: (i?: Incident) => void
  highlighted?: Incident
  inspect: (h: number) => void
  selected?: string
  select: (i: Incident) => void
  details: (i: Incident) => void
  guide: () => void
  emptyReason: string
}) {
  // Jump to the page containing the chosen hour rather than mounting the
  // whole six-month feed when a point near the start of the chart is clicked.
  const [preference, change] = useState<FeedMode>()
  const mode = feedMode(preference, available, alerts.length)
  const browse = mode === 'readings'
  const items = browse ? readings : alerts
  const pageSize = 48
  const [page, go] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const pagingAway = useRef(false)
  const lastPage = Math.max(0, Math.ceil(items.length / pageSize) - 1)
  const current = Math.min(page, lastPage)
  const start = current * pageSize
  const visible = items.slice(start, start + pageSize)
  const index = useMemo(
    () => (selected ? items.findIndex((p) => p.key === selected) : -1),
    [selected, items],
  )
  function switchTo(next: FeedMode) {
    preview()
    change(next)
  }
  function turn(next: number) {
    preview()
    pagingAway.current = index >= 0 && Math.floor(index / pageSize) !== next
    go(next)
    list.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    go(0)
    preview()
  }, [minutes, mode])
  useEffect(() => {
    pagingAway.current = false
  }, [selected, mode])
  useEffect(() => {
    // A poll can insert a newer hour. Respect a user browsing a different page.
    if (!pagingAway.current && index >= 0) go(Math.floor(index / pageSize))
  }, [selected, index, mode])
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0
  }, [current, minutes, mode])
  useEffect(() => {
    if (folded || !selected) return
    list.current?.querySelector('.picked')?.scrollIntoView?.({ block: 'nearest' })
  }, [selected, current, minutes, mode, folded])
  return (
    <aside id="workspace-sidebar" className="side feed" inert={folded} aria-labelledby="feed-title">
      <div className="sideTop">
        <h2 id="feed-title" title={category ?? 'כל הקטגוריות'}>
          {category ?? 'כל הקטגוריות'}
        </h2>
        <small title="הרשימה כוללת את כל התקופה שנבחרה בשעון">{recentPeriod(minutes)}</small>
      </div>
      <div className="feedToggle" role="group" aria-label="תוכן הרשימה">
        <button aria-controls="feed-list" aria-pressed={!browse} onClick={() => switchTo('alerts')}>
          התרעות <bdi dir="ltr">{available ? alerts.length : '—'}</bdi>
        </button>
        <button
          aria-controls="feed-list"
          aria-pressed={browse}
          onClick={() => switchTo('readings')}
        >
          כל המדידות <bdi dir="ltr">{available ? readings.length : '—'}</bdi>
        </button>
      </div>
      <div
        key={mode}
        id="feed-list"
        tabIndex={-1}
        role="region"
        aria-label={
          (browse ? 'כל המדידות' : 'התרעות') + ' ' + recentPeriod(minutes) + ', מהחדש לישן'
        }
        onKeyDown={navigateRows}
        className="scroll feedItems"
        ref={list}
        onPointerLeave={() => preview(undefined)}
      >
        {browse && available && !alerts.length && (
          <div className="empty quiet">
            <CheckCheck />
            <strong>אין חריגות בטווח הנבחר</strong>
          </div>
        )}
        {lastPage > 0 && (
          <div className="feedPage">
            <span role="status">
              <bdi dir="ltr">
                {start + 1}–{start + visible.length}
              </bdi>{' '}
              מתוך {items.length}
            </span>
            {current > 1 && (
              <button onClick={() => turn(0)}>
                <ChevronsUp />
                לראש הרשימה
              </button>
            )}
          </div>
        )}
        {current > 0 && (
          <button className="panelFoot" onClick={() => turn(current - 1)}>
            {browse ? 'מדידות חדשות יותר' : 'התרעות חדשות יותר'}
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
              {browse ? (
                <button
                  data-list-row=""
                  aria-haspopup="dialog"
                  aria-current={active ? 'true' : undefined}
                  className={'sampleRow' + (active ? ' picked' : '')}
                  data-level={p.severity}
                  data-related={highlighted?.key === p.key}
                  onPointerEnter={() => preview(p)}
                  onPointerLeave={() => preview(undefined)}
                  onFocus={() => preview(p)}
                  onBlur={() => preview(undefined)}
                  onClick={() => {
                    pin(p)
                    if (p.severity) details(p)
                    else inspect(p.hour)
                  }}
                >
                  <Glyph index={p.def.icon} small />
                  <span>
                    {p.def.name}
                    <small>{levelText[p.severity]}</small>
                  </span>
                  <span className="reading">
                    <bdi dir="ltr">{display(p.peak, p.def.unit)}</bdi>
                    <time dateTime={new Date(p.hour).toISOString()}>{hourlyClock(p.hour)}</time>
                  </span>
                </button>
              ) : (
                <article
                  className={'event' + (active ? ' picked' : '')}
                  data-level={p.severity}
                  data-related={highlighted?.key === p.key}
                  onPointerEnter={() => preview(p)}
                  onPointerLeave={() => preview(undefined)}
                  onFocus={() => preview(p)}
                  onBlur={() => preview(undefined)}
                >
                  <button
                    className="eventLine"
                    data-list-row=""
                    onClick={() => select(p)}
                    aria-expanded={active}
                  >
                    <span className="severityBadge">
                      <Icon />
                    </span>
                    <span className="eventText">
                      <small>
                        {levelText[p.severity]}
                        {!category && ' · ' + p.def.name}
                      </small>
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
                        סף ההתרעה הוא <bdi dir="ltr">{display(p.def.limits[0], p.def.unit)}</bdi>.
                        {p.severity > 1 && (
                          <>
                            {' '}
                            {levelText[p.severity]} מתחילה ב־
                            <bdi dir="ltr">{display(p.def.limits[p.severity - 1], p.def.unit)}</bdi>
                            .
                          </>
                        )}
                      </p>
                      <div>
                        <button onClick={() => details(p)}>
                          <FileText />
                          פרטים ותו״ל תקשורת
                        </button>
                        {!category && (
                          <button className="drill" onClick={() => drill(p)}>
                            <ChartSpline />
                            לגרף של {p.def.name}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              )}
            </Fragment>
          )
        })}
        {current < lastPage && (
          <button className="panelFoot" onClick={() => turn(current + 1)}>
            {browse ? 'מדידות קודמות' : 'התרעות קודמות'}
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
            {available && <button onClick={() => switchTo('readings')}>לכל המדידות</button>}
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
