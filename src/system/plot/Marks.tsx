import { memo, useId, useLayoutEffect, useMemo, useRef } from 'react'
import { exact, levelText, reading, readingSpan } from '../../config/catalog'
import { stamp, hourlyClock, dateKey } from '../../insights/time'
import { buckets, type Sample } from '../series'
import {
  trace,
  axisNumber,
  clamp,
  lengthOf,
  peakIndex,
  peakLabel,
  placeTip,
  type Frame,
  type Spot,
  type WindowHours,
} from './model'

import { boundLabel } from './vertical'
import { ContextLayer, IntervalBand } from './DetailLayers'
import { resolution, type Block, type Reference, type ReferenceMap } from './analysis'
type Bins = ReturnType<typeof buckets>
const heat = ['#6fe3d1', '#ffce61', '#ff8a4e', '#ff5869']
const mean = (p: Sample) => p.item.total / p.item.checks

export const Grid = memo(function Grid({
  p,
  threshold,
  hist,
  inspectHour,
}: {
  p: Frame
  threshold: number
  hist: boolean
  inspectHour?: number
}) {
  const { top, head, bottom, left, right, y, ticks } = p
  const count =
    bottom - head < 142 ? 2 : bottom - head > 398 && Number.isInteger((top - p.low) / 8) ? 8 : 4
  const limitY = y(threshold)
  const cursorX = inspectHour === undefined ? undefined : clamp(p.x(inspectHour), 67, p.width - 67)
  const id = 'grid' + useId().replace(/\W/g, '')
  const label = (v: number) => {
    const interval = (top - p.low) / count
    const tiny = interval < 0.001 || (top >= 10000 && interval < (top >= 1000000 ? 100000 : 100))
    return tiny || v < 10000 ? boundLabel(v, interval) : axisNumber(v)
  }
  const minor = !hist && p.pitch >= 16 && p.pitch < 100
  const markLimit =
    !hist &&
    (limitY >= head + 21 || Math.abs(limitY - head) < 0.5) &&
    limitY < bottom - 21 &&
    label(threshold).length * 7 + 10 <= left - 6
  return (
    <g
      className="plotGrid"
      data-axis={p.sqrt ? 'sqrt' : 'linear'}
      data-axis-low={p.low}
      data-axis-high={p.top}
      fontFamily="Inter, sans-serif"
      fontSize={p.width < 465 ? 12 : 13}
      fill="#9eb9c9"
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#64bdf7" stopOpacity=".028" />
          <stop offset="1" stopColor="#65d5ea" stopOpacity=".048" />
        </linearGradient>
      </defs>
      {!hist && (
        <rect
          x={left}
          y={clamp(limitY, head, bottom)}
          width={right - left}
          height={bottom - clamp(limitY, head, bottom)}
          fill={'url(#' + id + ')'}
        />
      )}
      {!hist && limitY > head && (
        <rect
          x={left}
          width={right - left}
          y={head}
          height={Math.max(0, Math.min(bottom, limitY) - head)}
          fill="#ff9950"
          opacity=".029"
        />
      )}
      {minor &&
        Array.from({ length: lengthOf(p.view) }, (_, i) => (
          <path
            key={i}
            d={'M' + (p.x(p.view.from) + i * p.pitch) + ' ' + bottom + 'v4'}
            stroke="#82bdd1"
            opacity=".4"
          />
        ))}
      {Array.from({ length: count + 1 }, (_, k) => {
        const v = p.tickValue(k / count),
          py = y(v)
        return (
          <g key={k}>
            <line
              x1={left}
              x2={right}
              y1={py}
              y2={py}
              stroke={k ? '#94becf' : '#a3d2d0'}
              opacity={k ? 0.32 : 0.48}
              strokeDasharray={k ? '0.8 5' : '5 5'}
              strokeLinecap="round"
            />
            {(!markLimit || Math.abs(py - limitY) >= 22) && (
              <text
                x={left - 9}
                y={py + 4}
                textAnchor="end"
                textLength={label(v).length * 7.5 > left - 12 ? left - 12 : undefined}
                lengthAdjust="spacingAndGlyphs"
              >
                {label(v)}
              </text>
            )}
          </g>
        )
      })}
      {!hist &&
        ticks.map((t, i) => {
          const labelX = clamp(t.x, 34, p.width - 31)
          const visible = cursorX === undefined || Math.abs(cursorX - labelX) >= 92
          return (
            <g key={i}>
              {!t.edge && (
                <line
                  x1={t.x}
                  x2={t.x}
                  y1={head}
                  y2={bottom}
                  stroke="#93bacf"
                  opacity={t.sub && i > 0 ? 0.42 : 0.21}
                  strokeDasharray="1 5"
                  strokeLinecap="round"
                />
              )}
              {visible && (
                <text x={labelX} y={bottom + 23} textAnchor="middle">
                  {t.label}
                </text>
              )}
              {visible && t.sub && (
                <text x={labelX} y={bottom + 40} fontSize={12} opacity=".76" textAnchor="middle">
                  {t.sub}
                </text>
              )}
            </g>
          )
        })}
      {!hist && limitY >= head && limitY <= bottom && (
        <g data-limit={threshold}>
          <line
            x1={left}
            x2={right}
            y1={limitY}
            y2={limitY}
            stroke="#ffbb79"
            strokeWidth="1.2"
            strokeDasharray="6 5"
            opacity=".86"
          />
          <circle cx={left} cy={limitY} r="2.7" fill="#ffbb79" />
          {markLimit && (
            <g data-limit-label={threshold}>
              <rect
                x="2"
                y={limitY - 10}
                width={left - 9}
                height="20"
                rx="6"
                fill="#392c27"
                stroke="#efab69"
                strokeOpacity=".36"
              />
              <text
                x={(left - 5) / 2}
                y={limitY + 4}
                textAnchor="middle"
                style={{ fill: '#ffd19f', fontWeight: 600, fontSize: 12 }}
              >
                {label(threshold)}
              </text>
            </g>
          )}
        </g>
      )}
    </g>
  )
})

