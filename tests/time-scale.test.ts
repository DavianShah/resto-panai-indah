import { nextSpeed, timeScale, SPEEDS } from '../src/core/time-scale'

describe('time scale', () => {
  it('pause stops everything, speed scales it', () => {
    expect(timeScale(true, 1)).toBe(0)
    expect(timeScale(true, 2)).toBe(0)
    expect(timeScale(false, 0.5)).toBe(0.5)
    expect(timeScale(false, 1)).toBe(1)
    expect(timeScale(false, 2)).toBe(2)
  })
  it('cycles 0.5 -> 1 -> 2 -> 0.5', () => {
    expect(nextSpeed(0.5)).toBe(1)
    expect(nextSpeed(1)).toBe(2)
    expect(nextSpeed(2)).toBe(0.5)
    expect(SPEEDS).toEqual([0.5, 1, 2])
  })
})
