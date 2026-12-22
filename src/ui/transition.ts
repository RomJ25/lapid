import { flushSync } from 'react-dom'

// A scene change can carry one icon between the launcher and the chart.
// Only that icon is extracted from the workspace snapshot. The chart-only
// transition leaves the surrounding UI (including the clock) in place.
type Motion = { scope?: 'scene' | 'plot'; carry?: string }
let running: ViewTransition | undefined
let revision = 0
const token = (id: string) => '--carry-' + (id ? 'id-' + id : 'all')

export function sharedIcon(id: string) {
  return { viewTransitionName: 'var(' + token(id) + ', none)' }
}

export function transition(update: () => void, { scope = 'scene', carry }: Motion = {}) {
  const request = ++revision
  const root = document.documentElement
  running?.skipTransition()
  running = undefined
  if (root.dataset.carry) root.style.removeProperty(root.dataset.carry)
  delete root.dataset.carry
  delete root.dataset.motion
  if (
    !document.startViewTransition ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
    document.hidden
  ) {
    delete root.dataset.nativeNavigation
    update()
    return
  }

  let committed = false
  const commit = () => {
    if (committed || request !== revision) return
    committed = true
    flushSync(update)
  }
  const finish = () => {
    if (request !== revision) return
    if (carry !== undefined) root.style.removeProperty(token(carry))
    delete root.dataset.carry
    delete root.dataset.motion
    running = undefined
  }
  root.dataset.nativeNavigation = 'on'
  root.dataset.motion = scope
  if (carry !== undefined) {
    root.dataset.carry = token(carry)
    root.style.setProperty(token(carry), 'lapid-icon')
  }
  try {
    const effect = document.startViewTransition(commit)
    running = effect
    // An interrupted or unsupported capture still needs to deliver the navigation.
    void effect.ready.catch(commit)
    void effect.finished.then(finish, finish)
  } catch {
    finish()
    delete root.dataset.nativeNavigation
    commit()
  }
}