type LineProps = {
  data: Sample[]
  markers: number[]
  p: Frame
  threshold: number
  accent: string
  average: boolean
  unit: string
  runs?: Block[][]
  refs?: ReferenceMap
  inspecting: boolean
}
export const Curves = memo(function Curves({
  data,
  markers,
  p,
  threshold,
  accent,
  average,
  unit,
  refs,
  runs,
  inspecting,
}: LineProps) {
  const id = 'lines' + useId().replace(/\W/g, '')
  const { left, right, head, bottom, x, y } = p
  const stride = resolution(p)
  const dense = stride > 1
  const line = useMemo(() => (dense ? null : trace(data, x, y, bottom)), [data, p, dense])

  const avg = useMemo(
    () => (average && !dense ? trace(data, x, y, bottom, mean) : null),
    [average, data, p, dense],
  )
  const limit = y(threshold)
  const best = useMemo(() => peakIndex(data), [data])
  const peak = data[best]
  const peakText =
    peak &&
    reading(peak.value, threshold) +
      (p.width >= 510
        ? ' · ' + (lengthOf(p.view) > 24 ? stamp(peak.hour) : hourlyClock(peak.hour))
        : '')
  const flag = peak && data.length > 1 && peak.value > 0 && peakLabel(p, peak, peakText)
  const flagColor = peak?.item.severity ? heat[peak.item.severity] : accent
  const sparse = p.pitch > 30
  const tight = p.pitch < 9
  const weight = tight ? 1.52 : 2.15
  return (
    <g data-layer="trend">
      <defs>
        <linearGradient
          id={id + 'base'}
          x1="0"
          x2="0"
          y1={head}
          y2={bottom}
          gradientUnits="userSpaceOnUse"
        >
          {/* A typical range behind the line needs the fill to step back. */}
          <stop stopColor={accent} stopOpacity={refs ? '.15' : '.34'} />
          <stop offset="1" stopColor={accent} stopOpacity=".025" />
        </linearGradient>
        <linearGradient
          id={id + 'excess'}
          x1="0"
          x2="0"
          y1={head}
          y2={Math.max(head + 1, limit)}
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#ff7356" stopOpacity=".68" />
          <stop offset=".72" stopColor="#ff965e" stopOpacity=".22" />
          <stop offset="1" stopColor="#ffad73" stopOpacity=".06" />
        </linearGradient>
        <linearGradient
          id={id + 'hotline'}
          x1="0"
          x2="0"
          y1={head}
          y2={Math.max(head + 1, limit)}
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#ff775a" />
          <stop offset="1" stopColor="#ffbd7d" />
        </linearGradient>
        <linearGradient
          id={id + 'thread'}
          x1="0"
          x2="0"
          y1={head}
          y2={bottom}
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor={accent} />
          <stop offset="1" stopColor={unit === '%' ? accent : '#4adfdc'} />
        </linearGradient>
        <clipPath id={id + 'hot'}>
          <rect
            x={left - 4}
            y={head - 4}
            width={right - left + 8}
            height={Math.max(0, limit - head + 4)}
          />
        </clipPath>
      </defs>
      <g className="penSweep">
        <ContextLayer p={p} data={data} refs={refs} />
        {dense && (
          <IntervalBand
            runs={runs}
            p={p}
            data={data}
            stride={stride}
            accent={accent}
            average={average}
            threshold={threshold}
          />
        )}
        {line && (
          <>
            <path d={line.area} fill={'url(#' + id + 'base)'} />
            {!tight && (
              <path
                d={line.line}
                fill="none"
                stroke={accent}
                opacity=".082"
                strokeWidth="8"
                strokeLinejoin="round"
              />
            )}
            <path
              d={line.line}
              fill="none"
              stroke={'url(#' + id + 'thread)'}
              strokeWidth={weight}
              opacity={tight ? 0.83 : 1}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={line.isolated}
              fill="none"
              stroke={accent}
              strokeWidth="5"
              strokeLinecap="round"
            />
            {limit >= head && (
              <g clipPath={'url(#' + id + 'hot)'} data-layer="excess">
                <path d={line.area} fill={'url(#' + id + 'excess)'} />
                {!tight && (
                  <path d={line.line} stroke="#ff864c" strokeWidth="9" opacity=".105" fill="none" />
                )}
                <path
                  d={line.line}
                  stroke={'url(#' + id + 'hotline)'}
                  strokeWidth={weight * 1.1}
                  opacity={tight ? 0.87 : 1}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            )}
            {avg && (
              <g data-layer="average" opacity={tight ? 0.45 : 0.74} fill="none" stroke="#d2dbf8">
                <path d={avg.line} strokeWidth={tight ? 0.95 : 1.45} strokeDasharray="4 5" />
                <path d={avg.isolated} strokeWidth="3" strokeLinecap="round" />
              </g>
            )}
          </>
        )}
      </g>
      <g className="markerSweep">
        {markers.map((i) => {
          const r = data[i],
            s = r.item.severity,
            ink = s ? heat[s] : accent,
            px = x(r.hour),
            py = y(r.value)
          if (!s && !sparse && data.length > 40) return null
          return (
            <g
              key={r.hour}
              transform={'translate(' + px + ' ' + py + ')'}
              data-hour={r.hour}
              data-level={s}
            >
              {(s > 0 || data.length === 1 || (i === best && !!flag)) && (
                <circle r={tight ? 5 : sparse ? 10 : 8} fill={ink} opacity=".17" />
              )}
              {data.length === 1 && (
                <path
                  d={'M0 0V' + (bottom - py)}
                  stroke={ink}
                  strokeDasharray="3 4"
                  opacity=".65"
                />
              )}
              <circle
                r={
                  s
                    ? tight
                      ? 2.9
                      : sparse
                        ? 5.4
                        : 4.4
                    : data.length <= 6 || (i === best && flag)
                      ? 4
                      : tight
                        ? 1.5
                        : 2.35
                }
                fill={s || data.length > 6 ? ink : '#0b1f30'}
                stroke={s || data.length > 6 ? '#0b1b26' : ink}
                strokeWidth={s ? 1.65 : tight ? 0.5 : 1.15}
              />
            </g>
          )
        })}
      </g>
      {flag && (
        <g
          className="peakNote"
          data-inspecting={inspecting}
          data-peak={peak.hour}
          aria-hidden="true"
          fontFamily="Inter, sans-serif"
          fontSize="12.5"
          fontWeight="600"
        >
          <path
            d={`M${flag.x} ${flag.y - 8}L${flag.join} ${flag.top + flag.height}`}
            stroke={flagColor}
            opacity=".78"
          />
          <rect
            x={flag.left}
            y={flag.top}
            width={flag.width}
            height={flag.height}
            rx="8"
            fill="#0c1c2a"
            stroke={flagColor}
            strokeOpacity=".55"
          />
          <text
            x={flag.left + flag.width / 2}
            y={flag.top + 17}
            textAnchor="middle"
            fill={flagColor}
            style={{ fill: flagColor }}
          >
            {peakText}
          </text>
        </g>
      )}
    </g>
  )
})

