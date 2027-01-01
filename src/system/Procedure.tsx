import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, RefreshCw, X } from 'lucide-react'
import { categories, exact, levelText, reading } from '../config/catalog'
import { procedureTitle } from '../config/procedure'
import { clock, dateKey, day, hourlyClock } from '../insights/time'
import { Torch } from '../ui/Torch'
import { keepFlame, landFlame, passFlame } from '../ui/torchMotion'
import { reducedMotion } from '../ui/preference'
import { procedureFor, type Incident } from './contract'
import type { useProcedure } from './hooks'
import { readLines } from './lines'

// The one action of an alert. It looks the same on the card and in the details.
export function ProcedureButton({ open }: { open: () => void }) {
  const mark = useRef<HTMLSpanElement>(null)
  return (
    <button
      type="button"
      className="procedureCall"
      onClick={() => {
        keepFlame('procedure', mark.current!)
        open()
      }}
    >
      <span className="procedureMark" ref={mark}>
        <Torch alive />
      </span>
      <span>{procedureTitle}</span>
      <ChevronLeft />
    </button>
  )
}
const moment = (t: number) => (dateKey(t) === dateKey(Date.now()) ? '' : day(t) + ' ') + clock(t)

// Lines that were not there in the previous reading of the same text, and when
// the text last changed while it was on screen.
function useFresh(id: string, text: string | undefined) {
  const lines = useMemo(() => readLines(text ?? ''), [text])
  const before = useRef<{ id: string; text: string; keys: Set<string> } | undefined>(undefined)
  const [change, mark] = useState<{ keys: Set<string>; at?: number }>({ keys: new Set() })
  useLayoutEffect(() => {
    if (text === undefined) return
    const old = before.current
    if (old?.id === id && old.text === text) return
    before.current = { id, text, keys: new Set(lines.map((l) => l.key)) }
    const same = old?.id === id
    const keys = lines.map((l) => l.key).filter((k) => same && !old.keys.has(k))
    mark({ keys: new Set(keys), at: same ? Date.now() : undefined })
  }, [id, text, lines])
  return { lines, change }
}
export function ProcedurePanel({
  category,
  item,
  source,
  close,
}: {
  category?: string
  item?: Incident
  source: ReturnType<typeof useProcedure>
  close: () => void
}) {
  const { data, failed, busy, refresh } = source
  const def = category ? categories.get(category) : undefined
  const panel = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const opener = useRef<Element | null>(null)
  const text = data && procedureFor(data, category)
  const { lines, change } = useFresh(category ?? '', text)
  const [leaving, leave] = useState(false)
  useLayoutEffect(() => {
    opener.current = document.activeElement
    body.current?.focus({ preventScroll: true })
    passFlame('procedure', panel.current!.querySelector<HTMLElement>('header .torch'))
  }, [])
  // The list underneath is usable again only after the panel has left the page.
  useEffect(
    () => () => {
      landFlame()
      const now = document.activeElement
      if (now && now !== document.body) return
      // Another alert may have been chosen meanwhile. Its card then takes over.
      const back = opener.current?.isConnected
        ? opener.current
        : document.querySelector('.picked .procedureCall')
      if (back instanceof HTMLElement || back instanceof SVGElement)
        back.focus({ preventScroll: true })
    },
    [],
  )
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [category])
  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(close, 190)
    return () => window.clearTimeout(timer)
  }, [leaving, close])
  const end = () => (reducedMotion() ? close() : leave(true))
  const away = failed || data?.stale
  return (
    <section
      ref={panel}
      className="procedure"
      role="dialog"
      aria-labelledby="procedure-title"
      data-leaving={leaving}
      data-level={item?.severity}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        end()
      }}
    >
      <header>
        <Torch state={busy ? 'kindling' : away ? 'ember' : 'lit'} alive />
        <div>
          <h2 id="procedure-title">{procedureTitle}</h2>
          {def && <small>{def.name}</small>}
        </div>
        <button className="square" aria-label="סגירת הנוהל" title="סגירת הנוהל" onClick={end}>
          <X />
        </button>
      </header>
      {item && (
        <p className="procedureFacts">
          <span className="sideSr">{levelText[item.severity]}. </span>
          <bdi dir="ltr">{reading(item.peak, item.def.limits[0])}</bdi>
          <span>
            סף <bdi dir="ltr">{exact(item.def.limits[0])}</bdi>
          </span>
          <time dateTime={new Date(item.hour).toISOString()}>
            {day(item.hour)} · <bdi dir="ltr">{hourlyClock(item.hour)}</bdi>
          </time>
        </p>
      )}
      <div
        className="procedureText"
        ref={body}
        tabIndex={0}
        role="group"
        aria-label={'הטקסט של ' + procedureTitle}
        aria-busy={busy && !data}
      >
        {text ? (
          <div key={category ?? ''} className="procedureLines">
            {lines.map((l) => (
              <p
                key={l.key}
                data-kind={l.kind}
                data-gap={l.gap}
                data-fresh={change.keys.has(l.key)}
              >
                {l.mark && <b>{l.mark}</b>}
                <span>{l.text}</span>
              </p>
            ))}
          </div>
        ) : (
          <div className="empty" role={failed ? 'alert' : 'status'}>
            <strong>
              {data ? 'אין טקסט לקטגוריה הזאת' : failed ? 'הטקסט לא זמין כרגע' : 'קורא את הטקסט…'}
            </strong>
            {failed && !data && <span>מקור הטקסט לא ענה. הניסיון חוזר כל חצי דקה.</span>}
          </div>
        )}
      </div>
      <footer data-away={away && !!data}>
        <span>
          {!data ? (
            ''
          ) : data.sample ? (
            <>
              <strong>נוסח לדוגמה</strong> מקור הטקסט עוד לא הוגדר
            </>
          ) : (
            <>
              {away ? 'המקור לא זמין. מוצג הטקסט מ־' : 'נקרא ב־'}
              <bdi>{moment(data.readAt)}</bdi>
            </>
          )}
        </span>
        <button className="procedureRefresh" data-busy={busy} onClick={refresh}>
          <RefreshCw />
          רענון
        </button>
      </footer>
      <span className="sideSr" role="status">
        {change.at ? 'הטקסט עודכן ב־' + clock(change.at) : ''}
      </span>
    </section>
  )
}
