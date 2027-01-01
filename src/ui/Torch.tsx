import { memo, useId, useLayoutEffect, useRef } from 'react'
import { torchMark } from './art.js'
import { keepFlame, lightHome } from './motion'

// lit: the service answers. kindling: something is still loading, the only state
// that keeps moving. ember: the connection is lost, and the coal waits for it.
export type Flame = 'lit' | 'kindling' | 'ember'
type Props = { state?: Flame; waiting?: string }
export const Torch = memo(function Torch({ state = 'lit', waiting }: Props) {
  const id = 't' + useId().replace(/[^a-z0-9]/gi, '')
  const ref = useRef<HTMLSpanElement>(null)
  // Remember where a waiting torch stood. Its flame can then travel to the header
  // after React has already replaced it with the content it was waiting for.
  useLayoutEffect(() => {
    const el = ref.current!
    if (waiting && state === 'kindling') return () => keepFlame(waiting, el)
  }, [waiting, state])
  return (
    <span
      ref={ref}
      className="torch"
      data-flame={state}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: torchMark(id) }}
    />
  )
})
// Call from the component that owns the waiting torch. The content is already on
// screen when the flame leaves, so the flight never delays it.
export function useArrival(name: string, ready: boolean) {
  useLayoutEffect(() => {
    if (ready) lightHome(name)
  }, [name, ready])
}