type HistProps = { p: Frame; bins: Bins; accent: string; hover: number }
export function Histogram({ p, bins, accent, hover }: HistProps) {
  const id = 'dist' + useId().replace(/\W/g, '')
  const total = bins.reduce((sum, b) => sum + b.count, 0)
  const step = (p.right - p.left) / bins.length
  return (
    <g fontFamily="Inter, sans-serif" fontSize={p.width < 475 ? 12 : 13}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={accent} stopOpacity=".95" />
          <stop offset=".33" stopColor={accent} stopOpacity=".62" />
          <stop offset="1" stopColor={accent} stopOpacity=".19" />
        </linearGradient>
        {bins.map(
          (b, k) =>
            b.alerts > 0 && (
              <clipPath id={id + 'bin' + k} key={k}>
                <rect
                  x={p.left + step * (k + 0.125)}
                  y={p.y(b.count)}
                  width={step * 0.75}
                  height={p.bottom - p.y(b.count)}
                  rx={Math.min(7, step * 0.16)}
                />
              </clipPath>
            ),
        )}
      </defs>
      {bins.map((b, k) => {
        const pos = p.left + step * (k + 0.5),
          top = p.y(b.count),
          active = hover === k
        return (
          <g
            key={k}
            data-bin={k}
            data-alert-hours={b.alerts}
            data-share={total ? b.count / total : 0}
          >
            {active && (
              <path
                d={`M${pos - step * 0.47} ${p.head}h${step * 0.94}V${p.bottom}h${-step * 0.94}Z`}
                fill={accent}
                opacity=".055"
              />
            )}
            <g
              className="barLift"
              opacity={hover < 0 || active ? 1 : 0.6}
              style={{ animationDelay: k * 13 + 'ms' }}
            >
              <rect
                x={pos - step * 0.375}
                y={top}
                width={step * 0.75}
                height={p.bottom - top}
                rx={Math.min(7, step * 0.16)}
                fill={'url(#' + id + ')'}
                stroke={accent}
                strokeWidth=".75"
              />
              {!!b.alerts && (
                <path
                  d={`M${pos - step * 0.375} ${top}h${step * 0.75}V${p.y(b.count - b.alerts)}h${-step * 0.75}Z`}
                  clipPath={'url(#' + id + 'bin' + k + ')'}
                  fill="#ff9b63"
                  opacity=".96"
                />
              )}
              {!!b.count && (
                <text
                  x={pos}
                  y={top - 7}
                  fill={active ? '#fff' : '#d4e5ef'}
                  textAnchor="middle"
                  fontWeight="600"
                >
                  {axisNumber(b.count)}
                </text>
              )}
            </g>
            {k % (step < 27 ? 5 : step < 54 ? 2 : 1) === 0 && (
              <text
                x={p.left + step * k}
                y={p.bottom + 23}
                textAnchor="middle"
                fill={active ? '#fff' : '#abc2cf'}
              >
                {axisNumber(b.lo)}
              </text>
            )}
          </g>
        )
      })}
      <text
        x={p.right}
        y={p.bottom + 23}
        textAnchor="middle"
        fill="#abc2cf"
        style={{ fill: '#abc2cf' }}
      >
        {axisNumber(bins.at(-1)!.hi)}
      </text>
    </g>
  )
}

