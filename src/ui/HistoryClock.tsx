import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Minus, Plus, X, CalendarDays } from 'lucide-react'
import {
  clock,
  day,
  duration,
  compactDuration,
  presets,
  stops,
  dialIndex,
  windowStart,
  MAX_MINUTES,
  monthToken,
  DAY,
} from '../insights/time'
const first = -136,
  last = 136,
  center = 110
function endPoint(degrees: number, radius: number) {
  const angle = (degrees * Math.PI) / 180
  return [center + radius * Math.sin(angle), center - radius * Math.cos(angle)]
}
const arc = (to: number, r: number) =>
  'M' +
  endPoint(first, r).join(',') +
  ' A' +
  r +
  ',' +
  r +
  ' 0 ' +
  (to - first > 180 ? 1 : 0) +
  ' 1 ' +
  endPoint(to, r).join(',')
const marks = Array.from({ length: 61 }, (_, i) => {
  const a = first + ((last - first) * i) / 60
  const [x1, y1] = endPoint(a, 89),
    [x2, y2] = endPoint(a, i % 5 ? 85 : 79)
  return { x1, y1, x2, y2 }
})
type Props = {
  end?: number
  earliest?: number
  minutes: number
  time: (n: number) => void
  close: () => void
}
export function HistoryClock({ end: asOf, earliest, minutes, time, close }: Props) {
  const end = asOf ?? Date.now()
  const [preview, setPreview] = useState<number | null>(null)
  const input = useRef<SVGSVGElement>(null)
  const dragging = useRef<number | null>(null)
  const value = preview ?? minutes
  const index = Math.max(0, stops.indexOf(value))
  const fraction = index / (stops.length - 1)
  const angle = first + fraction * (last - first)
  const [x, y] = endPoint(angle, 98)
  const start = windowStart(end, value)
  const limited = earliest !== undefined && start < earliest
  useEffect(() => {
    input.current?.focus({ preventScroll: true })
  }, [])
  function choose(i: number) {
    setPreview(null)
    time(stops[Math.max(0, Math.min(stops.length - 1, i))])
  }
  function pick(e: PointerEvent<SVGSVGElement>) {
    const b = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - b.left - b.width / 2,
      dy = e.clientY - b.top - b.height / 2
    if (Math.hypot(dx, dy) < b.width * 0.23) return null
    return dialIndex(dx, dy)
  }
  const display =
    value >= monthToken(1)
      ? [value / monthToken(1), value === monthToken(1) ? 'חודש' : 'חודשים']
      : value >= DAY
        ? [value / DAY, value === DAY ? 'יממה' : 'ימים']
        : [value / 60, value === 60 ? 'שעה' : 'שעות']
  return (
    <section id="lookback" className="popover clockBox" role="dialog" aria-label="זמן אחורה">
      <div className="dialHead">
        <h3>כמה זמן לחזור אחורה?</h3>
        <button aria-label="סגירת השעון" onClick={close}>
          <X />
        </button>
      </div>
      <div className="dial">
        <svg
          ref={input}
          viewBox="0 0 220 220"
          role="slider"
          aria-label="משך הזמן אחורה"
          aria-valuetext={duration(value)}
          aria-valuemin={stops[0]}
          aria-valuemax={MAX_MINUTES}
          aria-valuenow={value}
          tabIndex={0}
          data-dragging={preview !== null}
          onPointerDown={(e) => {
            if (e.button !== 0 || dragging.current !== null) return
            const i = pick(e)
            if (i === null) return
            dragging.current = e.pointerId
            e.currentTarget.setPointerCapture(e.pointerId)
            setPreview(stops[i])
          }}
          onPointerMove={(e) => {
            if (dragging.current !== e.pointerId) return
            const i = pick(e)
            if (i !== null) setPreview(stops[i])
          }}
          onPointerUp={(e) => {
            if (dragging.current !== e.pointerId) return
            dragging.current = null
            choose(pick(e) ?? index)
          }}
          onLostPointerCapture={() => {
            if (dragging.current !== null) {
              dragging.current = null
              setPreview(null)
            }
          }}
          onPointerCancel={() => {
            dragging.current = null
            setPreview(null)
          }}
          onKeyDown={(e) => {
            if (e.altKey || e.ctrlKey || e.metaKey) return
            const keys: Record<string, number> = {
              ArrowRight: index + 1,
              ArrowUp: index + 1,
              ArrowLeft: index - 1,
              ArrowDown: index - 1,
              PageUp: index + 5,
              PageDown: index - 5,
              Home: 0,
              End: stops.length - 1,
            }
            if (Object.hasOwn(keys, e.key)) {
              e.preventDefault()
              choose(keys[e.key])
            }
          }}
        >
          <defs>
            <linearGradient x1="0" y1="1" x2="1" y2=".08" id="tintClock">
              <stop stopColor="#69bcca" />
              <stop offset=".58" stopColor="#94dfd5" />
              <stop offset="1" stopColor="#def8d3" />
            </linearGradient>
            <radialGradient id="faceClock">
              <stop stopColor="#28444c" />
              <stop offset=".78" stopColor="#182f38" />
              <stop offset="1" stopColor="#142731" />
            </radialGradient>
          </defs>
          <circle cx="110" cy="110" r="74" fill="url(#faceClock)" stroke="#5f889556" />
          <path
            d={arc(last, 98)}
            fill="none"
            stroke="#38505a"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {index > 0 && (
            <path
              d={arc(angle, 98)}
              fill="none"
              stroke="url(#tintClock)"
              strokeWidth="5"
              strokeLinecap="round"
            />
          )}
          {marks.map((props, i) => (
            <line
              key={i}
              {...props}
              stroke={i <= 60 * fraction ? '#a6e1d6' : '#63818e'}
              opacity={i % 5 ? 0.65 : 1}
              strokeWidth={i % 5 ? 1 : 1.65}
              strokeLinecap="round"
            />
          ))}
          <circle className="dialGrip" cx={x} cy={y} r="11" fill="#9ee2d62b" />
          <circle cx={x} cy={y} r="6.8" fill="#daf5e8" stroke="#132933" strokeWidth="2" />
        </svg>
        <div className="dialReadout">
          <bdi>{display[0]}</bdi>
          <span>{display[1]}</span>
        </div>
        <div className="dialAdjust" dir="ltr">
          <button aria-label="קיצור משך הזמן" disabled={!index} onClick={() => choose(index - 1)}>
            <Minus />
          </button>
          <button
            aria-label="הארכת משך הזמן"
            disabled={index === stops.length - 1}
            onClick={() => choose(index + 1)}
          >
            <Plus />
          </button>
        </div>
      </div>
      <div className="quick">
        {presets.map((n) => (
          <button
            key={n}
            data-minutes={n}
            aria-pressed={value === n}
            onClick={() => {
              setPreview(null)
              time(n)
            }}
          >
            {compactDuration(n)}
          </button>
        ))}
      </div>
      <div className="clockFoot">
        <CalendarDays />
        <div>
          <span>
            {asOf ? 'עדכון אחרון' : 'טרם התקבל עדכון. השעה כעת'} · {day(end)}{' '}
            <bdi>{clock(end)}</bdi>
          </span>
          <small>
            מתאריך {day(start)} <bdi>{clock(start)}</bdi> · כולל השעה הנוכחית
          </small>
          {limited && (
            <small>
              נתונים זמינים מ־{day(earliest)} <bdi>{clock(earliest)}</bdi>
            </small>
          )}
        </div>
      </div>
    </section>
  )
}
