// Give RAF the first chance. After a missed deadline, use a shorter deadline
// until RAF recovers. Waiting 180 ms on every frame would limit motion to 5 Hz.
let stalledUntil = -Infinity
let browserTicks = 0
let backupTicks = 0
export function clockStats() {
  return { browserTicks, backupTicks }
}

// Exactly one pending callback per consumer. A background tab neither spins a
// timer nor advances an animation. A visible tab can recover from stalled RAF.
export function nextPaint(tick: FrameRequestCallback) {
  let ended = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let frame: number | undefined
  let generation = 0
  const disarm = () => {
    generation++
    if (frame !== undefined && typeof cancelAnimationFrame === 'function') {
      try {
        cancelAnimationFrame(frame)
      } catch {
        /* The token guards late callbacks. */
      }
    }
    frame = undefined
    clearTimeout(timer)
  }
  const cancel = () => {
    ended = true
    disarm()
    document.removeEventListener?.('visibilitychange', arm)
  }
  function fire(token: number, native: boolean) {
    if (ended || token !== generation || document.hidden) return
    const now = performance.now()
    stalledUntil = native ? -Infinity : now + 2000
    if (native) browserTicks++
    else backupTicks++
    cancel()
    tick(now)
  }
  function arm() {
    disarm()
    if (ended || document.hidden) return
    const token = generation
    let sync = true
    if (typeof requestAnimationFrame === 'function') {
      try {
        // Ignore a synchronous polyfill. A nested tick would starve input.
        frame = requestAnimationFrame(() => {
          if (!sync) fire(token, true)
        })
      } catch {
        frame = undefined
      }
    }
    sync = false
    const waiting = frame !== undefined && performance.now() >= stalledUntil
    timer = setTimeout(() => fire(token, false), waiting ? 180 : 24)
  }
  document.addEventListener?.('visibilitychange', arm)
  arm()
  return cancel
}

// Some embedded browsers lack ResizeObserver. A periodic check in that case
// also catches CSS-only layout changes (folding the sidebar, loading a font).
export function observeSize(node: HTMLElement, update: () => void) {
  if (typeof ResizeObserver === 'function') {
    try {
      const observer = new ResizeObserver(update)
      observer.observe(node)
      return () => observer.disconnect()
    } catch {
      /* Some embedded views expose an unusable observer. */
    }
  }
  window.addEventListener('resize', update)
  const id = window.setInterval(() => {
    if (!document.hidden) update()
  }, 350)
  return () => {
    window.removeEventListener('resize', update)
    window.clearInterval(id)
  }
}
