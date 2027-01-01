import {
  useState,
  useId,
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
  MoveVertical,
} from 'lucide-react'
import { sharedIcon, transition } from '../ui/transition'
import { Glyph } from '../ui/common'
import { Torch, useArrival, type Flame } from '../ui/Torch'
import { categoryTint } from '../ui/art.js'
import { catalog, exact, reading, type Category } from '../config/catalog'
import { hour, HOUR, stamp, duration } from '../insights/time'
import { series, buckets, markerIndices, relative, type Sample } from './series'
import type { Incident, Summary, Row } from './contract'
import { frame, fit, lengthOf, scaleTop, clamp, pick, zoom, type WindowHours } from './plot/model'
import { Curves, Grid, Histogram, Target, Selection } from './plot/Marks'
import { useValueMotion } from './plot/useZoomMotion'
import { usePlotDrag } from './plot/usePlotDrag'
import { Navigator } from './plot/Navigator'
import { BinInspector } from './plot/Inspector'
import { tracksFor, closestTrack, atHour } from './plot/trackModel'
import { Compare, TrackLegend } from './plot/Compare'
import { observeSize } from '../ui/playback'
import { usePlotWindow, usePlotWheel, around } from './plot/usePlotWindow'
import { RangeBar, Statistics, ReadingTable, nextRange } from './plot/StudyTools'
import {
  groupSamples,
  references,
  resolution,
  observedWindow,
  type ReferenceMap,
} from './plot/analysis'
import { ContextLayer } from './plot/DetailLayers'
import { VerticalOverview, ValueAxis, EdgeMarks } from './plot/ValueControls'
import { edges, verticalDomain, type VerticalRequest } from './plot/vertical'
const emptyReferences: ReferenceMap = new Map()

type Props = {
  summary: Summary
  changeTime: (minutes: number) => void
  history?: Row[]
  initialVertical?: boolean
  compactFocus: (on: boolean) => void
  def?: Category
  start: number
  end: number
  selected?: Incident
  choose: (id: string) => void
  back: () => void
  details: (p: Incident) => void
  status: string
  flame?: Flame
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
    return observeSize(el, sync)
  }, [])
  return { ref, width: size[0], height: size[1] }
}

