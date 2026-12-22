import {
  useState,
  useMemo,
  useRef,
  useLayoutEffect,
  useEffect,
  type CSSProperties,
  type MouseEvent,
  type KeyboardEvent,
} from 'react'
import {
  ChartSpline,
  ChartColumn,
  LayoutGrid,
  ChevronDown,
  ChartNoAxesCombined,
  Clock3,
  ChartLine,
} from 'lucide-react'
import { sharedIcon, transition } from '../ui/transition'
import { Glyph } from '../ui/common'
import { categoryTint } from '../ui/art.js'
import { catalog, display, type Category } from '../config/catalog'
import { hour, HOUR, stamp } from '../insights/time'
import { series, buckets, markerIndices, relative, type Sample } from './series'
import type { Incident, Summary } from './contract'
import { frame, fit, lengthOf, scaleTop, clamp, pick, zoom, type WindowHours } from './plot/model'
import { Curves, Grid, Histogram, Target, Selection } from './plot/Marks'
import { usePlotDrag } from './plot/usePlotDrag'
import { Navigator } from './plot/Navigator'
import { BinInspector } from './plot/Inspector'
import { tracksFor, closestTrack, atHour } from './plot/trackModel'
import { Compare, TrackLegend } from './plot/Compare'
import { useZoomMotion } from './plot/useZoomMotion'

