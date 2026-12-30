import { memo, useMemo, type CSSProperties } from 'react'
import { display } from '../../config/catalog'
import { stamp } from '../../insights/time'
import { atHour, type Track } from './trackModel'
import { IntervalBand } from './DetailLayers'
import { resolution } from './analysis'
import { clamp, trace, type Frame } from './model'

type LineProps = { p: Frame; track: Track; dimmed: boolean; emphasis: boolean; order: number }
const TrackLine = memo(function TrackLine({ p, track, dimmed, emphasis, order }: LineProps) {
  const { samples, ink, def } = track
  const dense = resolution(p) > 1
  const curves = useMemo(
    () => (dense ? { line: '', isolated: '' } : trace(samples, p.x, p.y, p.bottom)),
    [dense, samples, p],
  )
  return (
    <g
      data-track={def.id}
      className="compareLine"
      fill="none"
      stroke={ink}
      opacity={dimmed ? 0.23 : 1}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g className="penSweep" style={{ animationDelay: Math.min(order, 5) * 38 + 'ms' }}>
        {dense && (
          <IntervalBand p={p} data={samples} stride={resolution(p)} accent={ink} comparison />
        )}
        {emphasis && <path d={curves.line} strokeWidth="7" opacity=".13" />}
        <path d={curves.line} strokeWidth={emphasis ? 2.8 : p.pitch < 9 ? 1.28 : 2.1} />
        <path d={curves.isolated} strokeWidth={dense ? 1.65 : 5} />
        {!dense &&
          samples.length <= 50 &&
          samples.map((s) => (
            <circle
              key={s.hour}
              cx={p.x(s.hour)}
              cy={p.pin(s.value)}
              r={s.value >= 100 ? 3.7 : 2}
              stroke={s.value >= 100 ? '#0a1c2a' : ink}
              strokeWidth={s.value >= 100 ? 1.4 : 0.6}
              fill={ink}
            />
          ))}
      </g>
    </g>
  )
})

type Props = { tracks: Track[]; hour?: number; active?: string }
export function Compare({ tracks, hour, active, p, clip }: Props & { p: Frame; clip?: string }) {
  const tx = hour === undefined ? 0 : p.x(hour)
  const labelX = clamp(tx, 67, p.width - 67)
  const readings = active
    ? [...tracks.filter((t) => t.def.id !== active), ...tracks.filter((t) => t.def.id === active)]
    : tracks
  const track = tracks.find((t) => t.def.id === active)
  const reading = hour !== undefined && track ? atHour(track, hour) : undefined
  const ty = reading ? p.pin(reading.value) : 0
  const title = reading
    ? (reading.value > p.top ? '↑ ' : reading.value < p.low ? '↓ ' : '') +
      display(reading.value, '%')
    : ''
  const chip = Math.ceil(title.length * 7.9) + 18
  const left = tx + chip + 20 < p.right ? tx + 14 : tx - chip - 14
  const top = clamp(ty - 12, p.head - 11, p.bottom - 24)
  return (
    <g data-layer="comparison">
      <g clipPath={clip}>
        {tracks.map((t, i) => (
          <TrackLine
            key={t.def.id}
            p={p}
            track={t}
            order={i}
            dimmed={!!active && t.def.id !== active}
            emphasis={t.def.id === active}
          />
        ))}
      </g>
      {hour !== undefined && (
        <g data-inspect-hour={hour}>
          <path
            d={`M${tx} ${p.head}V${p.bottom}`}
            stroke="#c6e5f3"
            strokeDasharray="3 4"
            opacity=".69"
          />
          {reading && track && (
            <path
              d={`M${p.left} ${ty}H${tx}`}
              stroke={track.ink}
              strokeDasharray="3 5"
              opacity=".48"
            />
          )}
          {readings.map((t) => {
            const s = atHour(t, hour)
            if (!s) return null
            const focused = active === t.def.id
            return (
              <g key={t.def.id} data-reading={t.def.id} fill={t.ink}>
                {focused && <circle cx={tx} cy={p.pin(s.value)} r="11" opacity=".18" />}
                <circle
                  cx={tx}
                  cy={p.y(s.value)}
                  r={focused ? 6 : 4}
                  stroke="#091b29"
                  strokeWidth="2"
                />
              </g>
            )
          })}
          {reading && track && left >= p.left && (
            <g data-reading-tag={track.def.id}>
              <rect
                x={left}
                y={top}
                width={chip}
                height="24"
                rx="7"
                fill="#091c2a"
                stroke={track.ink}
                strokeOpacity=".58"
              />
              <text
                x={left + chip / 2}
                y={top + 16.5}
                textAnchor="middle"
                style={{ fontSize: 12.5, fill: track.ink, fontWeight: 600 }}
              >
                {title}
              </text>
            </g>
          )}
          <rect
            x={labelX - 63}
            y={p.bottom + 5}
            width="126"
            height="24"
            rx="7"
            fill="#264456"
            stroke="#507184"
          />
          <text
            x={labelX}
            y={p.bottom + 21}
            textAnchor="middle"
            style={{ fill: '#e1f4fc', fontSize: 12.5 }}
          >
            {stamp(hour)}
          </text>
        </g>
      )}
    </g>
  )
}
type LegendProps = Props & {
  locked?: string
  highlight: (id?: string) => void
  lock: (id?: string) => void
}
export function TrackLegend({ tracks, hour, active, locked, highlight, lock }: LegendProps) {
  return (
    <div role="group" aria-label="השוואה לפי אחוז מהסף" className="trackLegend">
      {tracks.map((t) => {
        const { id, name } = t.def
        const row = hour === undefined ? undefined : atHour(t, hour)
        return (
          <button
            key={id}
            type="button"
            style={{ '--line-ink': t.ink } as CSSProperties}
            title={name + ' · לחיצה להדגשת הקו'}
            data-strong={id === active}
            disabled={!t.samples.length}
            aria-pressed={locked === id}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'touch') highlight(id)
            }}
            onPointerLeave={() => highlight()}
            onFocus={() => highlight(id)}
            onBlur={() => highlight()}
            onClick={() => {
              lock(locked === id ? undefined : id)
              highlight()
            }}
          >
            <i aria-hidden="true" />
            <span>{name}</span>
            <bdi dir="ltr">{hour === undefined ? '' : row ? display(row.value, '%') : '—'}</bdi>
          </button>
        )
      })}
      <span className="trackAnnouncement" role="status" aria-atomic="true">
        {hour !== undefined &&
          [
            stamp(hour),
            ...tracks.map((t) => {
              const value = atHour(t, hour)
              return t.def.name + ' ' + (value ? display(value.value, '%') + ' מהסף' : 'ללא מדידה')
            }),
          ].join(', ')}
      </span>
    </div>
  )
}