export function Chart({
  summary,
  changeTime,
  history,
  initialVertical,
  compactFocus,
  def,
  start,
  end,
  minutes,
  selected,
  choose,
  back,
  details,
  status,
  flame,
  inspect,
  preview,
  link,
}: Props) {
  const { ref, width, height } = useFrameSize()
  const [hist, distribution] = useState(false)
  const [avg, showAverage] = useState(true)
  const [rootScale, setRootScale] = useState(false)
  const [vertical, chooseVertical] = useState<VerticalRequest | null>(
    initialVertical ? 'center' : null,
  )
  const clipId = 'window' + useId().replace(/\W/g, '')
  const [includeLimit, showLimit] = useState(false)
  const [cursor, setCursor] = useState<number>()
  const [range, setRange] = useState<{ lo: number; hi: number }>()
  const [showTable, setTable] = useState(false)
  const [typical, setTypical] = useState(true)
  const [peakHour, markPeak] = useState<number>()
  const [compare, setCompare] = useState(false)
  const [trackHover, hover] = useState<string>()
  const [lock, lockTrack] = useState<string>()
  const [near, nearTrack] = useState<string>()
  const finish = hour(end)
  const full = useMemo(() => ({ from: start, to: finish }), [start, finish])
  const { view, update, undo, begin } = usePlotWindow(ref, full, minutes)
  const refs = useMemo(
    () => (def && history ? references(history, def.id, start) : emptyReferences),
    [history, def, start],
  )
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
  // Before the first reading there is nothing to measure, click or drag.
  const idle = !all.length
  useArrival('chart', !idle)
  const observed = useMemo(() => observedWindow(all, full), [all, full])
  const fitAvailable =
    !!all.length && lengthOf(observed) < lengthOf(full) && lengthOf(observed) < lengthOf(view)
  const anchor = useMemo(
    () => (peakHour === undefined ? undefined : data.find((s) => s.hour === peakHour)),
    [peakHour, data],
  )
  const accent = def ? categoryTint(def.icon) : '#57e4d6'
  const unit = def?.unit ?? '%'
  const threshold = def?.limits[0] ?? 100
  const hasRefs = useMemo(() => data.some((s) => refs.has(s.hour)), [data, refs])
  const stride = useMemo(() => resolution(frame(width, height, view, 1)), [width, height, view])
  const runs = useMemo(
    () => (stride > 1 && !hist && !comparing ? groupSamples(data, stride) : undefined),
    [data, stride, hist, comparing],
  )
  const withBand = hasRefs && typical && !hist && stride === 1
  const top = useMemo(() => {
    const points = withBand
      ? data.map((s) => ({ ...s, value: Math.max(s.value, refs.get(s.hour)?.hi ?? 0) }))
      : data
    return scaleTop(points, threshold, includeLimit)
  }, [data, threshold, includeLimit, refs, withBand])
  const bins = useMemo(() => buckets(data, top), [data, top])
  const yTop = hist ? Math.ceil((Math.max(1, ...bins.map((b) => b.count)) * 1.08) / 4) * 4 : top
  // One reading has no spread to magnify.
  const focusable = !hist && data.length > 1
  const scope = useMemo(
    () => (vertical && focusable ? verticalDomain(vertical, data, top, threshold) : undefined),
    [vertical, focusable, data, top, threshold],
  )
  const clip = scope ? 'url(#' + clipId + ')' : undefined
  const high = scope?.bounds.high ?? yTop,
    low = scope?.bounds.low ?? 0
  const focused = !!scope
  useValueMotion(ref, vertical, rootScale, hist)
  useLayoutEffect(() => {
    if (!focused || typeof window.matchMedia !== 'function') return
    const media = window.matchMedia('(max-width: 740px) and (min-height: 526px)')
    const sync = () => compactFocus(media.matches)
    sync()
    media.addEventListener?.('change', sync)
    return () => {
      media.removeEventListener?.('change', sync)
      compactFocus(false)
    }
  }, [focused, compactFocus])
  const p = useMemo(
    () => frame(width, height, view, high, hist, rootScale && !focused, low),
    [width, height, view, high, low, hist, rootScale, focused],
  )
  const edge = useMemo(() => (scope ? edges(data, scope.bounds, p.x) : undefined), [scope, data, p])
  const markers = useMemo(
    () =>
      hist
        ? []
        : markerIndices(data, p.x, p.pitch < 4 ? 14 : p.pitch < 12 ? 6 : 3).filter(
            (i) => p.pitch > 30 || data.length <= 40 || data[i].item.severity,
          ),
    [data, p, hist],
  )
  const pickable = useMemo(
    () =>
      edge
        ? [
            ...markers.filter((i) => data[i].value >= p.low && data[i].value <= p.top),
            ...edge.indices,
          ]
        : markers,
    [edge, markers, p, data],
  )
  const step = (p.right - p.left) / 10
  const active = preview ?? anchor?.item ?? selected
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
  const block = useMemo(() => {
    if (!runs || !annotated || (linked && linked.key !== live?.item.key)) return
    for (const run of runs) {
      if (run[0].from > annotated.hour) break
      if (run.at(-1)!.to >= annotated.hour) return run.find((b) => b.to >= annotated.hour)
    }
  }, [runs, annotated, linked, live])
  const zoomed = lengthOf(view) < lengthOf(full)
  const toggleLimit = scope ? threshold < low || threshold > high : top < threshold || includeLimit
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
  function setVertical(next: VerticalRequest | null) {
    move()
    chooseVertical(next)
  }
  function changeView(v: WindowHours, tracking = false) {
    if (v.from === view.from && v.to === view.to) return
    move()
    link(undefined)
    markPeak(undefined)
    update(v, tracking)
  }
  const nextMinutes = nextRange(minutes)
  function expand() {
    if (zoomed) changeView(zoom(full, view, 2, point?.hour))
    else if (nextMinutes) changeTime(nextMinutes)
  }
  function goBack() {
    move()
    markPeak(undefined)
    link(undefined)
    undo()
  }
  function focusPeak(sample: Sample) {
    if (scope && (sample.value > p.top || sample.value < p.low)) chooseVertical(null)
    if (hist) distribution(false)
    if (lengthOf(view) > 24) {
      const next = around(view, sample.hour)
      changeView(next)
    } else move()
    markPeak(peakHour === sample.hour ? undefined : sample.hour)
  }
  const drag = usePlotDrag(p, hist || lengthOf(view) <= 2, changeView)
  usePlotWheel(ref, p, full, changeView, !!drag.brush || hist || (!data.length && !zoomed))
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
    chooseVertical((old) => (old === 'limit' ? 'limit' : old ? 'center' : null))
    setRange(undefined)
    nearTrack(undefined)
    hover(undefined)
    lockTrack(undefined)
    link(undefined)
  }, [def, minutes])
  useEffect(() => {
    markPeak(undefined)
    setTable(false)
  }, [minutes, def, selected?.key])
  useEffect(() => {
    if (!selected) return
    distribution(false)
    setRange(undefined)
    nearTrack(undefined)
    hover(undefined)
    if (lock && selected.category !== lock) lockTrack(undefined)
    setCursor(undefined)
    if (selected.hour < view.from || selected.hour > view.to)
      update(fit(full, selected.hour - Math.floor(lengthOf(view) / 2) * HOUR, lengthOf(view)))
  }, [selected?.key])
  function openSample(sample: Sample) {
    setRange(undefined)
    markPeak(undefined)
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
      comparing ? [] : pickable,
      px,
      py,
      touch,
      comparing ? resolveTrack : undefined,
    )
  }
  function keys(e: KeyboardEvent<SVGSVGElement>) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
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
        else if (scope) setVertical(null)
        else if (zoomed) changeView(full)
        else if (cursor !== undefined) move()
        else if (peakHour !== undefined) markPeak(undefined)
        else if (comparing && lock) lockTrack(undefined)
        else changeView(full)
      },
      '0': () => {
        chooseVertical(null)
        changeView(full)
      },
      v: () => {
        if (focusable) setVertical(scope ? null : 'center')
      },
      Backspace: goBack,
      '+': () => changeView(zoom(full, view, 0.5, point?.hour)),
      '=': () => changeView(zoom(full, view, 0.5, point?.hour)),
      '-': expand,
    }
    const key = e.code === 'KeyV' ? 'v' : e.key
    if (Object.hasOwn(actions, key)) {
      e.preventDefault()
      actions[key]()
    }
  }
  useEffect(() => {
    setCursor(undefined)
    nearTrack(undefined)
    link(undefined)
  }, [start])
  const selection = useMemo(() => {
    const span = drag.brush
    if (!span) return
    let count = 0,
      peak = -Infinity,
      alerts = 0
    for (const d of data) {
      if (d.hour < span.from) continue
      if (d.hour > span.to) break
      count++
      peak = Math.max(peak, d.value)
      alerts += Number(d.item.severity > 0)
    }
    return { count, peak, alerts }
  }, [drag.brush, data])
  const touch = useRef(false)
  const clickDelay = useRef<number | undefined>(undefined)
  useEffect(
    () => () => window.clearTimeout(clickDelay.current),
    [view, def, hist, comparing, selected?.key],
  )
  const prior = useMemo(() => {
    if (!annotated || (!def && linked)) return
    return all.find((s) => s.hour === annotated.hour - HOUR)
  }, [all, annotated, def, linked])
  return (
    <section
      className="analysis"
      data-vertical={focused}
      aria-label="ניתוח מדידות"
      data-idle={idle}
      style={{ '--accent': accent } as CSSProperties}
    >
      <div
        className="chart"
        onKeyDown={(e) => {
          if (
            e.defaultPrevented ||
            e.ctrlKey ||
            e.metaKey ||
            e.altKey ||
            (e.target as Element).closest('select,input,textarea,dialog')
          )
            return
          if (scope && (e.key === 'Escape' || e.key === '0')) {
            e.preventDefault()
            setVertical(null)
            if (e.key === '0') changeView(full)
            return
          }
          if (zoomed && (e.key === '0' || e.key === 'Escape' || e.key === 'Backspace')) {
            e.preventDefault()
            if (e.key === 'Backspace') goBack()
            else changeView(full)
          }
        }}
      >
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
                    ? 'התפלגות השיאים לפי שעה'
                    : 'התפלגות השיאים ביחס לסף'
                  : def
                    ? 'מדידות לפי שעה'
                    : comparing
                      ? 'השיא בכל קטגוריה ביחס לסף שלה'
                      : 'השיא ביחס לסף בכל שעה'}{' '}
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
        <RangeBar
          minutes={minutes}
          zoomed={zoomed}
          change={(n) => (n === minutes ? changeView(full) : changeTime(n))}
          view={view}
          open={() => setTable(true)}
        />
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
              <i className={hist ? 'barKey' : 'traceKey'} />
              {hist
                ? 'מספר שעות'
                : stride > 1
                  ? 'חציון וטווח השיאים'
                  : def
                    ? 'שיא שעתי'
                    : 'יחס לסף'}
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
          {hasRefs && !hist && stride === 1 && (
            <button
              className="referenceKey"
              title="הטווח שבין אחוזון 10 לאחוזון 90 של השיאים באותה שעה ב־28 הימים הקודמים. נדרשים לפחות 7 ימי מדידה."
              aria-pressed={typical}
              onClick={() => setTypical(!typical)}
            >
              <i />
              טווח אופייני
            </button>
          )}
          {!hist && (
            <button
              className="limitKey"
              disabled={!toggleLimit}
              aria-pressed={scope ? false : includeLimit}
              title={toggleLimit ? 'התאמת קנה המידה לסף' : 'סף ההתרעה'}
              onClick={() => (scope ? setVertical('limit') : showLimit(!includeLimit))}
            >
              <i />
              סף התרעה <bdi dir="ltr">{exact(threshold)}</bdi>
              {high < threshold && <span>מעל הטווח ↑</span>}
              {low > threshold && <span>מתחת לטווח ↓</span>}
            </button>
          )}
          {hist && (
            <>
              <span>
                <i className="alertKey" />
                <span>
                  שעות עם התרעה · מ־<bdi dir="ltr">{exact(threshold)}</bdi>
                </span>
              </span>
            </>
          )}
          {!hist && stride > 1 && (
            <span
              className="blockSize"
              title="הנתונים מוצגים בקבוצות. הגדילו מקטע כדי לראות כל שעה בנפרד."
            >
              {'עד ' + stride + ' ש׳ בקבוצה'}
            </span>
          )}
          {comparing && stride > 1 && (
            <span className="crestKey" title="השיא בקבוצת שעות שחצתה את סף ההתרעה">
              <i />
              שיא מעל הסף
            </span>
          )}
          {focusable && (
            <button
              type="button"
              className="verticalToggle"
              aria-pressed={focused}
              title="בחירת טווח ערכים בגרירה על הציר האנכי או בלחיצה על V"
              onClick={() => setVertical(scope ? null : 'center')}
            >
              <MoveVertical />
              מיקוד אנכי
            </button>
          )}
          {!hist && !scope && (
            <button
              type="button"
              className="yScale"
              aria-label="הדגשת ערכים קטנים בציר האנכי"
              aria-pressed={rootScale}
              title={rootScale ? 'חזרה לציר ליניארי' : 'הדגשת ערכים קטנים בעזרת סולם שורש ריבועי'}
              onClick={() => {
                move()
                setRootScale(!rootScale)
              }}
            >
              <svg
                viewBox="0 0 20 18"
                width="17"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.55"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M2 2V16H18" opacity=".7" />
                <path d={rootScale ? 'M5 13Q5 6 17 2' : 'M5 13L17 2'} />
              </svg>
              {rootScale ? 'ציר שורש' : 'ציר ליניארי'}
            </button>
          )}
          {!idle && (
            <div
              className="coverage"
              dir="rtl"
              title="מספר השעות שבהן התקבלו מדידות מתוך כלל השעות המוצגות"
            >
              <Clock3 />
              <bdi dir="ltr">
                {data.length} / {lengthOf(view)}
              </bdi>{' '}
              שעות
            </div>
          )}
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
        {scope && vertical && edge && (
          <VerticalOverview
            p={p}
            scope={scope}
            request={vertical}
            tracks={tracks}
            data={data}
            unit={unit}
            accent={accent}
            threshold={threshold}
            point={drag.brush ? undefined : (annotated ?? live)}
            set={setVertical}
            above={edge.above}
            below={edge.below}
          />
        )}
        <div
          className="plot"
          data-selecting={!!drag.brush}
          data-zoomed={zoomed}
          ref={ref}
          dir="ltr"
          onDoubleClick={() => changeView(full)}
        >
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
                  if (drag.skipClick()) return
                  const i = locate(e, touch.current)
                  window.clearTimeout(clickDelay.current)
                  if (zoomed && e.detail > 1) {
                    changeView(full)
                    return
                  }
                  // Wait for a second click only inside a cropped window. A
                  // reset must not open a point inspector on the first click.
                  if (zoomed && e.detail === 1)
                    clickDelay.current = window.setTimeout(() => open(i), 280)
                  else open(i)
                }}
              >
                <title>
                  {label} · {hist ? 'התפלגות' : 'מגמה'}
                </title>
                {scope && (
                  <defs>
                    <clipPath id={clipId}>
                      <rect
                        x={p.left - 4}
                        y={p.head}
                        width={p.right - p.left + 8}
                        height={p.bottom - p.head}
                      />
                    </clipPath>
                  </defs>
                )}
                <Grid
                  p={p}
                  hist={hist}
                  threshold={threshold}
                  inspectHour={comparing && !drag.brush ? live?.hour : undefined}
                />
                {comparing && <ContextLayer p={p} data={data} />}
                <g
                  key={studyMode + ':' + (def?.id ?? '') + ':' + minutes + ':' + comparing}
                  className="plotData"
                  clipPath={comparing ? undefined : clip}
                >
                  {hist ? (
                    <Histogram p={p} accent={accent} bins={bins} hover={index} />
                  ) : comparing ? (
                    <Compare
                      clip={clip}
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
                      refs={withBand ? refs : undefined}
                      runs={runs}
                      inspecting={!!annotated || !!drag.brush || focused}
                    />
                  )}
                </g>
                {edge && !comparing && (
                  <EdgeMarks p={p} indices={edge.indices} data={data} accent={accent} />
                )}
                {drag.brush && <Selection p={p} span={drag.brush} accent={accent} />}
                <rect width={width} height={height} fill="none" className="plotHit" />
              </svg>
              {focusable && <ValueAxis p={p} set={setVertical} full={scope?.full ?? top} />}
              {!comparing && (
                <Target
                  p={p}
                  accent={accent}
                  point={drag.brush ? undefined : annotated}
                  origin={linked ? live : undefined}
                  bin={bin}
                  idx={index}
                  reference={annotated ? refs.get(annotated.hour) : undefined}
                  prior={prior}
                  block={block}
                  data={data}
                  bins={bins}
                  threshold={threshold}
                  combined={!def}
                  pinned={!preview && cursor === undefined}
                />
              )}
            </>
          ) : (
            <div dir="rtl" className="empty">
              {flame && !zoomed ? (
                <Torch state={flame} waiting="chart" />
              ) : (
                <ChartNoAxesCombined />
              )}
              <strong>{zoomed ? 'אין מדידות במקטע הזה' : status}</strong>
              {zoomed && (
                <button className="tool" onClick={() => changeView(full)}>
                  הצגת כל הטווח
                </button>
              )}
            </div>
          )}
        </div>
        <Statistics
          idle={idle}
          data={data}
          view={view}
          limit={threshold}
          locate={focusPeak}
          fitAvailable={fitAvailable}
          fitData={() => changeView(observed)}
        />
        {((all.length > 0 && lengthOf(full) > 1) || zoomed || nextMinutes !== undefined) && (
          <Navigator
            full={full}
            view={view}
            data={all}
            accent={accent}
            center={point?.hour}
            onChange={changeView}
            expand={expand}
            nextLabel={nextMinutes ? duration(nextMinutes) : undefined}
            begin={begin}
            undo={goBack}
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
                  {point ? reading(point.item.peak, point.item.def.limits[0]) : '—'}
                </bdi>
              </>
            ) : comparing ? (
              'לחיצה על שם להדגשת הקו · לחיצה בגרף לפרטי השעה'
            ) : annotated ? (
              <>
                <bdi dir="ltr">{stamp(annotated.hour)}</bdi>
                <bdi className="focusedValue" dir="ltr">
                  {reading(annotated.value, threshold)}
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
          <bdi className="scaleMessage">
            {selection ? (
              selection.count ? (
                <span>
                  {selection.count} {selection.count === 1 ? 'שעה עם מדידות' : 'שעות עם מדידות'} ·
                  שיא <bdi dir="ltr">{reading(selection.peak, threshold)}</bdi> · {selection.alerts} עם
                  התרעה
                </span>
              ) : (
                'אין מדידות בבחירה'
              )
            ) : zoomed ? (
              'לחיצה כפולה לחזרה לכל הטווח'
            ) : hist ? (
              'גובה העמודה לפי מספר השעות'
            ) : scope ? (
              'גררו את הרצועה בגרף העליון לשינוי טווח הערכים'
            ) : (
              'גרירה על ציר הערכים לבחירת טווח'
            )}
          </bdi>
        </footer>
      </div>
      {showTable && (
        <ReadingTable
          title={label}
          category={def?.id}
          summary={summary}
          refs={refs}
          data={data}
          view={view}
          unit={unit}
          combined={!def}
          close={() => setTable(false)}
          inspect={(s) => {
            setTable(false)
            openSample(s)
          }}
        />
      )}
      {range && (
        <BinInspector
          data={data}
          range={range}
          limit={threshold}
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
