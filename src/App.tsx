import { MotionCheck } from './ui/MotionCheck'
import { useCallback, useMemo, useState } from 'react'
import { PanelRightOpen, PanelRightClose } from 'lucide-react'
import { Header, type Page } from './ui/Header'
import { CivilMap } from './atlas/CivilMap'
import { windowStart } from './insights/time'
import { categories, type Level } from './config/catalog'
import { useProcedure, useService } from './system/hooks'
import { summarize, type Incident } from './system/contract'
import { Launcher, Feed } from './system/Panels'
import { Chart } from './system/Chart'
import { transition } from './ui/transition'
import { leanHome } from './ui/torchMotion'
import { HourInspector } from './system/plot/Inspector'
import { AlertDetails } from './system/AlertDetails'
import { ProcedurePanel } from './system/Procedure'
import type { Flame } from './ui/Torch'
export default function App() {
  const status = useService()
  return <Workspace status={status} />
}
// The visual workspace accepts the existing service state. An isolated review
// build can exercise the actual components without running a second collector.
type WorkspaceProps = {
  status: ReturnType<typeof useService>
  initial?: { page: Page; category: string; minutes: number; vertical?: boolean }
}
// An alert that a window or the procedure was opened for. Only its key is kept,
// so that its values follow every update. Without one the text is the general one.
type Choice = { category?: string; key?: string }
export function Workspace({ status, initial }: WorkspaceProps) {
  const [page, setPage] = useState<Page>(initial?.page ?? 'map')
  const [category, setCategory] = useState(initial?.category ?? '')
  const [selected, select] = useState<string>()
  const [hovered, highlight] = useState<Incident>()
  const [previewKey, setPreviewKey] = useState<string>()
  const previewHour = (p?: Incident) => setPreviewKey(p?.key)
  const [feedEpoch, resetFeed] = useState(0)
  const [inspection, inspect] = useState<number>()
  const [modal, open] = useState<Choice>()
  // The procedure stands beside the analysis. While it is open, another alert
  // changes its text instead of covering the chart with a window.
  const [procedure, show] = useState<Choice>()
  const details = ({ category, key }: Incident) => (procedure ? show : open)({ category, key })
  const openProcedure = ({ category, key }: Choice = {}) => {
    open(undefined)
    show({ category, key })
  }
  const closeProcedure = useCallback(() => show(undefined), [])
  const [manualFold, fold] = useState(false)
  const [compact, compactFocus] = useState(false)
  const folded = !procedure && (manualFold || (page === 'study' && compact))
  const [minutes, time] = useState(initial?.minutes ?? 180)
  const end = status.snapshot?.asOf ?? Date.now()
  const start = useMemo(() => windowStart(end, minutes), [end, minutes])
  const summary = useMemo(
    () => summarize(status.snapshot?.rows ?? [], start),
    [status.snapshot, start],
  )
  const highest = summary.alerts.reduce<Level>((n, i) => (i.severity > n ? i.severity : n), 0)
  const items = useMemo(
    () => (category ? summary.alerts.filter((p) => p.category === category) : summary.alerts),
    [summary, category],
  )
  const def = categories.get(category)
  const readings = useMemo(() => {
    if (page !== 'study') return []
    if (category) return [...(summary.grouped.get(category) ?? [])].reverse()
    return [...summary.grouped.values()]
      .flat()
      .sort(
        (a, b) =>
          b.hour - a.hour || b.severity - a.severity || a.category.localeCompare(b.category),
      )
  }, [summary, category, page])
  // Resolve both links against the same current snapshot, including after a refresh.
  const byKey = useMemo(() => new Map(readings.map((p) => [p.key, p])), [readings])
  const current = selected ? byKey.get(selected) : undefined
  const preview = previewKey ? byKey.get(previewKey) : undefined
  const alertOf = (choice?: Choice) =>
    choice?.key ? summary.alerts.find((p) => p.key === choice.key) : undefined
  const source = useProcedure(!!procedure, !!current?.severity)
  const isMap = page === 'map',
    launch = page === 'categories'
  function go(next: Page, id?: string, reopen = false) {
    if (next === page && (id === undefined || id === category) && page !== 'study') return
    const carry =
      launch && next === 'study'
        ? id
        : page === 'study' && next === 'categories'
          ? category
          : undefined
    // Between the map and the analysis the torch leans with the move.
    if (isMap !== (next === 'map')) leanHome(isMap ? -1 : 1)
    transition(
      () => {
        setPage(next)
        if (id !== undefined) setCategory(id)
        select(undefined)
        previewHour(undefined)
        highlight(undefined)
        inspect(undefined)
        show(undefined)
        if (reopen) resetFeed((v) => v + 1)
        if (reopen || next !== page) {
          fold(false)
          compactFocus(false)
        }
      },
      { scope: next === page ? 'plot' : 'scene', carry },
    )
  }
  function choose(id: string) {
    go('study', id)
  }
  function pin(p?: Incident) {
    previewHour(undefined)
    highlight(undefined)
    select(p?.key)
  }
  function focusOn(p: Incident) {
    pin(p)
    setCategory(p.category)
  }
  function setTime(v: number) {
    previewHour(undefined)
    highlight(undefined)
    time(v)
    select(undefined)
  }
  const foldTitle = (folded ? 'הצגת ' : 'הסתרת ') + (isMap ? 'רשימת המחוזות' : 'התרעות ומדידות')
  const available = def ? summary.grouped.has(def.id) : !!summary.grouped.size
  const reason = status.failed
    ? 'אין חיבור לשירות'
    : status.updating
      ? 'מתחבר לשירות…'
      : 'טרם התקבלו בדיקות בטווח הנבחר'
  const flame: Flame | undefined = status.failed
    ? 'ember'
    : status.snapshot
      ? undefined
      : 'kindling'
  return (
    <div className="shell">
      <MotionCheck />
      <Header
        page={page}
        minutes={minutes}
        time={setTime}
        status={status}
        go={go}
        alerts={summary.alerts.length}
        highest={highest}
        showFeed={() => go('study', '', true)}
        openProcedure={() => openProcedure()}
      />
      <main
        data-page={page}
        className={
          'desk ' +
          (isMap ? 'geo civil' : launch ? 'graphs launch' : 'graphs') +
          (folded ? ' folded' : '') +
          (procedure ? ' withProcedure' : '')
        }
      >
        {isMap ? (
          <CivilMap folded={folded || !!procedure} />
        ) : launch ? (
          <Launcher
            summary={summary}
            choose={choose}
            minutes={minutes}
            available={!!status.snapshot}
          />
        ) : (
          <>
            <Chart
              compactFocus={compactFocus}
              initialVertical={initial?.vertical}
              changeTime={setTime}
              history={status.snapshot?.rows}
              status={reason}
              flame={flame}
              minutes={minutes}
              preview={preview}
              link={highlight}
              inspect={inspect}
              summary={summary}
              def={def}
              start={start}
              end={end}
              selected={current}
              choose={choose}
              back={() => go('categories')}
              details={(p) => {
                pin(p)
                details(p)
              }}
            />
            <Feed
              key={category + '/' + feedEpoch}
              folded={folded || !!procedure}
              category={def?.name}
              drill={(p) => transition(() => focusOn(p), { scope: 'plot' })}
              pin={pin}
              items={items}
              readings={readings}
              preview={previewHour}
              highlighted={hovered}
              inspect={inspect}
              minutes={minutes}
              available={available}
              emptyReason={reason}
              selected={current?.key}
              select={(p) => pin(selected === p.key ? undefined : p)}
              details={details}
              procedure={openProcedure}
            />
          </>
        )}
        {procedure && (
          <ProcedurePanel
            category={procedure.category}
            item={alertOf(procedure)}
            source={source}
            close={closeProcedure}
          />
        )}
        {!launch && !procedure && (
          <button
            className="fold glass"
            aria-label={foldTitle}
            title={foldTitle}
            aria-controls="workspace-sidebar"
            aria-expanded={!folded}
            onClick={() => {
              previewHour(undefined)
              highlight(undefined)
              compactFocus(false)
              fold(!folded)
            }}
          >
            {folded ? <PanelRightOpen /> : <PanelRightClose />}
            <span>{isMap ? 'אזורים' : 'התרעות'}</span>
          </button>
        )}
      </main>
      {inspection !== undefined && (
        <HourInspector
          hour={inspection}
          summary={summary}
          def={def}
          show={(p) => {
            inspect(undefined)
            focusOn(p)
            if (p.severity) details(p)
          }}
          close={() => inspect(undefined)}
        />
      )}
      {modal && (
        <AlertDetails
          item={alertOf(modal)}
          failedSync={status.failed}
          procedure={() => openProcedure(modal)}
          close={() => open(undefined)}
        />
      )}
    </div>
  )
}
