import { useLayoutEffect, useRef, type RefObject } from 'react'
import { clamp, lengthOf, type WindowHours } from './model'

// Zoom has its own short animation. It does not snapshot the entire page,
// restart the long pen animation or interpolate values between observations.
export function useZoomMotion(plot: RefObject<HTMLDivElement | null>, view: WindowHours) {
  const queued = useRef<{ from: WindowHours; to: WindowHours } | undefined>(undefined)
  useLayoutEffect(() => {
    const job = queued.current
    queued.current = undefined
    const layer = plot.current?.querySelector<SVGGElement>('.plotData')
    if (
      !job ||
      !layer?.animate ||
      document.hidden ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      view.from !== job.to.from ||
      view.to !== job.to.to
    )
      return
    const inward = lengthOf(job.to) < lengthOf(job.from)
    const small = inward ? job.to : job.from
    const large = inward ? job.from : job.to
    const pos = ((small.from + small.to) * 0.5 - large.from) / Math.max(1, large.to - large.from)
    const origin = clamp(pos, 0, 1) * 100 + '% 50%'
    const scale = inward ? 0.91 : 1.06
    try {
      const animation = layer.animate(
        [
          { transformOrigin: origin, transform: 'scaleX(' + scale + ')', opacity: 0.32 },
          { transformOrigin: origin, transform: 'scaleX(1)', opacity: 1 },
        ],
        { duration: 310, easing: 'cubic-bezier(.16,.78,.22,1)' },
      )
      return () => animation.cancel()
    } catch {
      // Older engines can expose animate() but reject SVG transforms.
      // The requested viewport is already committed and remains interactive.
      return
    }
  }, [view, plot])
  return (to: WindowHours, tracking: boolean) => {
    queued.current = tracking ? undefined : { from: view, to }
  }
}
