import { flushSync } from 'react-dom'
import { localOnly, localReveal, noteRoute, reducedMotion, iconBox, carryLocal } from './motion'
import { landFlame } from './torchMotion'
import { listenMotion } from './preference'

type Motion = { scope?: 'scene' | 'plot'; carry?: string }
let cancelCurrent: (() => void) | undefined
const token = (id: string) => '--carry-' + (id ? 'id-' + id : 'all')
export function sharedIcon(id: string) {
  return { viewTransitionName: 'var(' + token(id) + ', none)' }
}

// A navigation is its own transaction. Capture may throw, time out, finish
// before ready, or omit the callback. Each action can commit only once, and a
// quick next action first applies the one that is still being captured.
export function transition(update: () => void, { scope = 'scene', carry }: Motion = {}) {
  cancelCurrent?.()
  landFlame()
  const root = document.documentElement
  root.dataset.navigated = 'true'
  let ended = false,
    committed = false,
    ready = false,
    readyAt = 0
  let effect: ViewTransition | undefined
  let timer: number | undefined
  const from = carry === undefined ? undefined : iconBox(carry)
  const commit = () => {
    if (ended || committed) return
    committed = true
    flushSync(update)
  }
  const release = listenMotion(() => {
    if (reducedMotion()) fallback('הפחתת תנועה')
  })
  const hidden = () => {
    if (document.hidden) fallback('לשונית מוסתרת')
  }
  function finish(skip = false) {
    if (ended) return
    ended = true
    release()
    document.removeEventListener('visibilitychange', hidden)
    window.clearTimeout(timer)
    if (carry !== undefined) root.style.removeProperty(token(carry))
    delete root.dataset.carry
    delete root.dataset.motion
    cancelCurrent = undefined
    if (skip)
      try {
        effect?.skipTransition?.()
      } catch {
        /* the engine already discarded the capture */
      }
  }
  function fallback(reason: string) {
    if (ended) return
    commit()
    finish(true)
    if (reducedMotion() || document.hidden) {
      noteRoute(document.hidden ? 'לשונית מוסתרת' : 'הפחתת תנועה')
      return
    }
    const el = document.querySelector<HTMLElement>(scope === 'plot' ? '.desk .plot' : '.desk')
    if (!el) {
      noteRoute('רכיב המעבר חסר')
      return
    }
    const endIcon = carry === undefined ? undefined : carryLocal(carry, from)
    const endReveal = localReveal(el, scope)
    cancelCurrent = () => {
      endIcon?.()
      endReveal()
      cancelCurrent = undefined
    }
    noteRoute('מקומי · ' + reason)
  }
  cancelCurrent = () => {
    commit()
    finish(true)
  }
  if (document.hidden || reducedMotion()) return fallback('ללא תנועה')
  if (localOnly()) return fallback('בחירה ידנית')
  if (typeof document.startViewTransition !== 'function') return fallback('ללא תמיכת דפדפן')
  document.addEventListener('visibilitychange', hidden)
  root.dataset.motion = scope
  if (carry !== undefined) {
    root.dataset.carry = token(carry)
    root.style.setProperty(token(carry), 'lapid-icon')
  }
  try {
    effect = document.startViewTransition(commit)
    timer = window.setTimeout(() => fallback('המתנה ממושכת'), 650)
    void effect.ready.then(
      () => {
        if (ended) return
        if (!committed) return fallback('העדכון לא הופעל')
        ready = true
        readyAt = performance.now()
        window.clearTimeout(timer)
        timer = window.setTimeout(() => fallback('המעבר לא הסתיים'), 1350)
        noteRoute('מובנה · ' + (scope === 'plot' ? 'גרף' : 'מסך'))
      },
      () => fallback('לכידה נכשלה'),
    )
    void effect.finished.then(
      () => {
        if (!ready || !committed) fallback('לכידה לא הושלמה')
        // A valid native scene takes at least 305 ms. Some implementations
        // resolve both promises before painting a single intermediate frame.
        else if (performance.now() - readyAt < 80) fallback('מעבר מובנה הסתיים מיד')
        else finish()
      },
      () => fallback('מעבר נקטע'),
    )
  } catch {
    fallback('לכידה אינה זמינה')
  }
}
