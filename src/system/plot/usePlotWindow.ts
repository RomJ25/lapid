import { useMemo, useState, useRef, useEffect, useLayoutEffect, type RefObject } from 'react'
import { HOUR } from '../../insights/time'
import { fit, hourAt, lengthOf, zoom, type WindowHours, type Frame } from './model'
import { useZoomMotion } from './useZoomMotion'

const equal = (a: WindowHours, b: WindowHours) => a.from === b.from && a.to === b.to
export function usePlotWindow(
  ref: RefObject<HTMLDivElement | null>,
  full: WindowHours,
  minutes: number,
) {
  const [focus, setFocus] = useState<WindowHours>()
  const [past, remember] = useState<WindowHours[]>([])
  const view = useMemo(() => (focus ? fit(full, focus.from, lengthOf(focus)) : full), [full, focus])
  const prepare = useZoomMotion(ref, view)
  const changed = useRef(false)
  useLayoutEffect(() => {
    setFocus(undefined)
    remember([])
    changed.current = false
  }, [minutes])
  function update(next: WindowHours, tracking = false, back = false) {
    if (equal(view, next)) return
    const whole = equal(next, full)
    if (whole) remember([])
    else if (!back && (!tracking || !changed.current))
      remember((prior) => [...prior.slice(-31), view])
    changed.current = tracking
    prepare(next, tracking)
    setFocus(whole ? undefined : next)
  }
  function undo() {
    const prev = past.at(-1)
    remember((list) => list.slice(0, -1))
    update(prev ? fit(full, prev.from, lengthOf(prev)) : full, false, true)
  }
  return {
    view,
    update,
    undo,
    begin: () => {
      changed.current = false
    },
  }
}

// The wheel changes only the graph viewport. Never consume browser zoom,
// horizontal trackpad gestures, or page scrolling at a zoom boundary.
export function usePlotWheel(
  ref: RefObject<HTMLDivElement | null>,
  p: Frame,
  full: WindowHours,
  change: (v: WindowHours) => void,
  disabled: boolean,
) {
  const latest = useRef({ p, full, change, disabled })
  latest.current = { p, full, change, disabled }
  useEffect(() => {
    const el = ref.current!
    let last = -Infinity
    function handle(e: WheelEvent) {
      const { p, full, change, disabled } = latest.current
      if (
        disabled ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        !e.deltaY ||
        Math.abs(e.deltaY) < Math.abs(e.deltaX)
      )
        return
      const rect = el.getBoundingClientRect()
      if (rect.width < 1) return
      const x = ((e.clientX - rect.left) * p.width) / rect.width
      if (x < p.left || x > p.right) return
      const at = hourAt(p, x)
      const target = zoom(full, p.view, e.deltaY < 0 ? 0.5 : 2, at)
      if (equal(target, p.view)) return
      const parent = el.closest('.analysis')
      if (
        parent &&
        !parent.matches(':focus-within') &&
        parent.scrollHeight > parent.clientHeight + 1
      )
        return
      e.preventDefault()
      if (performance.now() - last < 130) return
      last = performance.now()
      change(target)
    }
    el.addEventListener('wheel', handle, { passive: false })
    return () => el.removeEventListener('wheel', handle)
  }, [ref])
}
export function around(full: WindowHours, t: number, n = 24) {
  return fit(full, t - Math.floor((n - 1) / 2) * HOUR, n)
}
