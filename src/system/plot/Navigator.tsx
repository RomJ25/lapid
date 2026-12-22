import { useMemo, useRef, type PointerEvent } from 'react'
import { Minus, Plus, Scan } from 'lucide-react'
import { HOUR, stamp } from '../../insights/time'
import type { Sample } from '../series'
import { clamp, fit, zoom, lengthOf, trace, type WindowHours } from './model'

type Props = {
  full: WindowHours
  view: WindowHours
  data: Sample[]
  accent: string
  center?: number
  onChange: (v: WindowHours, tracking?: boolean) => void
}
type Drag = {
  x: number
  pointer: number
  view: WindowHours
  mode: 'start' | 'move' | 'end' | 'select'
}
// Uses the entire clock selection. Neither dragging nor zooming requests new data.
export function Navigator({ full, view, data, accent, center, onChange }: Props) {
  const drag = useRef<Drag | undefined>(undefined)
  const count = lengthOf(full),
    span = lengthOf(view)
  const first = (view.from - full.from) / HOUR,
    last = (view.to - full.from) / HOUR
  const chart = useMemo(() => {
    const max = data.reduce((n, p) => Math.max(n, p.value), 0.001)
    const x = (h: number) => 4 + (992 * ((h - full.from) / HOUR + 0.5)) / count
    return trace(data, x, (v) => 31 - (26 * v) / max, 34)
  }, [data, full, count])
  function coord(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1)
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || drag.current) return
    const x = coord(e),
      w = e.currentTarget.getBoundingClientRect().width
    const dl = (x - first / count) * w,
      dr = ((last + 1) / count - x) * w
    const radius = e.pointerType === 'touch' ? 16 : 10
    const inside = dl >= 0 && dr >= 0
    const mode =
      inside && span < count && dl + dr < radius * 2
        ? 'move'
        : Math.abs(dl) <= radius
          ? 'start'
          : Math.abs(dr) <= radius
            ? 'end'
            : !e.shiftKey && inside && span < count
              ? 'move'
              : 'select'
    drag.current = { pointer: e.pointerId, view, x, mode }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLDivElement>, released = false) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    const x = coord(e),
      n = lengthOf(d.view),
      offset = Math.round((x - d.x) * count)
    const i = Math.min(count - 1, Math.floor(x * count)),
      j = Math.min(count - 1, Math.floor(d.x * count))
    const from = (d.view.from - full.from) / HOUR
    const track = (window: WindowHours) => onChange(window, true)
    if (d.mode === 'move') track(fit(full, d.view.from + offset * HOUR, n))
    else if (d.mode === 'start') {
      const a = clamp(from + offset, 0, from + n - 2)
      track(fit(full, full.from + a * HOUR, from + n - a))
    } else if (d.mode === 'end') track(fit(full, d.view.from, clamp(n + offset, 2, count - from)))
    else if (i !== j) track(fit(full, full.from + Math.min(i, j) * HOUR, Math.abs(i - j) + 1))
    else if (released) {
      const size = n === count ? Math.max(2, Math.round(n / 3)) : n
      onChange(fit(full, full.from + (i - Math.floor(size / 2)) * HOUR, size))
    }
    if (released) drag.current = undefined
  }
  const text = stamp(view.from) + ' – ' + stamp(view.to)
  return (
    <div className="navigator" dir="ltr" role="group" aria-label="הגדלת מקטע בגרף">
      <button
        title="הקטנה"
        aria-label="הקטנה"
        disabled={span === count}
        onClick={() => onChange(zoom(full, view, 2, center))}
      >
        <Minus />
      </button>
      <div
        className="overview"
        tabIndex={0}
        role="slider"
        aria-label="מיקום המקטע. חצים להזזה, פלוס ומינוס לשינוי ההגדלה"
        aria-valuetext={text}
        aria-valuemin={0}
        aria-valuemax={count - span}
        aria-valuenow={first}
        title="גרירה לבחירת מקטע או להזזה. לחיצה כפולה לאיפוס"
        onPointerDown={down}
        onPointerMove={(e) => move(e)}
        onPointerUp={(e) => move(e, true)}
        onPointerCancel={() => {
          drag.current = undefined
        }}
        onLostPointerCapture={() => {
          drag.current = undefined
        }}
        onDoubleClick={() => onChange(full)}
        onKeyDown={(e) => {
          if (e.altKey || e.ctrlKey || e.metaKey) return
          const step = Math.max(1, Math.round(span / 5))
          const actions: Record<string, () => WindowHours> = {
            ArrowRight: () => fit(full, view.from + step * HOUR, span),
            ArrowLeft: () => fit(full, view.from - step * HOUR, span),
            Home: () => fit(full, full.from, span),
            End: () => fit(full, full.to, span),
            '+': () => zoom(full, view, 0.5, center),
            '=': () => zoom(full, view, 0.5, center),
            '-': () => zoom(full, view, 2, center),
            Escape: () => full,
          }
          if (Object.hasOwn(actions, e.key)) {
            e.preventDefault()
            onChange(actions[e.key]())
          }
        }}
      >
        <svg viewBox="0 0 1000 36" preserveAspectRatio="none" aria-hidden="true">
          <path d={chart.area} fill={accent} opacity=".12" />
          <path
            d={chart.line}
            stroke={accent}
            fill="none"
            strokeWidth="1.45"
            opacity=".87"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={chart.isolated}
            stroke={accent}
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div
          className="brush"
          style={{
            left: (100 * first) / count + '%',
            right: (100 * (count - last - 1)) / count + '%',
          }}
        >
          <i />
          <i />
        </div>
      </div>
      <button
        title="הגדלה"
        aria-label="הגדלה"
        disabled={span <= 2}
        onClick={() => onChange(zoom(full, view, 0.5, center))}
      >
        <Plus />
      </button>
      <button
        aria-label="כל הטווח"
        title="כל הטווח"
        disabled={span === count}
        onClick={() => onChange(full)}
      >
        <Scan />
      </button>
    </div>
  )
}
