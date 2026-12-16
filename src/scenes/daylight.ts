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
  const bell = (c: number) => Math.max(0, 1 - Math.abs(minute - c) / 150)
  return Math.max(bell(390), bell(1110))
}
