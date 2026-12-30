import { useRef, useState, type PointerEvent } from 'react'
import { dragWindow, type Frame, type WindowHours } from './model'

type Gesture = { id: number; x: number; frame: Frame; moved: boolean }
type Input = PointerEvent<SVGSVGElement>
export function usePlotDrag(p: Frame, disabled: boolean, apply: (v: WindowHours) => void) {
  const press = useRef<Gesture | undefined>(undefined)
  const didDrag = useRef(false)
  const [brush, draw] = useState<WindowHours>()
  const coordinate = (e: Input) => {
    const box = e.currentTarget.getBoundingClientRect()
    return ((e.clientX - box.left) * p.width) / Math.max(1, box.width)
  }
  function start(e: Input) {
    didDrag.current = false
    if (disabled || e.button !== 0 || e.isPrimary === false || press.current) return
    const x = coordinate(e)
    if (x < p.left - 8 || x > p.right + 8) return
    press.current = { id: e.pointerId, x, frame: p, moved: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  function clear() {
    press.current = undefined
    draw(undefined)
  }
  function track(e: Input, end = false) {
    const g = press.current
    if (!g || g.id !== e.pointerId) return false
    if (disabled || g.frame !== p) {
      clear()
      didDrag.current = true
      return true
    }
    const x = coordinate(e)
    if (Math.abs(x - g.x) >= (e.pointerType === 'touch' ? 10 : 6)) g.moved = true
    if (g.moved) {
      didDrag.current = true
      const next = dragWindow(p, g.x, x)
      if (end && next) apply(next)
      else if (!end) draw(next)
    }
    if (end) clear()
    return g.moved
  }
  function cancel() {
    if (!press.current) return
    didDrag.current = true
    clear()
  }
  return {
    brush: press.current?.frame === p ? brush : undefined,
    start,
    track,
    cancel,
    skipClick: () => didDrag.current,
  }
}
