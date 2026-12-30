import { listenMotion } from '../../ui/preference'
import { localReveal, noteZoom, reducedMotion } from '../../ui/motion'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { WindowHours } from './model'
import type { VerticalRequest } from './vertical'

type Plot = RefObject<HTMLDivElement | null>
// Reveal the new scale without moving any reading off its time coordinate.
// The crosshair, marks, histogram and both axes use the new frame immediately.
function reveal(plot: Plot) {
  const layer = plot.current?.querySelector<SVGGElement>('.plotData')
  if (!layer || document.hidden || reducedMotion()) return
  let cancel: () => void
  try {
    const animation = layer.animate([{ opacity: 0.48 }, { opacity: 1 }], {
      duration: 240,
      easing: 'cubic-bezier(.18,.76,.3,1)',
    })
    cancel = () => animation.cancel()
    noteZoom('הנפשת SVG')
  } catch {
    cancel = localReveal(layer, 'zoom')
  }
  const off = listenMotion(() => {
    if (reducedMotion()) cancel()
  })
  return () => {
    off()
    cancel()
  }
}

export function useZoomMotion(plot: Plot, view: WindowHours) {
  const queued = useRef<WindowHours | undefined>(undefined)
  useLayoutEffect(() => {
    const target = queued.current
    queued.current = undefined
    if (target && target.from === view.from && target.to === view.to) return reveal(plot)
  }, [view, plot])
  return (to: WindowHours, tracking: boolean) => {
    queued.current = tracking ? undefined : to
  }
}

// A preset changes the scale once. Scrubbing the handles is direct manipulation
// and never starts an animation. Data refreshes leave the chosen mode alone.
export function useValueMotion(
  plot: Plot,
  request: VerticalRequest | null,
  sqrt: boolean,
  hist: boolean,
) {
  const mode = hist
    ? 'histogram'
    : request === null
      ? sqrt
        ? 'root'
        : 'linear'
      : typeof request === 'object'
        ? 'manual'
        : request
  const last = useRef(mode)
  useLayoutEffect(() => {
    const from = last.current
    last.current = mode
    if (from !== mode && from !== 'histogram' && mode !== 'histogram' && mode !== 'manual')
      return reveal(plot)
  }, [mode, plot])
}
