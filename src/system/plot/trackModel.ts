import type { Category } from '../../config/catalog.ts'
import type { Incident, Summary } from '../contract.ts'
import { nearest, relative, type Sample } from '../series.ts'
import type { Frame, WindowHours } from './model.ts'

// A line is always expressed in percent of this category's first limit.
// A missing measurement never becomes a zero, and never borrows a nearby reading.
export type Track = { def: Category; ink: string; samples: Sample[] }
export const inks = [
  '#63baff',
  '#cd9aff',
  '#94e58b',
  '#43e2d8',
  '#ffc16f',
  '#f89eb9',
  '#ede075',
  '#acbcff',
]

export function tracksFor(summary: Summary, categories: readonly Category[], span: WindowHours) {
  const tracks: Track[] = []
  for (const def of categories) {
    const rows = summary.grouped.get(def.id)
    if (!rows) continue
    const samples: Sample[] = []
    for (const item of rows) {
      if (item.hour < span.from) continue
      if (item.hour > span.to) break
      samples.push({ hour: item.hour, value: relative(item), item })
    }
    // Keep the legend stable as the navigator crosses a gap.
    tracks.push({ def, ink: inks[def.icon % inks.length], samples })
  }
  return tracks
}

export function atHour(track: Track, hour: number) {
  const row = track.samples[nearest(track.samples, hour)]
  return row?.hour === hour ? row : undefined
}

export function closestTrack(tracks: Track[], frame: Frame, hour: number, y: number) {
  let distance = Infinity,
    nearestSample: Sample | undefined
  for (const track of tracks) {
    const sample = atHour(track, hour)
    if (!sample) continue
    const dy = Math.abs(frame.pin(sample.value) - y)
    if (dy < distance) {
      nearestSample = sample
      distance = dy
    }
  }
  return nearestSample
}

// Shared domain for the inspector. A 300% reading must not look like a 130% reading.
export function meterScale(items: Incident[]) {
  const max = items.reduce((high, row) => Math.max(high, relative(row)), 0)
  const domain = Math.max(125, Math.ceil(max / 25) * 25)
  return { mark: 10000 / domain, width: (row: Incident) => (relative(row) / domain) * 100 }
}
