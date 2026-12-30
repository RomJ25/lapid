import { memo, useId, useMemo } from 'react'
import { lengthOf, type Frame } from './model'
import type { Sample } from '../series'
import { gaps, groupSamples, referencePath, round, type ReferenceMap } from './analysis'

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
          fill="#80b8fa"
          fillOpacity=".18"
          stroke="#95c1ff"
          strokeWidth=".85"
          strokeOpacity=".56"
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
  runs,
}: BandProps) {
  const id = 'span' + useId().replace(/\W/g, '')
  const paths = useMemo(() => {
    let whiskers = '',
      centers = '',
      means = '',
      area = '',
      excess = '',
      isolated = ''
    const x = (t: number) => round(p.x(t)),
      y = (n: number) => round(p.y(n))
    for (const run of runs ?? groupSamples(data, stride)) {
      let line = '',
        reverse = '',
        mid = '',
        avg = ''
      for (const b of run) {
        const cx = x((b.from + b.to) / 2)
        // Peak labels, markers and whiskers land on the actual peak hour.
        const hx = x(b.peak.hour)
        const a = y(b.high),
          z = y(b.low),
          m = y(b.middle)
        const start = line ? 'L' : 'M'
        line += start + hx + ' ' + a
        reverse = 'L' + cx + ' ' + z + reverse
        mid += start + cx + ' ' + m
        avg += start + cx + ' ' + y(b.avg)
        whiskers += 'M' + hx + ' ' + a + 'V' + z
        if (threshold !== undefined && b.high >= threshold)
          excess += 'M' + hx + ' ' + a + 'V' + y(Math.max(threshold, b.low))
        if (run.length === 1) isolated += 'M' + cx + ' ' + m + 'h.01'
      }
      centers += mid
      means += avg
      area += line + reverse + 'Z'
    }
    return { whiskers, centers, means, area, excess, isolated }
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
          <stop stopColor={accent} stopOpacity=".045" />
          <stop offset=".76" stopColor={accent} stopOpacity=".28" />
          <stop offset="1" stopColor={accent} stopOpacity=".11" />
        </linearGradient>
      </defs>
      {!comparison && <path d={paths.area} stroke="none" fill={'url(#' + id + ')'} />}
      <path
        d={paths.whiskers}
        strokeWidth={comparison ? 1.15 : 1.45}
        opacity={comparison ? 0.42 : 0.45}
      />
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
