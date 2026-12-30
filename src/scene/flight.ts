import type { XY } from '../atlas/boundaries.ts'

export type Pose = { rotation: number; pitch: number; zoom: number; shift: XY; north?: number }

const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => t * t * (3 - 2 * t)
export const mixPose = (a: Pose, b: Pose, t: number): Pose => ({
  north: mix(a.north ?? 0, b.north ?? 0, t),
  rotation: mix(a.rotation, b.rotation, t),
  pitch: mix(a.pitch, b.pitch, t),
  zoom: Math.exp(mix(Math.log(a.zoom), Math.log(b.zoom), t)),
  shift: [mix(a.shift[0], b.shift[0], t), mix(a.shift[1], b.shift[1], t)],
})

// The orbit is a function of elapsed time, not frame count. Ease to rest on
// the fitted view. Restore the district fills, typography and leaders on approach.
export function tourFrame(
  start: Pose,
  target: Pose,
  fraction: number,
  compact = false,
  detail = false,
) {
  if (fraction <= 0) return { pose: start, fade: 1 }
  if (fraction >= 1) return { pose: target, fade: 1 }
  const p = Math.min(1, fraction / 0.895)
  const t = ease(p)
  const arc = Math.sin(Math.PI * t)
  const swing = Math.sin(Math.PI * 2 * t)
  const pose = mixPose(start, target, ease(Math.min(1, p / 0.46)))
  // Favor a shallow seaward angle, then reveal the east-facing cut.
  pose.rotation -= (detail ? 0.31 : compact ? 0.35 : 0.51) * swing
  pose.pitch += Math.min(0, (compact ? 0.48 : 0.442) - target.pitch) * arc
  pose.zoom *= 1 + (detail ? 0.055 : compact ? 0.075 : 0.067) * arc
  const fade =
    1 - ease(Math.min(1, fraction / 0.125)) + ease(Math.max(0, (fraction - 0.895) / 0.105))
  return { pose, fade }
}
