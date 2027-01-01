// The source sends ordinary text. Its own numbers and dashes decide how a line
// looks, so whoever edits it needs no markup.
export type Line = {
  key: string
  kind: 'step' | 'point' | 'head' | 'text'
  mark?: string
  text: string
  // An empty line came before this one.
  gap: boolean
}
export function readLines(source: string): Line[] {
  const seen = new Map<string, number>(),
    lines: Line[] = []
  let gap = false
  for (const raw of source.split('\n')) {
    const value = raw.trim()
    if (!value) {
      gap = lines.length > 0
      continue
    }
    const copy = (seen.get(value) ?? 0) + 1
    seen.set(value, copy)
    const step = /^(\d{1,3})[.)]\s+(.+)$/.exec(value),
      point = /^[-–•*]\s+(.+)$/.exec(value)
    lines.push({
      key: copy + '/' + value,
      kind: step ? 'step' : point ? 'point' : /^.{1,60}:$/.test(value) ? 'head' : 'text',
      mark: step?.[1],
      text: step?.[2] ?? point?.[1] ?? value,
      gap,
    })
    gap = false
  }
  return lines
}
