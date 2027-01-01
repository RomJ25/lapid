import {
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { ChevronsUpDown, RotateCcw } from 'lucide-react'
import { HOUR, hourlyClock, stamp } from '../../insights/time'
import { reading } from '../../config/catalog'
import { observeSize } from '../../ui/playback'
import { axisNumber, clamp, trace, peakIndex, lengthOf, type Frame } from './model'
import {
  clean,
  boundLabel,
  moveBound,
  normalBounds,
  spanOf,
  type Bounds,
  type Handle,
  type VerticalRequest,
} from './vertical'
import type { Sample } from '../series'
import type { Track } from './trackModel'

type Setter = (mode: VerticalRequest | null) => void
type Window = { bounds: Bounds; full: number }
type Props = {
  p: Frame
  data: Sample[]
  tracks: Track[]
  accent: string
  unit: string
  threshold: number
  request: VerticalRequest
  scope: Window
  set: Setter
  point?: Sample
  above: number
  below: number
}

const start = 13
type Gesture = { pointer: number; at: number; w: Window; handle: Handle | 'select'; moved: boolean }

// All miniatures use the main plot's time geometry. Their value scale always
// starts at zero, independent of the magnification chosen for the large plot.
export function VerticalOverview({
  p,
  data,
  tracks,
  accent,
  unit,
  threshold,
  request,
  scope,
  set,
  point,
  above,
  below,
}: Props) {
  const id = 'vertical' + useId().replace(/\W/g, '')
  const drag = useRef<Gesture | undefined>(undefined)
  const { bounds, full } = scope
  // Shorter screens give the overview less height. Draw at the real size, so
  // its text and handles are never squashed.
  const canvas = useRef<SVGSVGElement>(null)
  const [size, measure] = useState(114)
  useLayoutEffect(() => {
    const el = canvas.current!
    const sync = () => measure(Math.round(el.getBoundingClientRect().height) || 114)
    sync()
    return observeSize(el, sync)
  }, [])
  const baseline = size - 13,
    space = baseline - start
  const project = (v: number, top: number) => baseline - (space * v) / top
  const coord = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return ((e.clientY - r.top) * size) / Math.max(1, r.height)
  }
  const short = (v: number) => boundLabel(v, spanOf(bounds))
  const { width, left, right } = p
  const upper = project(bounds.high, full),
    lower = project(bounds.low, full)
  const x0 = p.x(p.view.from),
    pitch = p.pitch,
    from = p.view.from
  const lines = useMemo(() => {
    const x = (h: number) => x0 + (pitch * (h - from)) / HOUR
    const draw = (samples: Sample[], ink: string) => ({
      ...trace(samples, x, (v) => project(v, full), baseline),
      ink,
    })
    return tracks.length ? tracks.map((t) => draw(t.samples, t.ink)) : [draw(data, accent)]
  }, [from, pitch, x0, data, tracks, full, accent, size])
  const mark = (next: Bounds) => set({ bounds: next, full })
  function press(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || e.isPrimary === false || drag.current) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) * width) / Math.max(1, r.width)
    if (x < left - 6 || x > right + 6) return
    const at = coord(e)
    const handle = (e.target as Element).closest<SVGElement>('[data-handle]')?.dataset.handle as
      | Handle
      | undefined
    const near = Math.min(Math.abs(at - upper), Math.abs(at - lower)) < 6
    const which =
      at > upper && at < lower && lower - upper < 20
        ? 'pan'
        : near
          ? Math.abs(at - upper) < Math.abs(at - lower)
            ? 'high'
            : 'low'
          : at > upper && at < lower
            ? 'pan'
            : 'select'
    drag.current = { at, w: scope, pointer: e.pointerId, handle: handle ?? which, moved: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  function track(e: PointerEvent<SVGSVGElement>, end = false) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    const current = coord(e)
    const { bounds: b, full: m } = d.w
    const get = (y: number) => clamp(((baseline - y) * m) / space, 0, m)
    if (Math.abs(current - d.at) >= 2) d.moved = true
    if (d.moved) {
      if (d.handle === 'select') mark(normalBounds(get(d.at), get(current), m))
      else mark(moveBound(b, d.handle, ((d.at - current) * m) / space, m))
    } else if (end && d.handle === 'select') {
      mark(moveBound(b, 'pan', get(current) - (b.high + b.low) / 2, m))
    }
    if (end) drag.current = undefined
  }
  function keys(e: KeyboardEvent, mode: Handle) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const step = Math.max(full / 1_000_000, spanOf(bounds) / (e.shiftKey ? 4 : 20))
    const delta = (
      {
        ArrowUp: step,
        ArrowDown: -step,
        PageUp: step * 5,
        PageDown: -step * 5,
        Home: -full,
        End: full,
      } as Record<string, number>
    )[e.key]
    if (typeof delta !== 'number') return
    e.preventDefault()
    mark(moveBound(bounds, mode, delta, full))
  }
  const limit = project(threshold, full)
  const peak = useMemo(() => data[peakIndex(data)], [data])
  const active = point ?? peak
  const dotX = p.x(active.hour),
    dotY = project(active.value, full)
  const stampText = lengthOf(p.view) > 24 ? stamp(active.hour) : hourlyClock(active.hour)
  const text = reading(active.value, threshold) + (width > 490 ? ' · ' + stampText : '')
  const chip = Math.min(right - left - 6, Math.ceil(text.length * 7.3 + 20))
  const cx = clamp(
    dotX > (left + right) / 2 ? dotX - chip - 11 : dotX + 11,
    left + 3,
    right - chip - 3,
  )
  const cy = clamp(dotY - 11, 2, baseline - 23)
  const dotColor = active.item.severity ? '#ffad74' : accent

  const tag = (name: string, v: number) => name + ' · ' + short(v)
  return (
    <div className="verticalStudy">
      <div className="verticalTools">
        <div role="group" className="verticalModes" aria-label="מיקוד בציר הערכים">
          <button
            type="button"
            aria-pressed={request === 'center'}
            title="התאמת הציר לרוב השיאים בטווח הזמן המוצג. חצים מסמנים שיאים מחוץ לתצוגה"
            onClick={() => set('center')}
          >
            מיקוד אוטומטי
          </button>
          <button
            type="button"
            aria-pressed={request === 'limit'}
            title="בין 75% ל־125% מסף ההתרעה"
            onClick={() => set('limit')}
          >
            סביב הסף
          </button>
        </div>
        <bdi className="focusValues" dir="ltr" aria-label="טווח הערכים המוגדל">
          {short(bounds.low)} – {short(bounds.high)}
        </bdi>
        <div className="offCounts" title="מספר השעות שבהן השיא גבוה או נמוך מהטווח המוצג">
          {(above > 0 || below > 0) && (
            <span>{above + below === data.length ? 'כל השיאים מחוץ לטווח' : 'מחוץ לטווח'}</span>
          )}
          {above > 0 && (
            <bdi
              dir="ltr"
              aria-label={
                above === 1 ? 'שעה אחת עם שיא מעל הטווח' : above + ' שעות עם שיא מעל הטווח'
              }
            >
              ↑ {above}
            </bdi>
          )}
          {below > 0 && (
            <bdi
              dir="ltr"
              aria-label={
                below === 1 ? 'שעה אחת עם שיא מתחת לטווח' : below + ' שעות עם שיא מתחת לטווח'
              }
            >
              ↓ {below}
            </bdi>
          )}
        </div>
        <button
          className="exitVertical"
          type="button"
          aria-label="איפוס המיקוד האנכי"
          title="כל הערכים · Esc"
          onClick={() => set(null)}
        >
          <RotateCcw />
          כל הערכים
        </button>
      </div>
      <svg
        ref={canvas}
        className="valueOverview"
        viewBox={`0 0 ${width} ${size}`}
        preserveAspectRatio="none"
        role="group"
        aria-label="כל הערכים במקטע הזמן הנוכחי. גרירת הרצועה מזיזה אותה. גרירת הקצוות משנה את הטווח המוגדל."
        direction="ltr"
        onPointerDown={press}
        onPointerMove={(e) => track(e)}
        onPointerUp={(e) => track(e, true)}
        onLostPointerCapture={() => {
          drag.current = undefined
        }}
        onPointerCancel={() => {
          drag.current = undefined
        }}
        onDoubleClick={() => set(null)}
      >
        <title>גררו את הרצועה או את הידיות כדי לבחור טווח ערכים</title>
        <defs>
          <linearGradient
            id={id + 'fill'}
            x1="0"
            x2="0"
            y1={start}
            y2={baseline}
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor={accent} stopOpacity=".39" />
            <stop offset="1" stopColor={accent} stopOpacity=".04" />
          </linearGradient>
          <clipPath id={id + 'hot'}>
            <rect x={left - 2} width={right - left + 4} y="0" height={Math.max(0, limit)} />
          </clipPath>
        </defs>
        <rect
          x={left}
          y={start}
          width={right - left}
          height={space}
          fill="#061621"
          rx="5"
          stroke="#89bdd5"
          strokeOpacity=".19"
        />
        {[0, 0.5, 1].map((k) => (
          <text
            key={k}
            x={left - 8}
            y={project(k * full, full) + 4}
            textAnchor="end"
            fill="#96b4c7"
            fontSize="12"
            textLength={axisNumber(k * full).length * 7 > left - 10 ? left - 10 : undefined}
            lengthAdjust="spacingAndGlyphs"
          >
            {axisNumber(k * full)}
          </text>
        ))}
        {p.ticks.map((t) => (
          <path
            key={t.h}
            d={`M${t.x} ${start}V${baseline}`}
            stroke="#a5c3d8"
            strokeOpacity=".14"
            strokeDasharray="2 5"
          />
        ))}
        {limit >= start && (
          <path
            d={`M${left} ${limit}H${right}`}
            stroke="#ffb667"
            strokeOpacity=".85"
            strokeDasharray="4 4"
          />
        )}
        {lines.map((l, i) => (
          <g
            key={i}
            fill="none"
            stroke={l.ink}
            strokeWidth={tracks.length ? 1.2 : 1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {!tracks.length && <path d={l.area} fill={'url(#' + id + 'fill)'} stroke="none" />}
            <path d={l.line} />
            <path d={l.isolated} strokeWidth="3.8" />
            {!tracks.length && (
              <path d={l.line} clipPath={'url(#' + id + 'hot)'} stroke="#ff9e69" strokeWidth="2" />
            )}
          </g>
        ))}
        <g
          data-handle="pan"
          role="slider"
          aria-label="הזזת טווח הערכים"
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={clean(full - spanOf(bounds))}
          aria-valuenow={bounds.low}
          aria-valuetext={short(bounds.low) + ' – ' + short(bounds.high) + ' ' + unit}
          tabIndex={0}
          onKeyDown={(e) => keys(e, 'pan')}
        >
          <rect
            className="bandSurface"
            x={left}
            y={upper}
            width={right - left}
            height={Math.max(1, lower - upper)}
            fill={accent}
            fillOpacity=".16"
            stroke={accent}
            strokeOpacity=".55"
          />
          <rect
            x={left}
            y={(upper + lower) / 2 - Math.max(6, (lower - upper) / 2)}
            width={right - left}
            height={Math.max(12, lower - upper)}
            fill="#000"
            fillOpacity="0"
            pointerEvents="all"
          />
        </g>
        <g
          pointerEvents="none"
          data-context-hour={active.hour}
          data-context-mode={point ? 'point' : 'peak'}
        >
          {point && (
            <>
              <path
                d={`M${p.x(active.hour)} ${start - 4}V${baseline + 4}`}
                stroke="#e0f1fa"
                strokeDasharray="3 3"
              />
            </>
          )}
          <circle cx={dotX} cy={dotY} r="8" fill={dotColor} fillOpacity=".22" />
          <circle
            cx={p.x(active.hour)}
            cy={project(active.value, full)}
            r="4.5"
            fill={active.item.severity ? '#ff9f60' : accent}
            stroke="#041321"
            strokeWidth="1.5"
          />
        </g>
        {(['high', 'low'] as const).map((k) => {
          const high = k === 'high'
          const y = high ? upper : lower,
            x = high ? right - 21 : left + 21
          const label = high ? 'גבול עליון' : 'גבול תחתון'
          return (
            <g
              key={k}
              role="slider"
              aria-label={label}
              aria-orientation="vertical"
              tabIndex={0}
              data-handle={k}
              aria-valuemin={high ? clean(bounds.low + full / 1_000_000) : 0}
              aria-valuemax={high ? full : clean(bounds.high - full / 1_000_000)}
              aria-valuenow={bounds[k]}
              aria-valuetext={short(bounds[k]) + ' ' + unit}
              onKeyDown={(e) => keys(e, k)}
            >
              <title>{tag(label, bounds[k])}</title>
              <path
                d={`M${left} ${y}H${right}`}
                stroke={accent}
                strokeWidth="1.25"
                strokeOpacity=".9"
                pointerEvents="none"
              />
              <rect
                x={x - 21}
                y={y - 14}
                width={42}
                height={28}
                fill="#000"
                fillOpacity="0"
                pointerEvents="all"
              />
              <rect
                className="valueGrip"
                x={x - 14}
                y={y - 6}
                width={28}
                height={12}
                rx="5"
                fill={accent}
                stroke="#0a1824"
                strokeWidth="1.4"
              />
              <path
                d={`M${x - 6} ${y - 1.5}h12m-12 3h12`}
                stroke="#062739"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </g>
          )
        })}
        {/* Last, so neither edge of the band strikes through the value. */}
        {width > 285 && (dotY < upper - 6 || point) && (
          <g pointerEvents="none" data-context-label>
            <rect
              x={cx}
              y={cy}
              height={23}
              width={chip}
              rx={6}
              fill="#081d2c"
              stroke={dotColor}
              strokeOpacity=".56"
            />
            <text
              x={cx + chip / 2}
              y={cy + 15.5}
              textAnchor="middle"
              fill={dotColor}
              fontSize={12}
              fontWeight="600"
            >
              {text}
            </text>
          </g>
        )}
      </svg>
    </div>
  )
}

