/** Deterministic mulberry32-style RNG; state is a uint32 stored in GameState. */
export function nextRandom(state: number): { value: number; state: number } {
  const next = (state + 0x6d2b79f5) >>> 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296
  return { value, state: next }
}
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
export function clampStat(value: number): number {
  return clamp(value, 0, 100)
}
