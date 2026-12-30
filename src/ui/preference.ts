export type MotionChoice = 'system' | 'full' | 'still'
const key = 'halapid.motion'
const media = () => window.matchMedia?.('(prefers-reduced-motion: reduce)')
const listeners = new Set<() => void>()
let choice: MotionChoice = 'system'
let initialized = false
export const systemReduced = () => media()?.matches ?? false
export const reducedMotion = () => choice === 'still' || (choice === 'system' && systemReduced())
export const getMotion = () => choice
export function listenMotion(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
function sync() {
  document.documentElement.dataset.motionLevel = reducedMotion() ? 'still' : 'full'
  for (const listener of listeners) listener()
}
// Storage can be disabled for a file:// review or a managed profile.
export function setMotion(value: MotionChoice) {
  choice = value
  try {
    window.localStorage.setItem(key, choice)
  } catch {
    /* session only */
  }
  sync()
}
export function initMotion() {
  if (initialized) return
  initialized = true
  try {
    const saved = window.localStorage.getItem(key)
    if (saved === 'full' || saved === 'still') choice = saved
  } catch {
    /* retain the OS default */
  }
  const query = media()
  if (query?.addEventListener) query.addEventListener('change', sync)
  else query?.addListener?.(sync)
  sync()
}