type TargetProps = {
  p: Frame
  accent: string
  threshold: number
  point?: Sample
  origin?: Sample
  bin?: Bins[number]
  idx: number
  combined: boolean
  reference?: Reference
  data: Sample[]
  bins: Bins
  prior?: Sample
  block?: Block
  pinned: boolean
}
export function Target(props: TargetProps) {
  return props.point || props.bin ? <Readout {...props} /> : null
}
function Readout({
  p,
  accent,
  threshold,
  point,
  origin,
  bin,
  idx,
  combined,
  data,
  bins,
  prior,
  block,
  reference,
  pinned,
}: TargetProps) {
  const side = useRef(1)
  const marks = useMemo((): [number, number][] => {
    if (!bin) return data.map((s) => [p.x(s.hour), p.pin(s.value)])
    const step = (p.right - p.left) / bins.length
    return bins.flatMap((b, k) =>
      Array.from({ length: Math.ceil((p.bottom - p.y(b.count)) / 9) }, (_, i): [number, number] => [
        p.left + step * (k + 0.5),
        p.bottom - i * 9,
      ]),
    )
  }, [p, data, bins, !bin])
  const best = useMemo(() => peakIndex(data), [data])
  const tx = bin ? p.left + ((idx + 0.5) * (p.right - p.left)) / 10 : p.x(point!.hour)
  const ty = p.pin(bin ? bin.count : point!.value)
  const ink = point?.item.severity ? heat[point.item.severity] : bin?.alerts ? '#ffac76' : accent
  const secondary = !!origin && !!point && origin.item.key !== point.item.key
  // In portrait, reserve the side of the cursor if there is room. When
  // there is not, dock a brief readout on the opposite vertical edge.
  const resting = !!point && pinned
  const compact = resting || p.width < 538 || p.height < 190
  const width = Math.min(compact ? 207 : 246, p.width - 12)
  const beside = tx + width + 20 < p.width || tx > width + 20
  const room = Math.max(ty, p.height - ty) - 18
  const brief = !!point && !beside && room < 112
  const extended =
    !resting &&
    !!point &&
    p.height >= 222 &&
    (!compact || p.height >= 229) &&
    (beside || room >= 241)
  const showBlock = extended && block && block.count > 1
  const showReference = extended && reference && (!showBlock || p.height >= 283)
  const height = resting
    ? 63
    : bin
      ? 92
      : brief
        ? room >= 81
          ? 79
          : 57
        : (compact ? 108 : 134) +
          (extended ? (showReference ? 49 : 0) + (showBlock ? 49 : 0) + (prior ? 22 : 0) : 0)
  const spots: Spot[] = []
  const center = ty - height * 0.52
  const peak = data[best]
  const crest: [number, number] | undefined =
    !bin && peak && peak.hour !== point?.hour ? [p.x(peak.hour), p.pin(peak.value)] : undefined
  if (bin) {
    // Rest on top of the bar. A bar that fills the plot is read from its side.
    const half = (p.right - p.left) / bins.length / 2
    const above = ty - height - 26
    if (above >= 4) spots.push({ left: tx - width / 2, top: above })
    for (const top of [above, 4]) {
      if (tx + half + width + 14 < p.width) spots.push({ left: tx + half + 8, top })
      if (tx - half - width - 14 > 0) spots.push({ left: tx - half - width - 8, top })
    }
    if (!spots.length) spots.push({ left: tx - width / 2, top: 4 })
  } else if (beside) {
    for (const s of [side.current, -side.current]) {
      const left = s > 0 ? tx + 15 : tx - width - 15
      if (s > 0 ? tx + width + 20 >= p.width : tx <= width + 20) continue
      spots.push({ left, top: center })
      if (crest)
        for (const top of [crest[1] + 12, crest[1] - height - 12, p.height])
          spots.push({ left, top, far: true })
    }
  } else {
    const above = ty - height - 13,
      below = ty + 13
    const first = ty >= p.height / 2 ? above : below
    for (const top of [first, first === above ? below : above])
      for (const left of [tx - width * 0.5, 0, p.width])
        spots.push({ left, top, far: spots.length > 0 })
  }
  // Keep the peak itself and, where a side is free, the slopes that lead to it.
  const keep: [number, number][] = []
  if (crest) keep.push(crest)
  if (crest && beside) keep.push([crest[0], (crest[1] + p.bottom) / 2])
  if (point && !beside) keep.push([tx, ty])
  const { left, top } = placeTip(p, { width, height }, spots, marks, keep)
  useLayoutEffect(() => {
    side.current = left < tx ? -1 : 1
  }, [left, tx])
  const item = point?.item
  const change = point && prior ? point.value - prior.value : undefined
  const outside =
    point && reference
      ? point.value > reference.hi
        ? 'מעל הטווח'
        : point.value < reference.lo
          ? 'מתחת לטווח'
          : 'בתוך הטווח'
      : ''
  return (
    <>
      <svg
        className="sightline"
        viewBox={`0 0 ${p.width} ${p.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {block && block.count > 1 && (
          <rect
            data-block-size={block.count}
            x={p.x(block.from) - p.pitch / 2}
            width={block.count * p.pitch}
            y={p.head}
            height={p.bottom - p.head}
            fill={accent}
            fillOpacity=".13"
            stroke={accent}
            strokeOpacity=".43"
            strokeWidth=".8"
          />
        )}
        {point && (
          <g>
            <line
              x1={tx}
              x2={tx}
              y1={p.head}
              y2={p.bottom}
              stroke={ink}
              opacity=".85"
              strokeDasharray="3 4"
            />
            <line
              x1={p.left}
              x2={tx}
              y1={ty}
              y2={ty}
              stroke={ink}
              opacity=".36"
              strokeDasharray="3 5"
            />
            {secondary && (
              <g data-linked-category={point.item.category}>
                <path
                  d={`M${tx} ${p.pin(origin.value)}V${ty}`}
                  stroke={accent}
                  opacity=".85"
                  strokeWidth="1.6"
                />
                <circle
                  cx={tx}
                  cy={p.pin(origin.value)}
                  r="5"
                  fill={accent}
                  stroke="#0c2030"
                  strokeWidth="1.7"
                />
              </g>
            )}
            <circle cx={tx} cy={ty} r="13" fill={ink} opacity=".18" />
            <circle
              cx={tx}
              cy={ty}
              r="6"
              fill={secondary ? '#0c2030' : ink}
              stroke="#0a1622"
              strokeWidth="2"
            />
            <circle cx={tx} cy={ty} r="8" stroke={ink} fill="none" strokeWidth="1.15" />
          </g>
        )}
      </svg>
      <div
        className="traceTip"
        dir="rtl"
        role="status"
        data-compact={compact}
        data-brief={brief ? (room >= 81 ? 'short' : 'tiny') : undefined}
        data-extended={extended}
        data-pinned={pinned}
        style={{ left, top, width, borderColor: ink + '69' }}
      >
        {bin ? (
          <>
            <div>
              <strong>
                {bin.count === 1 ? 'שעה אחת' : bin.count + ' שעות'} מתוך {data.length}
              </strong>
              <bdi dir="ltr">{Math.round((bin.count * 1000) / data.length) / 10}%</bdi>
            </div>
            <bdi dir="ltr">
              {axisNumber(bin.lo)} – {axisNumber(bin.hi)}
            </bdi>
            <small>
              {bin.alerts
                ? bin.alerts === 1
                  ? 'שעה אחת עם התרעה'
                  : bin.alerts + ' שעות עם התרעה'
                : bin.count
                  ? 'כל השעות מתחת לסף'
                  : 'אין מדידות בטווח הזה'}
            </small>
          </>
        ) : (
          point &&
          item && (
            <>
              <header>
                <span>{item.def.name}</span>
                <bdi dir="ltr">{stamp(point.hour)}</bdi>
              </header>
              <div>
                <strong style={{ color: ink }} dir="ltr">
                  {point.value > p.top ? '↑ ' : point.value < p.low ? '↓ ' : ''}
                  {reading(point.value, threshold)}
                </strong>
                <span className="sideSr">{levelText[item.severity]}</span>
              </div>
              <small>
                {combined ? 'שיא בקטגוריה' : 'ממוצע'}{' '}
                <bdi dir="ltr">
                  {combined ? reading(item.peak, item.def.limits[0]) : reading(mean(point))}
                </bdi>{' '}
                ·{' '}
                {item.checks === 1 ? 'בדיקה אחת' : item.checks + ' בדיקות'}
              </small>
              <small>
                סף התרעה <bdi dir="ltr">{exact(item.def.limits[0])}</bdi>
              </small>
              {extended && change !== undefined && (
                <small>
                  {combined ? 'שינוי בשיא היחסי' : 'לעומת השעה הקודמת'}{' '}
                  <bdi dir="ltr">
                    {change > 0 ? '+' : ''}
                    {reading(change)}
                  </bdi>
                </small>
              )}
              {showBlock && (
                <div className="tipReference">
                  <small>
                    חציון ב־{block.count} שעות · <bdi dir="ltr">{reading(block.middle)}</bdi>
                  </small>
                  <small>
                    טווח השיאים{' '}
                    <bdi dir="ltr">
                      {readingSpan(block.low, block.high)}
                    </bdi>
                  </small>
                </div>
              )}
              {showReference && (
                <div className="tipReference">
                  <small>טווח אופייני · {reference.days} ימים</small>
                  <small>
                    <bdi dir="ltr">
                      {readingSpan(reference.lo, reference.hi)}
                    </bdi>{' '}
                    · {outside}
                  </small>
                </div>
              )}
            </>
          )
        )}
      </div>
    </>
  )
}

export function Selection({ p, span, accent }: { p: Frame; span: WindowHours; accent: string }) {
  const a = Math.max(p.left, p.x(span.from) - p.pitch / 2)
  const b = Math.min(p.right, p.x(span.to) + p.pitch / 2)
  const h = p.bottom - p.head
  const label = hourlyClock(span.from) + ' – ' + hourlyClock(span.to)
  const title = lengthOf(span) <= 24 ? label : dateKey(span.from) + ' – ' + dateKey(span.to)
  const w = Math.min(156, p.width - 12, 28 + title.length * 8)
  const x = clamp((a + b) / 2, w / 2 + 5, p.width - w / 2 - 5)
  return (
    <g className="selection" aria-hidden="true" data-selected-hours={lengthOf(span)}>
      <rect x={p.left} y={p.head} width={a - p.left} height={h} fill="#06111d" opacity=".61" />
      <rect x={b} y={p.head} width={p.right - b} height={h} fill="#06111d" opacity=".61" />
      <rect x={a} y={p.head} width={b - a} height={h} fill={accent} opacity=".1" />
      {[a, b].map((v) => (
        <path key={v} d={`M${v} ${p.head}v${h}`} stroke={accent} strokeWidth="1.6" />
      ))}
      <rect
        x={x - w / 2}
        y={p.head - 9}
        width={w}
        height="26"
        rx="8"
        fill="#0d2230"
        stroke={accent}
      />
      <text
        x={x}
        y={p.head + 9}
        textAnchor="middle"
        style={{ fontSize: 13, fill: accent, fontWeight: 600 }}
      >
        {title}
      </text>
    </g>
  )
}
