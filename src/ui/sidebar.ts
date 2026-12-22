import type { KeyboardEvent } from 'react'

export function nameKey(s: string) {
  return s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\d]/gu, '')
}

// Keep ordinary button semantics and Tab order. Nested actions and text
// fields use their own keyboard behavior.
export function navigateRows(e: KeyboardEvent<HTMLDivElement>) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return
  if (!['Home', 'End', 'ArrowDown', 'ArrowUp'].includes(e.key)) return
  const rows = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-list-row]'),
  )
  const current = rows.indexOf(e.target as HTMLButtonElement)
  if (current < 0) return
  const next =
    e.key === 'Home'
      ? 0
      : e.key === 'End'
        ? rows.length - 1
        : current + (e.key === 'ArrowUp' ? -1 : 1)
  e.preventDefault()
  rows[next]?.focus()
}

export type FeedMode = 'alerts' | 'readings'
export function feedMode(
  preference: FeedMode | undefined,
  hasReadings: boolean,
  alertCount: number,
): FeedMode {
  return preference ?? (hasReadings && alertCount === 0 ? 'readings' : 'alerts')
}
