import { clamp, clampStat, nextRandom } from '../src/core/rng'
import { BALANCE } from '../src/data/balance'

describe('rng', () => {
  it('deterministic for same seed', () => {
    let a = 42; let b = 42; const seqA: number[] = []; const seqB: number[] = []
    for (let i = 0; i < 100; i++) {
      const ra = nextRandom(a); a = ra.state; seqA.push(ra.value)
      const rb = nextRandom(b); b = rb.state; seqB.push(rb.value)
    }
    expect(seqA).toEqual(seqB)
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true)
  })
  it('different seeds differ', () => {
    expect(nextRandom(1).value).not.toBe(nextRandom(2).value)
  })
  it('clamp bounds', () => {
    expect(clamp(5, 0, 10)).toBe(5); expect(clamp(-1, 0, 10)).toBe(0); expect(clamp(99, 0, 10)).toBe(10)
    expect(clampStat(101)).toBe(100); expect(clampStat(-3)).toBe(0)
  })
  it('balance has 5 menus', () => {
    expect(Object.keys(BALANCE.menus)).toHaveLength(5)
  })
})
