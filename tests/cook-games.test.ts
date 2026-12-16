import {
  COOK_GAMES, balanceScore, clampScore, cookSpeed, cookZoneHalfWidth,
  frothScore, ratioScore, rhythmScore, roundsScore, sequenceScore, zoneScore,
} from '../src/core/cook-games'
import { DISH_IDS } from '../src/core/tycoon'

describe('per-dish cooking minigames', () => {
  it('every dish has a unique mechanic with Indonesian instruction', () => {
    const mechanics = DISH_IDS.map((id) => COOK_GAMES[id].mechanic)
    expect(new Set(mechanics).size).toBe(10)
    for (const id of DISH_IDS) {
      expect(COOK_GAMES[id].title.length).toBeGreaterThan(3)
      expect(COOK_GAMES[id].instruction.length).toBeGreaterThan(10)
      expect(COOK_GAMES[id].seconds).toBeGreaterThanOrEqual(8)
      expect(COOK_GAMES[id].seconds).toBeLessThanOrEqual(14)
    }
  })
  it('all scoring functions stay within [4, 20]', () => {
    const scores = [
      zoneScore(0.5, 0.5, 0.1), zoneScore(0, 0.5, 0.05), zoneScore(1, 0.2, 0.05),
      roundsScore([]), roundsScore([20, 4, 12]),
      rhythmScore([0, 0.05, null, 0.5]), rhythmScore([]),
      ratioScore(0), ratioScore(1), ratioScore(2), ratioScore(-1),
      balanceScore([72, 45, 62], [72, 45, 62]), balanceScore([0, 100, 0], [72, 45, 62]),
      sequenceScore(5, 5, 0), sequenceScore(0, 5, 9), sequenceScore(3, 5, 1),
      frothScore(0.75, 0.75, false), frothScore(1, 0.75, true), frothScore(0, 0.75, false),
      clampScore(-99), clampScore(99),
    ]
    for (const s of scores) { expect(s).toBeGreaterThanOrEqual(4); expect(s).toBeLessThanOrEqual(20) }
  })
  it('perfect play scores near 20, poor play near floor', () => {
    expect(zoneScore(0.5, 0.5, 0.1)).toBe(20)
    expect(balanceScore([72, 45, 62], [72, 45, 62])).toBe(20)
    expect(sequenceScore(5, 5, 0)).toBe(20)
    expect(rhythmScore([0, 0.02, -0.03, 0])).toBe(20)
    expect(ratioScore(1)).toBe(20)
    expect(zoneScore(0, 0.9, 0.05)).toBeLessThan(8)
    expect(balanceScore([0, 0, 0], [72, 45, 62])).toBeLessThan(10)
    expect(sequenceScore(0, 5, 5)).toBe(4)
  })
  it('difficulty scaling: faster and narrower for harder dishes', () => {
    expect(cookSpeed(5)).toBeGreaterThan(cookSpeed(1))
    expect(cookZoneHalfWidth(5)).toBeLessThan(cookZoneHalfWidth(1))
    expect(cookZoneHalfWidth(5)).toBeGreaterThan(0.03)
  })
})
