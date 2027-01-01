import { memo, useId, useMemo } from 'react'
import { lengthOf, type Frame } from './model'
import type { Sample } from '../series'
import { bandPath, gaps, groupSamples, referencePath, round, type ReferenceMap } from './analysis'

type Layers = { p: Frame; data: Sample[]; refs?: ReferenceMap }
export const ContextLayer = memo(function ContextLayer({ p, data, refs }: Layers) {
  const id = 'gap' + useId().replace(/\W/g, '')
  const missing = useMemo(() => gaps(data, p.view), [data, p.view])
  const path = useMemo(() => (refs ? referencePath(p, data, refs) : ''), [data, p, refs])
  return (
    <g>
      {path && (
        <path
          data-layer="reference"
          d={path}
          fill="#aebccb"
          fillOpacity=".15"
          stroke="#c3cfdb"
          strokeWidth=".85"
          strokeOpacity=".42"
          strokeLinejoin="round"
        />
      )}
      {missing.length > 0 && (
        <>
          <defs>
            <pattern
              id={id}
              width="7"
              height="7"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(33)"
            >
              <path d="M0 0V7" stroke="#7094ab" strokeWidth="1.5" opacity=".24" />
            </pattern>
          </defs>
          {missing.map((g) => {
            const l = Math.max(p.left, p.x(g.from) - p.pitch / 2),
              r = Math.min(p.right, p.x(g.to) + p.pitch / 2)
            return (
              <g key={g.from} data-missing-hours={lengthOf(g)}>
                <rect
                  x={l}
                  y={p.head}
                  width={r - l}
                  height={p.bottom - p.head}
                  fill="#061420"
                  opacity=".48"
                />
                <rect
                  x={l}
                  y={p.head}
                  width={r - l}
                  height={p.bottom - p.head}
                  fill={'url(#' + id + ')'}
                />
                {r - l > 130 && (
                  <text
                    x={(l + r) / 2}
                    y={(p.head + p.bottom) / 2}
                    textAnchor="middle"
                    direction="rtl"
                    style={{
                      fontFamily: 'LapidSans,Arial,sans-serif',
                      fontSize: 14,
                      fill: '#acc6d6',
                    }}
                  >
                    אין מדידות
                  </text>
                )}
              </g>
            )
          })}
        </>
      )}
    </g>
  )
})

type BandProps = {
  p: Frame
  data: Sample[]
  stride: number
  accent: string
  average?: boolean
  threshold?: number
  comparison?: boolean
  emphasis?: boolean
  runs?: ReturnType<typeof groupSamples>
}
export const IntervalBand = memo(function IntervalBand({
  p,
  data,
  stride,
  accent,
  average,
  threshold,
  comparison,
  emphasis,
  runs,
}: BandProps) {
  const id = 'span' + useId().replace(/\W/g, '')
  const paths = useMemo(() => {
    let whiskers = '',
      centers = '',
      means = '',
      excess = '',
      crests = '',
      isolated = ''
    const x = (t: number) => round(p.x(t)),
      y = (n: number) => round(p.y(n))
    const blocks = runs ?? groupSamples(data, stride)
    for (const run of blocks) {
      let mid = '',
        avg = ''
      for (const b of run) {
        const cx = x((b.from + b.to) / 2)
        // Peak labels, markers and whiskers land on the actual peak hour.
        const hx = x(b.peak.hour)
        const a = y(b.high),
          z = y(b.low),
          m = y(b.middle)
        const start = mid ? 'L' : 'M'
        mid += start + cx + ' ' + m
        avg += start + cx + ' ' + y(b.avg)
        whiskers += 'M' + hx + ' ' + a + 'V' + z
        if (threshold !== undefined && b.high >= threshold)
          excess += 'M' + hx + ' ' + a + 'V' + y(Math.max(threshold, b.low))
        if (b.peak.item.severity && b.high >= p.low && b.high <= p.top)
          crests += 'M' + hx + ' ' + a + 'h.01'
        if (run.length === 1) isolated += 'M' + cx + ' ' + m + 'h.01'
      }
      centers += mid
      means += avg
    }
    return { whiskers, centers, means, area: bandPath(p, blocks), excess, crests, isolated }
  }, [p, data, stride, threshold, runs])
  return (
    <g
      data-layer="observations"
      data-stride={stride}
      fill="none"
      stroke={accent}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <linearGradient
          id={id}
          x1="0"
          x2="0"
          y1={p.head}
          y2={p.bottom}
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor={accent} stopOpacity=".14" />
          <stop offset=".7" stopColor={accent} stopOpacity=".34" />
          <stop offset="1" stopColor={accent} stopOpacity=".2" />
        </linearGradient>
      </defs>
      {!comparison && <path d={paths.area} stroke="none" fill={'url(#' + id + ')'} />}
      {comparison && emphasis && (
        <path data-layer="whiskers" d={paths.whiskers} strokeWidth="1.15" opacity=".42" />
      )}
      {/* Without its whiskers a line still has to admit which blocks crossed the limit. */}
      {comparison && <path data-layer="crests" d={paths.crests} strokeWidth="3.4" opacity=".8" />}
      {paths.excess && (
        <path
          data-layer="excess"
          d={paths.excess}
          stroke="#ffad72"
          strokeWidth="1.8"
          opacity=".77"
        />
      )}
      {!comparison && <path d={paths.centers} stroke="#06121d" opacity=".55" strokeWidth="4.3" />}
      <path d={paths.centers} strokeWidth={comparison ? 1.55 : 2} />
      <path d={paths.isolated} strokeWidth="3.8" />
      {average && (
        <path
          d={paths.means}
          stroke="#dce6ff"
          data-layer="average"
          strokeWidth="1.2"
          strokeDasharray="3 3"
          opacity=".78"
        />
      )}
    </g>
  )
})
