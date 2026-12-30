import { useState, useMemo, useRef, useEffect, useId } from 'react'
import { ChartSpline, ChartColumn, LayoutGrid, Info } from 'lucide-react'
import { Glyph, Picker, Modal } from '../ui/common'
import { categoryTint } from '../ui/art.js'
import { catalog, display, levelText, type Category } from '../config/catalog'
import { hourlyClock, dateKey, hour, HOUR, stamp, day } from '../insights/time'
import { series, geometry, nearest, buckets, axisMax, markerIndices, hitMarker } from './series'
import type { Incident, Summary } from './contract'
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
}
const rangeValue = (n: number, unit: string) =>
  Number(n.toFixed(4)) + (unit === '%' ? '%' : ' ' + unit)
const shade = ['#8ae4d0', '#ffce75', '#ff9353', '#ff676f']
export function Chart({
  summary,
  def,
  start,
  end,
  selected,
  choose,
  back,
  details,
  status,
}: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [[W, H], resize] = useState([750, 360])
  const [mode, setMode] = useState<'trend' | 'dist'>('trend')
  const [hover, setHover] = useState<number>()
  const [inspection, read] = useState<string>()
  const [range, showRange] = useState<{ lo: number; hi: number }>()
  const [limit, expand] = useState(48)
  const id = 'hour' + useId().replace(/\W/g, '')
  const data = useMemo(() => series(summary, def), [summary, def])
  const inspectIndex = inspection ? data.findIndex((p) => p.item.key === inspection) : -1
  const inspect = data[inspectIndex]?.item
  const members = useMemo(
    () => (range ? data.filter((p) => p.value >= range.lo && p.value < range.hi).reverse() : []),
    [range, data],
  )
  const hist = mode === 'dist'
  const main = categoryTint(def?.icon ?? -1)
  const threshold = def?.limits[0] ?? 100,
    unit = def?.unit ?? '%'
  const finish = hour(end)
  const span = Math.max(HOUR, finish - start + HOUR)
  const showDate = span > 24 * HOUR || dateKey(start) !== dateKey(end)
  const L = W < 480 ? 47 : 62,
    T = 22,
    R = W - 29,
    B = H - (showDate && span < 5 * 24 * HOUR && !hist ? 50 : 36)
  const max = useMemo(() => axisMax(data, threshold), [data, threshold])
  const bins = useMemo(() => buckets(data, max), [data, max])
  const binMax = Math.ceil(Math.max(1, ...bins.map((b) => b.count)) / 4) * 4
  const yTop = hist ? binMax : max
  const x = (ts: number) => L + ((R - L) * (ts - start + HOUR * 0.5)) / span
  const y = (v: number) => B - ((B - T) * v) / yTop
  const step = (R - L) / 10
  const drawing = useMemo(() => geometry(data, x, y), [data, W, H, start, finish, hist, max, T, B])
  const drawn = useMemo(() => (hist ? [] : markerIndices(data, x)), [data, W, start, finish, hist])
  const markers = useMemo(() => {
    return drawn.map((i) => {
      const p = data[i],
        s = p.item.severity
      return (
        <circle
          key={p.hour}
          cx={x(p.hour)}
          cy={y(p.value)}
          r={s ? 4.8 : 3.7}
          fill={s ? shade[s] : main}
          stroke="#102232"
          strokeWidth={1.5}
        />
      )
    })
  }, [data, W, H, start, finish, hist, max, B, main, drawn])
  useEffect(() => {
    const el = host.current!
    const sync = () => resize([Math.max(264, el.clientWidth), Math.max(160, el.clientHeight)])
    const observer = new ResizeObserver(sync)
    observer.observe(el)
    sync()
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    setHover(undefined)
    read(undefined)
    showRange(undefined)
  }, [def, start, mode, selected?.key])
  useEffect(() => {
    if (selected) setMode('trend')
  }, [selected?.key])
  const selectedIndex = selected ? data.findIndex((p) => p.hour === selected.hour) : -1
  const i =
    hover ??
    (hist
      ? -1
      : inspectIndex >= 0
        ? inspectIndex
        : selectedIndex < 0 && data.length === 1
          ? 0
          : selectedIndex)
  const bin = hist ? bins[i] : undefined
  const point = hist ? undefined : data[i]
  const tx = bin ? L + step * (i + 0.5) : point ? x(point.hour) : 0
  const ty = bin ? y(bin.count) : point ? y(point.value) : 0
  function openSample(entry: (typeof data)[number]) {
    showRange(undefined)
    if (entry.item.severity) {
      read(undefined)
      setMode('trend')
      details(entry.item)
    } else read(entry.item.key)
  }
  function act(idx: number) {
    if (!hist) {
      if (data[idx]) openSample(data[idx])
      return
    }
    const bin = bins[idx]
    if (!bin?.count) return
    if (bin.count === 1) return openSample(data[bin.indices[0]])
    expand(48)
    showRange({ lo: bin.lo, hi: bin.hi })
  }
  const indexAt = (svg: SVGSVGElement, clientX: number, clientY: number) => {
    const bounds = svg.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return -1
    const px = ((clientX - bounds.left) * W) / bounds.width
    const py = ((clientY - bounds.top) * H) / bounds.height
    if (px < L - 6 || px > R + 6 || py < T - 6 || py > B + 6) return -1
    if (hist) return Math.min(9, Math.max(0, Math.floor((px - L) / step)))
    const hit = hitMarker(data, drawn, x, y, px, py)
    if (hit >= 0) return hit
    const ts = start + ((px - L) * span) / (R - L) - HOUR * 0.5
    const j = nearest(data, ts)
    return data[j] && Math.abs(x(data[j].hour) - px) <= Math.max(14, ((R - L) * HOUR) / span / 2)
      ? j
      : -1
  }
  const total = (finish - start) / HOUR + 1
  const ticks = Math.min(total, W < 520 ? 3 : 5)
  return (
    <section className="analysis">
      <div className="analysisTop">
        <button className="tool" title="קטגוריות" aria-label="קטגוריות" onClick={back}>
          <LayoutGrid />
          <span>קטגוריות</span>
        </button>
        <Picker label="בחירת קטגוריה" value={def?.id ?? ''} onChange={choose}>
          <option value="">כל הקטגוריות</option>
          {catalog.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Picker>
      </div>
      <div className="chart">
        <div className="chartTop">
          <Glyph index={def?.icon ?? -1} />
          <div>
            <h2>{def?.name ?? 'כל הקטגוריות'}</h2>
            <p>
              {hist
                ? 'התפלגות השיאים השעתיים'
                : def
                  ? 'שיא שעתי · ' + unit
                  : 'השיא השעתי ביחס לסף · %'}
            </p>
          </div>
          <div className="switch">
            {(['trend', 'dist'] as const).map((k) => {
              const title = k === 'trend' ? 'מגמה' : 'התפלגות'
              return (
                <button
                  key={k}
                  onClick={() => setMode(k)}
                  aria-label={title}
                  title={title}
                  aria-pressed={k === mode}
                >
                  {k === 'trend' ? <ChartSpline /> : <ChartColumn />}
                  <span>{title}</span>
                </button>
              )
            })}
          </div>
        </div>
        <div ref={host} className="plot" dir="ltr">
          {!data.length ? (
            <div dir="rtl" className="empty">
              {status}
            </div>
          ) : (
            <>
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="plotSVG"
                preserveAspectRatio="none"
                tabIndex={0}
                role="group"
                aria-label={
                  hist
                    ? 'התפלגות השעות. חצים למעבר בין עמודות, אנטר לפרטים'
                    : 'גרף שעתי. חצים למעבר בין שעות, אנטר לפרטים'
                }
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault()
                    const size = hist ? 10 : data.length
                    setHover(
                      i < 0
                        ? e.key === 'ArrowRight'
                          ? 0
                          : size - 1
                        : Math.min(size - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1))),
                    )
                  }
                  if (e.key === 'Enter') act(i)
                  if (e.key === 'Escape') {
                    setHover(undefined)
                    read(undefined)
                  }
                }}
                onPointerLeave={() => setHover(undefined)}
                onPointerMove={(e) => setHover(indexAt(e.currentTarget, e.clientX, e.clientY))}
                onClick={(e) => act(indexAt(e.currentTarget, e.clientX, e.clientY))}
              >
                <defs>
                  <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                    <stop stopColor={main} />
                    <stop offset="1" stopColor={main} stopOpacity=".32" />
                  </linearGradient>
                </defs>
                {[0, 1, 2, 3, 4].map((k) => {
                  const n = (yTop * k) / 4
                  return (
                    <g key={k}>
                      <line x1={L} x2={R} y1={y(n)} y2={y(n)} className="gridLine" />
                      <text textAnchor="end" x={L - 8} y={y(n) + 4}>
                        {Number(n.toFixed(4))}
                      </text>
                    </g>
                  )
                })}
                {hist ? (
                  <g className="marks">
                    {bins.map((b, k) => (
                      <g key={k} data-bin={k}>
                        <rect
                          x={L + step * (k + 0.12)}
                          y={y(b.count)}
                          width={step * 0.76}
                          height={B - y(b.count)}
                          rx={Math.min(7, step * 0.18)}
                          fill={'url(#' + id + ')'}
                          opacity={i < 0 || i === k ? 1 : 0.57}
                        />
                        {k % (W < 520 ? 2 : 1) === 0 && (
                          <text x={L + (k + 0.5) * step} y={B + 24} textAnchor="middle">
                            {Number(b.lo.toFixed(4))}
                          </text>
                        )}
                      </g>
                    ))}
                  </g>
                ) : (
                  <g className="marks">
                    <rect
                      x={L}
                      y={y(threshold)}
                      width={R - L}
                      height={B - y(threshold)}
                      fill="#72cfbd"
                      opacity=".055"
                    />
                    <line
                      x1={L}
                      x2={R}
                      y1={y(threshold)}
                      y2={y(threshold)}
                      stroke="#f8bc72"
                      opacity=".86"
                      strokeDasharray="5 6"
                    />
                    <path
                      d={drawing.line}
                      fill="none"
                      stroke={main}
                      strokeWidth="2.7"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    <path
                      d={drawing.isolated}
                      fill="none"
                      stroke={main}
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    {markers}
                    {Array.from({ length: ticks }, (_, k) => {
                      const ts =
                        start + Math.round(((total - 1) * k) / Math.max(1, ticks - 1)) * HOUR
                      return (
                        <text key={ts} x={x(ts)} y={B + 23} textAnchor="middle">
                          {span >= 120 * HOUR ? dateKey(ts) : hourlyClock(ts)}
                          {showDate && span < 120 * HOUR && (
                            <tspan x={x(ts)} dy={15}>
                              {dateKey(ts)}
                            </tspan>
                          )}
                        </text>
                      )
                    })}
                  </g>
                )}
                {point && !hist && (
                  <g pointerEvents="none">
                    <line x1={tx} x2={tx} y1={T} y2={B} stroke="#dceefb80" strokeDasharray="3 4" />
                    <circle cx={tx} cy={ty} r="9" fill={main} opacity=".27" />
                    <circle
                      cx={tx}
                      cy={ty}
                      r="5.8"
                      fill={point.item.severity ? shade[point.item.severity] : '#fff'}
                      stroke="#193241"
                      strokeWidth={2}
                    />
                  </g>
                )}
              </svg>
              {(bin || point) && (
                <div
                  className="dayTip"
                  dir="rtl"
                  role="status"
                  style={{
                    left: Math.max(98, Math.min(W - 98, tx)),
                    top: ty > 105 ? ty - 96 : Math.min(H - 89, ty + 14),
                  }}
                >
                  {bin ? (
                    <>
                      <strong>{bin.count === 1 ? 'שעה אחת' : bin.count + ' שעות'}</strong>
                      <span dir="ltr">
                        {Number(bin.lo.toFixed(4))} – {rangeValue(bin.hi, unit)}
                      </span>
                      <small>מספר שעות לפי טווח ערכים</small>
                    </>
                  ) : (
                    point && (
                      <>
                        <strong>
                          <bdi dir="ltr">{stamp(point.hour)}</bdi> · {point.item.def.name}
                        </strong>
                        <span>
                          שיא <bdi dir="ltr">{display(point.value, unit)}</bdi>
                        </span>
                        <small>
                          {levelText[point.item.severity]} ·{' '}
                          {point.item.checks === 1 ? 'בדיקה אחת' : point.item.checks + ' בדיקות'}
                        </small>
                      </>
                    )
                  )}
                </div>
              )}
            </>
          )}
        </div>
        {inspect && (
          <button className="pointNote" onClick={() => read(undefined)}>
            <Info />
            {inspect.def.name} · {stamp(inspect.hour)} · ממוצע{' '}
            <bdi dir="ltr">{display(inspect.total / inspect.checks, inspect.def.unit)}</bdi> ×
          </button>
        )}
        <div className={'chartFoot' + (hist ? ' distribution' : '')}>
          <span>
            {hist ? 'מספר שעות לפי טווח' : 'סף התרעה'}{' '}
            {!hist && <bdi dir="ltr">{display(threshold, unit)}</bdi>}
          </span>
          <span>
            {data.length} מתוך {total} שעות עם נתונים
          </span>
          <span className="caption" title={day(end)}>
            {def ? 'כולל השעה הנוכחית' : '100% מציין הגעה לסף'}
          </span>
        </div>
      </div>
      {range && (
        <Modal title="שעות בטווח הנבחר" close={() => showRange(undefined)}>
          <p>
            שיא שעתי מ־<bdi dir="ltr">{rangeValue(range.lo, unit)}</bdi> עד פחות מ־
            <bdi dir="ltr">{rangeValue(range.hi, unit)}</bdi>
          </p>
          <div className="binHours">
            {!members.length && <p role="status">לא נותרו שעות בטווח הזה לאחר העדכון.</p>}
            {members.slice(0, limit).map((sample) => (
              <button
                key={sample.hour}
                data-level={sample.item.severity}
                onClick={() => openSample(sample)}
              >
                <span>
                  <bdi dir="ltr">{stamp(sample.hour)}</bdi>
                  <small>{sample.item.def.name}</small>
                </span>
                <span>
                  <bdi dir="ltr">{display(sample.value, unit)}</bdi>
                  <small>{levelText[sample.item.severity]}</small>
                </span>
              </button>
            ))}
          </div>
          {limit < members.length && (
            <button className="panelFoot" onClick={() => expand((n) => n + 48)}>
              הצגת שעות נוספות
            </button>
          )}
        </Modal>
      )}
    </section>
  )
}