type Props = {
  summary: Summary
  def?: Category
  start: number
  end: number
  selected?: Incident
  choose: (id: string) => void
  back: () => void
  details: (p: Incident) => void
  status: string
  minutes: number
  inspect: (h: number) => void
  preview?: Incident
  link: (i?: Incident) => void
}
function useFrameSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, resize] = useState([760, 350])
  useLayoutEffect(() => {
    const el = ref.current!
    const sync = () => {
      const w = Math.max(225, el.clientWidth),
        h = Math.max(144, el.clientHeight)
      resize((prev) => (prev[0] === w && prev[1] === h ? prev : [w, h]))
    }
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return { ref, width: size[0], height: size[1] }
}

export function Chart({
  summary,
  def,
  start,
  end,
  minutes,
  selected,
  choose,
  back,
  details,
  status,
  inspect,
  preview,
  link,
}: Props) {
  const { ref, width, height } = useFrameSize()
  const [hist, distribution] = useState(false)
  const [avg, showAverage] = useState(true)
  const [includeLimit, showLimit] = useState(false)
  const [cursor, setCursor] = useState<number>()
  const [range, setRange] = useState<{ lo: number; hi: number }>()
  const [focus, setFocus] = useState<WindowHours>()
  const [compare, setCompare] = useState(false)
  const [trackHover, hover] = useState<string>()
  const [lock, lockTrack] = useState<string>()
  const [near, nearTrack] = useState<string>()
  const finish = hour(end)
  const full = useMemo(() => ({ from: start, to: finish }), [start, finish])
  const view = useMemo(() => (focus ? fit(full, focus.from, lengthOf(focus)) : full), [full, focus])
  const prepareZoom = useZoomMotion(ref, view)
  const canCompare = !def && !hist && summary.grouped.size > 1
  const comparing = canCompare && compare
  const tracks = useMemo(
    () => (comparing ? tracksFor(summary, catalog, view) : []),
    [comparing, summary, view],
  )
  const all = useMemo(() => series(summary, def), [summary, def])
  const data = useMemo(
    () => (view === full ? all : all.filter((p) => p.hour >= view.from && p.hour <= view.to)),
    [all, view, full],
  )
  const accent = def ? categoryTint(def.icon) : '#57e4d6'
  const unit = def?.unit ?? '%'
  const threshold = def?.limits[0] ?? 100
  const top = useMemo(
    () => scaleTop(data, threshold, includeLimit),
    [data, threshold, includeLimit],
  )
  const bins = useMemo(() => buckets(data, top), [data, top])
  const yTop = hist ? Math.ceil((Math.max(1, ...bins.map((b) => b.count)) * 1.08) / 4) * 4 : top
  const p = useMemo(() => frame(width, height, view, yTop, hist), [width, height, view, yTop, hist])
  const markers = useMemo(
    () =>
      hist
        ? []
        : markerIndices(data, p.x, p.pitch < 4 ? 14 : p.pitch < 12 ? 6 : 3).filter(
            (i) => p.pitch > 30 || data.length <= 40 || data[i].item.severity,
          ),
    [data, p, hist],
  )
  const step = (p.right - p.left) / 10
  const active = preview ?? selected
  const selectedIndex = active ? data.findIndex((s) => s.hour === active.hour) : -1
  const index = cursor ?? (hist ? -1 : selectedIndex)
  const live = data[index]
  // A selected lower series retains its actual value after the pointer leaves the list.
  const linked =
    cursor === undefined && active && live && !def && live.hour === active.hour ? active : undefined
  const focusId =
    trackHover ??
    (linked
      ? linked.category
      : (lock ?? near ?? (cursor === undefined ? selected?.category : undefined)))
  const focusTrack = tracks.find((t) => t.def.id === focusId && t.samples.length > 0)
  const pinned =
    comparing && lock ? tracks.find((t) => t.def.id === lock && t.samples.length > 0) : undefined
  function resolveTrack(hour: number, y: number) {
    return pinned ? atHour(pinned, hour) : closestTrack(tracks, p, hour, y)
  }
  const trackPoint = live && focusTrack ? atHour(focusTrack, live.hour) : undefined
  const point = hist
    ? undefined
    : comparing && focusTrack
      ? trackPoint
      : linked
        ? { hour: linked.hour, item: linked, value: relative(linked) }
        : live
  const bin = hist ? bins[index] : undefined
  const annotated = point ?? (!hist && !comparing && data.length === 1 ? data[0] : undefined)
  const zoomed = lengthOf(view) < lengthOf(full)
  const toggleLimit = top < threshold || includeLimit
  const label = def?.name ?? 'כל הקטגוריות'
  const studyMode = hist ? 'dist' : 'trend'
  function move(i?: number, y?: number) {
    const next = i === undefined || i < 0 ? undefined : i
    const primary = next === undefined || hist ? undefined : data[next]
    const row =
      !primary || !comparing
        ? primary
        : y !== undefined
          ? resolveTrack(primary.hour, y)
          : pinned
            ? atHour(pinned, primary.hour)
            : primary
    const id = comparing ? row?.item.category : undefined
    if (next === cursor && id === near) return
    nearTrack(id)
    setCursor(next)
    link(row?.item)
  }
  function changeView(v: WindowHours, tracking = false) {
    if (v.from === view.from && v.to === view.to) return
    move()
    prepareZoom(v, tracking)
    setFocus(lengthOf(v) === lengthOf(full) ? undefined : v)
  }
  const drag = usePlotDrag(p, hist || lengthOf(view) <= 2, changeView)
  function mode(next: boolean) {
    if (hist === next) return
    drag.cancel()
    move()
    transition(
      () => {
        setRange(undefined)
        distribution(next)
      },
      { scope: 'plot' },
    )
  }
  function toggleComparison() {
    drag.cancel()
    move()
    hover(undefined)
    lockTrack(undefined)
    transition(() => setCompare(!compare), { scope: 'plot' })
  }
  useEffect(() => {
    setCursor(undefined)
    setRange(undefined)
    nearTrack(undefined)
    hover(undefined)
    lockTrack(undefined)
    link(undefined)
  }, [def, minutes])
  useEffect(() => setFocus(undefined), [minutes])
  useEffect(() => {
    if (!selected) return
    distribution(false)
    setRange(undefined)
    nearTrack(undefined)
    hover(undefined)
    if (lock && selected.category !== lock) lockTrack(undefined)
    setCursor(undefined)
    if (selected.hour < view.from || selected.hour > view.to)
      setFocus(fit(full, selected.hour - Math.floor(lengthOf(view) / 2) * HOUR, lengthOf(view)))
  }, [selected?.key])
  function openSample(sample: Sample) {
    setRange(undefined)
    setCursor(undefined)
    nearTrack(undefined)
    link(undefined)
    if (def && sample.item.severity) {
      distribution(false)
      details(sample.item)
    } else inspect(sample.hour)
  }
  function open(i: number) {
    if (hist) {
      const b = bins[i]
      if (b?.count === 1) openSample(data[b.indices[0]])
      else if (b?.count) setRange({ lo: b.lo, hi: b.hi })
    } else if (data[i]) openSample(data[i])
  }
  function locate(
    e: MouseEvent<SVGSVGElement>,
    touch: boolean,
    box = e.currentTarget.getBoundingClientRect(),
  ) {
    if (!box.width || !box.height) return -1
    const px = ((e.clientX - box.left) * width) / box.width,
      py = ((e.clientY - box.top) * height) / box.height
    if (hist)
      return px >= p.left && px <= p.right && py <= p.bottom + 5
        ? clamp(Math.floor((px - p.left) / step), 0, 9)
        : -1
    return pick(
      p,
      data,
      comparing ? [] : markers,
      px,
      py,
      touch,
      comparing ? resolveTrack : undefined,
    )
  }
  function keys(e: KeyboardEvent<SVGSVGElement>) {
    // Leave browser shortcuts such as page zoom and history navigation alone.
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const max = hist ? 9 : data.length - 1
    const actions: Record<string, () => void> = {
      ArrowLeft: () => move(index < 0 ? max : Math.max(0, index - 1)),
      ArrowRight: () => move(index < 0 ? 0 : Math.min(max, index + 1)),
      Home: () => move(0),
      End: () => move(max),
      Enter: () => open(index < 0 ? 0 : index),
      ' ': () => open(index < 0 ? 0 : index),
      Escape: () => {
        if (drag.brush) drag.cancel()
        else if (cursor !== undefined) move()
        else if (comparing && lock) lockTrack(undefined)
        else changeView(full)
      },
      '+': () => changeView(zoom(full, view, 0.5, point?.hour)),
      '=': () => changeView(zoom(full, view, 0.5, point?.hour)),
      '-': () => changeView(zoom(full, view, 2, point?.hour)),
    }
    if (Object.hasOwn(actions, e.key)) {
      e.preventDefault()
      actions[e.key]()
    }
  }
  useEffect(() => {
    setCursor(undefined)
    nearTrack(undefined)
    link(undefined)
  }, [start])
  const touch = useRef(false)
  return (
    <section
      className="analysis"
      aria-label="ניתוח מדידות"
      style={{ '--accent': accent } as CSSProperties}
    >
      <div className="chart">
        <header className="plotHeader">
          <button className="plotHome" onClick={back} title="קטגוריות" aria-label="קטגוריות">
            <LayoutGrid />
          </button>
          <div className="plotIdentity">
            <span className="plotIcon" style={sharedIcon(def?.id ?? '')}>
              <Glyph index={def?.icon ?? -1} />
            </span>
            <div className="plotTitle">
              <label>
                <strong title={label}>{label}</strong>
                <ChevronDown />
                <select
                  aria-label="בחירת קטגוריה"
                  value={def?.id ?? ''}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">כל הקטגוריות</option>
                  {catalog.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                {hist
                  ? def
                    ? 'התפלגות השיאים'
                    : 'התפלגות השיא היחסי'
                  : def
                    ? 'מדידות לפי שעה'
                    : comparing
                      ? 'שיא בכל קטגוריה ביחס לסף'
                      : 'שיא יחסי לפי שעה'}{' '}
                · <bdi dir="ltr">{unit}</bdi>
              </p>
            </div>
          </div>
          <div className="switch" data-mode={studyMode}>
            <button onClick={() => mode(false)} aria-label="מגמה" title="מגמה" aria-pressed={!hist}>
              <ChartSpline />
              <span>מגמה</span>
            </button>
            <button
              onClick={() => mode(true)}
              aria-label="התפלגות"
              title="התפלגות"
              aria-pressed={hist}
            >
              <ChartColumn />
              <span>התפלגות</span>
            </button>
          </div>
        </header>
        <div className="plotLegend">
          {canCompare && (
            <button
              type="button"
              className="compareToggle"
              onClick={toggleComparison}
              aria-pressed={comparing}
              aria-label="השוואת קווים"
            >
              <ChartLine />
              השוואת קווים
            </button>
          )}
          {!comparing && (
            <span>
              <i className="traceKey" />
              {hist ? 'מספר שעות' : def ? 'שיא שעתי' : 'יחס לסף'}
            </span>
          )}
          {!hist && def && (
            <button
              className="meanKey"
              aria-pressed={avg}
              onClick={() => showAverage(!avg)}
              title="הצגה או הסתרה של הממוצע"
            >
              <i />
              ממוצע
            </button>
          )}
          {!hist && (
            <button
              className="limitKey"
              disabled={!toggleLimit}
              aria-pressed={includeLimit}
              title={toggleLimit ? 'התאמת קנה המידה לסף' : 'סף ההתרעה'}
              onClick={() => showLimit(!includeLimit)}
            >
              <i />
              סף <bdi dir="ltr">{display(threshold, unit)}</bdi>
              {top < threshold && <span>מחוץ לסקאלה</span>}
            </button>
          )}
          {hist && (
            <>
              <span>
                <i className="alertKey" />
                בסף ומעלה
              </span>
              <span>
                שיא ב־<bdi dir="ltr">{unit}</bdi>
              </span>
            </>
          )}
          <div className="coverage" dir="rtl">
            <Clock3 />
            <bdi dir="ltr">
              {data.length} / {lengthOf(view)}
            </bdi>{' '}
            שעות
          </div>
        </div>
        {comparing && (
          <TrackLegend
            tracks={tracks}
            hour={live?.hour}
            active={focusTrack?.def.id}
            locked={lock}
            lock={lockTrack}
            highlight={hover}
          />
        )}
        <div className="plot" data-selecting={!!drag.brush} ref={ref} dir="ltr">
          {data.length ? (
            <>
              <svg
                viewBox={`0 0 ${width} ${height}`}
                width={width}
                height={height}
                className="plotSVG"
                role="group"
                preserveAspectRatio="none"
                tabIndex={0}
                aria-label={
                  (hist
                    ? 'התפלגות שעות. חצים למעבר בין עמודות'
                    : comparing
                      ? 'השוואת קווים באחוזים מהסף. חצים למעבר בין שעות. גרירה להגדלת מקטע'
                      : 'מדידות שעתיות. חצים למעבר בין שעות. גרירה להגדלת מקטע') +
                  '. אנטר לפרטים. פלוס ומינוס להגדלה והקטנה'
                }
                onKeyDown={keys}
                onPointerDown={(e) => {
                  touch.current = e.pointerType === 'touch'
                  drag.start(e)
                }}
                onPointerMove={(e) => {
                  if (drag.track(e)) move()
                  else {
                    const box = e.currentTarget.getBoundingClientRect()
                    move(
                      locate(e, e.pointerType === 'touch', box),
                      comparing && box.height
                        ? ((e.clientY - box.top) * height) / box.height
                        : undefined,
                    )
                  }
                }}
                onPointerUp={(e) => drag.track(e, true)}
                onPointerCancel={drag.cancel}
                onLostPointerCapture={drag.cancel}
                onPointerLeave={() => move()}
                onBlur={() => {
                  drag.cancel()
                  move()
                }}
                onClick={(e) => {
                  if (!drag.skipClick()) open(locate(e, touch.current))
                }}
              >
                <title>
                  {label} · {hist ? 'התפלגות' : 'מגמה'}
                </title>
                <Grid
                  p={p}
                  hist={hist}
                  threshold={threshold}
                  percent={unit === '%'}
                  inspectHour={comparing && !drag.brush ? live?.hour : undefined}
                />
                <g
                  key={studyMode + ':' + (def?.id ?? '') + ':' + minutes + ':' + comparing}
                  className="plotData"
                >
                  {hist ? (
                    <Histogram p={p} accent={accent} bins={bins} hover={index} />
                  ) : comparing ? (
                    <Compare
                      p={p}
                      tracks={tracks}
                      hour={drag.brush ? undefined : live?.hour}
                      active={focusTrack?.def.id}
                    />
                  ) : (
                    <Curves
                      p={p}
                      data={data}
                      threshold={threshold}
                      markers={markers}
                      accent={accent}
                      average={avg && !!def}
                      unit={unit}
                      inspecting={!!annotated || !!drag.brush}
                    />
                  )}
                </g>
                {drag.brush && <Selection p={p} span={drag.brush} accent={accent} />}
                <rect width={width} height={height} fill="none" className="plotHit" />
              </svg>
              {!comparing && (
                <Target
                  p={p}
                  accent={accent}
                  point={drag.brush ? undefined : annotated}
                  origin={linked ? live : undefined}
                  bin={bin}
                  idx={index}
                  unit={unit}
                  threshold={threshold}
                  combined={!def}
                  pinned={!preview && cursor === undefined}
                />
              )}
            </>
          ) : (
            <div dir="rtl" className="empty">
              <ChartNoAxesCombined />
              <strong>{zoomed ? 'אין מדידות במקטע הזה' : status}</strong>
              {zoomed && (
                <button className="tool" onClick={() => changeView(full)}>
                  הצגת כל הטווח
                </button>
              )}
            </div>
          )}
        </div>
        {all.length > 0 && lengthOf(full) > 3 && (
          <Navigator
            full={full}
            view={view}
            data={all}
            accent={accent}
            center={point?.hour}
            onChange={changeView}
          />
        )}
        <footer className="plotFoot">
          <span>
            {drag.brush ? (
              <bdi dir="ltr">
                {stamp(drag.brush.from)} – {stamp(drag.brush.to)}
              </bdi>
            ) : comparing && live ? (
              <>
                {focusTrack?.def.name ?? live.item.def.name}
                <bdi className="focusedValue" dir="ltr">
                  {point ? display(point.item.peak, point.item.def.unit) : '—'}
                </bdi>
              </>
            ) : comparing ? (
              'לחיצה על שם להדגשת הקו · לחיצה בגרף לפרטי השעה'
            ) : annotated ? (
              <>
                <bdi dir="ltr">{stamp(annotated.hour)}</bdi>
                <bdi className="focusedValue" dir="ltr">
                  {display(annotated.value, unit)}
                </bdi>
              </>
            ) : hist ? (
              'לחיצה על עמודה לפירוט השעות'
            ) : def ? (
              lengthOf(view) > 2 ? (
                'לחיצה לפרטי השעה  ·  גרירה להגדלה'
              ) : (
                'לחיצה על נקודה לפרטי השעה'
              )
            ) : lengthOf(view) > 2 ? (
              'לחיצה להשוואה  ·  גרירה להגדלה'
            ) : (
              'לחיצה להשוואת הקטגוריות'
            )}
          </span>
          <bdi dir="ltr">
            {stamp(view.from)}
            {view.to > view.from ? ' – ' + stamp(view.to) : ''}
          </bdi>
        </footer>
      </div>
      {range && (
        <BinInspector
          data={data}
          range={range}
          unit={unit}
          open={openSample}
          close={() => {
            setRange(undefined)
            move()
          }}
        />
      )}
    </section>
  )
}
