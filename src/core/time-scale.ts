/**
 * One clock for the whole game.
 *
 * The speed buttons used to accelerate only the game minute counter while
 * people, traffic and the day/night grade kept animating at real time, and
 * pause stopped the clock but left the world moving. Everything that
 * advances the world now goes through this single scale.
 */
export type Speed = 0.5 | 1 | 2
export const SPEEDS: readonly Speed[] = [0.5, 1, 2]

/** Multiplier applied to every elapsed time: 0 while paused. */
export function timeScale(paused: boolean, speed: Speed): number {
  return paused ? 0 : speed
}

/** Next speed in the 0.5 -> 1 -> 2 -> 0.5 cycle. */
export function nextSpeed(speed: Speed): Speed {
  return speed === 0.5 ? 1 : speed === 1 ? 2 : 0.5
}
