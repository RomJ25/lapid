// A slow paint or a sleeping tab must never consume an entire camera move.
// Keep the usual real-time curve on healthy frames, limit only long gaps.
export function flightClock(duration) {
  let last
  let elapsed = 0
  // A long orbit can tolerate wider steps without cutting across the scene.
  // 150 ms frames still finish that orbit close to its intended duration.
  const maxStep = duration > 2000 ? Math.min(240, duration / 24) : Math.min(80, duration / 6)
  return (now) => {
    if (last !== undefined) elapsed += Math.min(maxStep, Math.max(0, now - last))
    last = now
    if (elapsed >= duration - 0.001) return 1
    return elapsed / duration
  }
}

// Discrete sizes avoid reallocating three buffers after every small fluctuation.
// Only samples during movement are adjusted. Still frames and prints bypass it.
export function motionBudget() {
  const steps = [1, 0.84, 0.7, 0.58, 0.48, 0.4]
  let index = 0,
    light = 0
  return (ms) => {
    if (ms > 30) {
      index = Math.min(steps.length - 1, index + (ms > 58 ? 2 : 1))
      light = 0
    } else if (ms < 16) {
      if (++light >= 7) {
        index = Math.max(0, index - 1)
        light = 0
      }
    } else light = 0
    return steps[index]
  }
}
