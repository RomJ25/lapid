import { useMemo, useState } from 'react'
import { PanelRightOpen, PanelRightClose } from 'lucide-react'
import { Header, type Page } from './ui/Header'
import { CivilMap } from './atlas/CivilMap'
import { windowStart } from './insights/time'
import { categories, type Level } from './config/catalog'
import { useService } from './system/hooks'
import { summarize, type Incident } from './system/contract'
import { Launcher, Feed } from './system/Panels'
import { Chart } from './system/Chart'
import { Guide } from './system/Guide'
export default function App() {
  const status = useService()
  const [page, setPage] = useState<Page>('map')
  const [category, setCategory] = useState('')
  const [selected, select] = useState<string>()
  const [modal, open] = useState<string>()
  const details = (p: Incident) => open(p.key)
  const [folded, fold] = useState(false)
  const [minutes, time] = useState(180)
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
  const current = items.find((p) => p.key === selected)
  const detailItem =
    modal && modal !== 'guide' ? summary.alerts.find((p) => p.key === modal) : undefined
  const isMap = page === 'map',
    launch = page === 'categories'
  function go(next: Page) {
    setPage(next)
    select(undefined)
    fold(false)
  }
  function choose(id: string) {
    setCategory(id)
    go('study')
  }
  function show(p: Incident) {
    setCategory(p.category)
    select(p.key)
  }
  const available = def ? summary.grouped.has(def.id) : !!summary.grouped.size
  const reason = status.failed
    ? 'אין חיבור לשירות'
    : status.updating
      ? 'מתחבר לשירות…'
      : 'טרם התקבלו בדיקות בטווח הנבחר'
  return (
    <div className="shell">
      <Header
        page={page}
        minutes={minutes}
        time={(v) => {
          time(v)
          select(undefined)
        }}
        status={status}
        go={go}
        alerts={summary.alerts.length}
        highest={highest}
        showFeed={() => choose('')}
        openGuide={() => open('guide')}
      />
      <main
        className={
          'desk ' +
          (isMap ? 'geo civil' : launch ? 'graphs launch' : 'graphs') +
          (folded ? ' folded' : '')
        }
      >
        {isMap ? (
          <CivilMap />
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
              status={reason}
              summary={summary}
              def={def}
              start={start}
              end={end}
              selected={current}
              choose={choose}
              back={() => go('categories')}
              details={(p) => {
                show(p)
                details(p)
              }}
            />
            <Feed
              key={category}
              items={items}
              minutes={minutes}
              available={available}
              emptyReason={reason}
              selected={selected}
              select={(p) => (selected === p.key ? select(undefined) : show(p))}
              details={details}
              guide={() => open('guide')}
            />
          </>
        )}
        {!launch && (
          <button
            className="fold glass"
            aria-label={folded ? 'הצגת הרשימה' : 'הסתרת הרשימה'}
            aria-expanded={!folded}
            onClick={() => fold(!folded)}
          >
            {folded ? <PanelRightOpen /> : <PanelRightClose />}
            <span>{isMap ? 'אזורים' : 'התרעות'}</span>
          </button>
        )}
      </main>
      {modal && (
        <Guide
          item={detailItem}
          expired={modal !== 'guide' && !detailItem}
          failedSync={status.failed}
          close={() => open(undefined)}
        />
      )}
    </div>
  )
}
