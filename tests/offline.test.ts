import { describe, expect, it } from 'vitest'
import * as T from '../src/core/tycoon'
import { TYCOON } from '../src/data/balance'

/** Offline time is paid at the offline rate, so leaving the game for
 * an hour is worth well under an hour of full-speed play, and the
 * credited time is capped. */
describe('applyOffline', () => {
  const base = () => {
    const g = T.newTycoon('Tes', 7)
    return { ...g, regulars: [{ ...T.newTycoon('X', 1).regulars[0]! }] }
  }

  it('short gaps under two minutes credit nothing', () => {
    const g = base()
    const r = T.applyOffline(g, 90)
    expect(r.error).toBeUndefined()
    expect(r.state.totalDays).toBe(g.totalDays)
    expect(r.state.minute).toBe(g.minute)
    expect(r.events).toHaveLength(0)
  })

  it('one hour away advances 30 game days at the offline rate', () => {
    const g = base()
    const r = T.applyOffline(g, 3600)
    const gameMinutes = 3600 * TYCOON.minutesPerSecond * TYCOON.offlineRate
    expect(r.state.totalDays).toBe(Math.floor(gameMinutes / TYCOON.minutesPerDay))
    expect(r.events[0]).toMatch(/Selama kamu pergi/)
  })

  it('credits less than the same time played at full speed', () => {
    const g = base()
    const offline = T.applyOffline(g, 3600).state
    const online = T.tick(g, 3600 * TYCOON.minutesPerSecond).state
    expect(offline.totalDays).toBeLessThan(online.totalDays)
  })

  it('caps at offlineCapHours', () => {
    const g = base()
    const capped = T.applyOffline(g, TYCOON.offlineCapHours * 3600).state
    const longer = T.applyOffline(g, TYCOON.offlineCapHours * 3600 * 4).state
    expect(longer.totalDays).toBe(capped.totalDays)
    expect(longer.minute).toBe(capped.minute)
  })
})