type AxisProps = { p: Frame; set: Setter; full: number }
export function ValueAxis({ p, set, full }: AxisProps) {
  const [preview, show] = useState<{ a: number; b: number }>()
  const held = useRef<{ pointer: number; start: number; frame: Frame } | null>(null)
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1)
  }
  function select(e: PointerEvent<HTMLDivElement>, end = false) {
    const g = held.current
    if (!g || e.pointerId !== g.pointer) return
    const a = Math.min(g.start, at(e)),
      b = Math.max(g.start, at(e))
    if (end || g.frame !== p) {
      held.current = null
      show(undefined)
    }
    if (g.frame !== p || (b - a) * (p.bottom - p.head) < 7) {
      show(undefined)
      return
    }
    if (end)
      set({
        bounds: normalBounds(p.tickValue(1 - b), p.tickValue(1 - a), full),
        full,
      })
    else show({ a, b })
  }
  const clear = () => {
    held.current = null
    show(undefined)
  }
  const h = p.bottom - p.head
  return (
    <>
      <div
        className="valueAxis"
        style={{ top: p.head, height: h, width: p.left - 3 }}
        aria-hidden="true"
        title="גרירה אנכית לבחירת טווח ערכים · לחיצה כפולה לאיפוס"
        onPointerDown={(e) => {
          if (e.button !== 0 || e.isPrimary === false || held.current) return
          held.current = { pointer: e.pointerId, start: at(e), frame: p }
          e.currentTarget.setPointerCapture?.(e.pointerId)
        }}
        onPointerMove={(e) => select(e)}
        onPointerUp={(e) => select(e, true)}
        onPointerCancel={clear}
        onLostPointerCapture={clear}
        onDoubleClick={(e) => {
          e.stopPropagation()
          set(null)
        }}
      >
        <ChevronsUpDown />
      </div>
      {preview && (
        <div
          className="valuePreview"
          style={{
            top: p.head + preview.a * h,
            height: (preview.b - preview.a) * h,
            left: p.left,
            right: p.width - p.right,
          }}
        >
          <bdi dir="ltr">
            {boundLabel(
              p.tickValue(1 - preview.b),
              p.tickValue(1 - preview.a) - p.tickValue(1 - preview.b),
            )}{' '}
            –{' '}
            {boundLabel(
              p.tickValue(1 - preview.a),
              p.tickValue(1 - preview.a) - p.tickValue(1 - preview.b),
            )}
          </bdi>
        </div>
      )}
    </>
  )
}
export const EdgeMarks = memo(function EdgeMarks({
  p,
  indices,
  data,
  accent,
  tiers,
  plain,
}: {
  p: Frame
  indices: number[]
  data: Sample[]
  accent: string
  tiers?: number[]
  plain?: boolean
}) {
  return (
    <g className="edgeMarks" aria-hidden="true">
      {indices.map((i, k) => {
        const row = data[i],
          high = row.value > p.top,
          tier = Math.min(tiers?.[k] ?? 0, 2) * 5
        return (
          <path
            key={row.hour}
            data-edge-hour={row.hour}
            transform={`translate(${p.x(row.hour)} ${high ? p.head - 5 - tier : p.bottom + 4 + tier})`}
            d={
              p.pitch < 16
                ? high
                  ? 'M-2.6 1.5L0 -2L2.6 1.5'
                  : 'M-2.6 -1.5L0 2L2.6 -1.5'
                : high
                  ? 'M-4 2L0 -3L4 2'
                  : 'M-4 -2L0 3L4 -2'
            }
            stroke={row.item.severity && !plain ? '#ffb275' : accent}
            strokeWidth="2"
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )
      })}
    </g>
  )
})
