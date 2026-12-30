// All screen-space values are CSS pixels. Stay within a fixed memory budget
// for large and high-density displays. Vector labels have a separate minimum
// while moving. An export has its own budget, independent of the live DPR.
function limit(w, h, requested, side, area) {
  return Math.min(requested, side / Math.max(w, h), Math.sqrt(area / (w * h)))
}
export function screenDensity(w, h, device = 1) {
  return limit(w, h, Math.max(2, Math.min(3, device || 1)), 4096, 8_400_000)
}
export function motionDensity(w, h, quality) {
  // Preserve texture detail on a phone and at the slowest desktop tier.
  return Math.max(limit(w, h, 1.08, 700, 312_000), limit(w, h, 1.35, 1120, 755_000) * quality)
}
export function movingInkDensity(w, h, quality) {
  return limit(w, h, Math.max(1.28, 1.65 * quality), 2400, 2_500_000)
}
export function exportDensity(w, h, compact = false) {
  return limit(
    w,
    h,
    Number.POSITIVE_INFINITY,
    compact ? 2560 : 3840,
    compact ? 5_100_000 : 11_000_000,
  )
}
export function backgroundDensity(w, h, printing) {
  return printing ? limit(w, h, 8, 2688, 4_800_000) : limit(w, h, 1.65, 2230, 3_000_000)
}

// A shared image size and projection are crucial at non-integer pixel ratios.
// Rounding up would create an extra pixel on otherwise exact 4K exports.
export function pixelSize(w, h, density) {
  return [Math.max(1, Math.round(w * density)), Math.max(1, Math.round(h * density))]
}
