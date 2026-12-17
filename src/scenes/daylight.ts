/** Continuous daylight from game minute, for smooth day/night.
 * darkness 0 (day) .. 1 (night): dusk 17.30-19.30, dawn 04.30-06.30.
 * warmth peaks near sunrise/sunset for the golden grade. */
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t) }
export function darknessAt(minute: number): number {
  if (minute >= 1170 || minute < 270) return 1
  if (minute >= 1050) return smooth((minute - 1050) / 120)
  if (minute < 390) return 1 - smooth((minute - 270) / 120)
  return 0
}
export function warmthAt(minute: number): number {
  // Linear bell: it has a corner at 0 (the slope jumps), so a warm grade
  // snapped on exactly as the bell left zero. Ease it with smoothstep so
  // the tint fades in and out continuously.
  const bell = (c: number) => smooth(1 - Math.abs(minute - c) / 150)
  return Math.max(bell(390), bell(1110))
}

/**
 * Phase boundaries (warung-scene phaseOf): 360, 600, 1260. How long the
 * light is already changing before a boundary, in game minutes, used to
 * stretch the visual crossfade so it is not a hard cut at the boundary.
 */
export const PHASE_BOUNDARIES = [360, 600, 1260] as const
export function minutesToBoundary(minute: number): number {
  const day = 1440
  let best = day
  for (const b of PHASE_BOUNDARIES) {
    for (const o of [b - day, b, b + day]) {
      const d = o - minute
      if (d >= 0 && d < best) best = d
    }
  }
  return best
}
