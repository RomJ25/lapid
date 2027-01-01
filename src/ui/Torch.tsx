import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { torchMark } from './art.js'
import {
  arrive,
  breathe,
  homeLit,
  holdHome,
  homeHeld,
  keepFlame,
  serveHome,
  stillFlame,
  watchHome,
} from './torchMotion'

// lit: the service answers. kindling: something is being read right now.
// ember: the connection is lost, and the coal waits for it.
export type Flame = 'lit' | 'kindling' | 'ember'
type Props = { state?: Flame; waiting?: string; alive?: boolean }
export const Torch = memo(function Torch({ state = 'lit', waiting, alive }: Props) {
  const id = 't' + useId().replace(/[^a-z0-9]/gi, '')
  const ref = useRef<HTMLSpanElement>(null)
  // Smoke rises from a flame that went out, never from a coal that was not lit yet.
  const [seen, see] = useState({ state, out: false })
  if (seen.state !== state) see({ state, out: state === 'ember' })
  useLayoutEffect(() => {
    if (state !== 'lit') stillFlame(ref.current!)
  }, [state])
  useEffect(() => {
    if (alive && state === 'lit') return breathe(ref.current!)
  }, [alive, state])
  // Remember where a waiting torch stood. Its flame can then travel to the header
  // after React has already replaced it with the content it was waiting for.
  useLayoutEffect(() => {
    const el = ref.current!
    if (!waiting || state !== 'kindling') return
    const release = holdHome()
    return () => {
      keepFlame(waiting, el)
      release()
    }
  }, [waiting, state])
  return (
    <span
      ref={ref}
      className="torch"
      data-flame={state}
      data-out={seen.out || undefined}
      data-waiting={!!waiting || undefined}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: torchMark(id, !!waiting) }}
    />
  )
})
// Call from the component that owns the waiting torch. The content is already on
// screen when the flame leaves, so the flight never delays it.
export function useArrival(name: string, ready: boolean) {
  useLayoutEffect(() => {
    if (ready) arrive(name)
  }, [name, ready])
}
// The header's torch. On the first load its coal waits for the flame that burns in
// the middle of the screen, so there is never more than one. A slow machine does
// not keep it waiting for long.
export function useHome(ready: boolean) {
  const held = useSyncExternalStore(watchHome, homeHeld)
  useLayoutEffect(() => serveHome(ready), [ready])
  useEffect(() => {
    if (!ready) return
    if (!held) return homeLit()
    const timer = window.setTimeout(homeLit, 5000)
    return () => window.clearTimeout(timer)
  }, [ready, held])
  return ready && !held
}
