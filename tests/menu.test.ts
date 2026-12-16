import * as T from '../src/core/tycoon'
import { TYCOON } from '../src/data/balance'
import { parseSave, serializeSave } from '../src/save/save'

describe('menu & dapur', () => {
  it('starts with telur dadar + ayam pop only', () => {
    const s = T.newTycoon('A', 5)
    const mm = T.menuMetrics(s)
    expect(mm.variety).toBe(2)
    expect(s.menu.telur_dadar.unlocked).toBe(true)
    expect(s.menu.ayam_pop.unlocked).toBe(true)
    expect(s.menu.rendang.unlocked).toBe(false)
    expect(mm.availablePortions).toBeGreaterThan(0)
    expect(mm.priceIndex).toBeCloseTo(1)
  })
  it('unlock gates: level, reputation, cash', () => {
    const s = T.newTycoon('A', 5)
    expect(T.unlockDish(s, 'rendang').error).toContain('level')
    const lv2 = { ...s, level: 2, reputation: 40 }
    expect(T.unlockDish(lv2, 'rendang').error).toContain('reputasi')
    const poor = { ...s, level: 2, reputation: 60, cash: 100_000 }
    expect(T.unlockDish(poor, 'rendang').error).toContain('Kas')
    const ok = T.unlockDish({ ...s, level: 2, reputation: 60 }, 'rendang')
    expect(ok.error).toBeUndefined()
    expect(ok.state.menu.rendang.unlocked).toBe(true)
    expect(ok.state.menu.rendang.sajian).toBeGreaterThan(0)
    expect(ok.state.cash).toBe(s.cash - TYCOON.menu.dishes.rendang.unlockCost)
    expect(T.unlockDish(ok.state, 'rendang').error).toBeTruthy()
  })
  it('pricing elasticity: higher price, lower demand factor', () => {
    const s = T.newTycoon('A', 5)
    const base = T.dishDemandPerDay(s)
    const pricey = T.setDishPrice(T.setDishPrice(s, 'telur_dadar', 18_000).state, 'ayam_pop', 32_000).state
    expect(T.menuMetrics(pricey).priceIndex).toBeGreaterThan(1.5)
    expect(T.dishDemandPerDay(pricey)).toBeLessThan(base * 0.75)
    const cheap = T.setDishPrice(T.setDishPrice(s, 'telur_dadar', 6_000).state, 'ayam_pop', 11_000).state
    expect(T.dishDemandPerDay(cheap)).toBeGreaterThan(base * 1.25)
    // clamp to sane range
    const clamped = T.setDishPrice(s, 'telur_dadar', 999_999).state
    expect(clamped.menu.telur_dadar.price).toBeLessThanOrEqual(18_000)
  })
  it('cook batch consumes bahan, score sets quality, daily limit', () => {
    let s = T.newTycoon('A', 5)
    const bahanBefore = s.menu.telur_dadar.bahan
    const r = T.cookDish(s, 'telur_dadar', 20)
    expect(r.error).toBeUndefined(); s = r.state
    expect(s.menu.telur_dadar.bahan).toBe(bahanBefore - 20)
    expect(s.menu.telur_dadar.sajian).toBeGreaterThan(30)
    expect(s.menu.telur_dadar.quality).toBeGreaterThan(65)
    const bad = T.cookDish(T.newTycoon('A', 5), 'rendang', 20)
    expect(bad.error).toBeTruthy() // locked
    let noBahan = T.newTycoon('A', 5)
    noBahan = { ...noBahan, menu: { ...noBahan.menu, telur_dadar: { ...noBahan.menu.telur_dadar, bahan: 0 } } }
    expect(T.cookDish(noBahan, 'telur_dadar', 20).error).toContain('Bahan')
  })
  it('buy bahan bulk discount', () => {
    const s = T.newTycoon('A', 5)
    const r20 = T.buyBahan(s, 'ayam_pop', 20).state
    expect(s.cash - r20.cash).toBe(9_000 * 20)
    const r100 = T.buyBahan(s, 'ayam_pop', 100).state
    expect(s.cash - r100.cash).toBe(Math.round(9_000 * 100 * 0.9))
    expect(r100.menu.ayam_pop.bahan).toBe(s.menu.ayam_pop.bahan + 100)
  })
  it('stock consumption and stockout stops dish revenue', () => {
    let s = T.newTycoon('A', 5)
    s = T.tick(s, 1440 * 2).state
    expect(s.stats.portionsSold).toBeGreaterThan(0)
    expect(s.menu.telur_dadar.sajian).toBeLessThan(30)
    // drain everything: no sajian -> no portions sold, demand unmet
    let empty = T.newTycoon('A', 5)
    for (const id of T.DISH_IDS) empty.menu[id] = { ...empty.menu[id], sajian: 0, bahan: 0 }
    const soldBefore = empty.stats.portionsSold
    empty = T.tick(empty, 1440).state
    expect(empty.stats.portionsSold).toBe(soldBefore)
    expect(T.menuMetrics(empty).stockout).toBe(true)
  })
  it('quality drives reputation direction', () => {
    const mk = (quality: number) => {
      const s = T.newTycoon('A', 5)
      for (const id of T.DISH_IDS) {
        s.menu[id] = { ...s.menu[id], quality, bahan: 500, sajian: 200 }
      }
      return T.tick(s, 1440 * 20).state
    }
    const good = mk(95); const bad = mk(25)
    expect(good.reputation).toBeGreaterThan(bad.reputation + 10)
  })
  it('juru masak auto-cooks and raises quality floor', () => {
    let s = { ...T.newTycoon('A', 5), level: 3 }
    s = T.toggleStaff(s, 'juruMasak').state
    expect(T.qualityFloor(s)).toBeGreaterThan(T.qualityFloor(T.newTycoon('A', 5)))
    for (const id of T.DISH_IDS) s.menu[id] = { ...s.menu[id], sajian: 0 }
    s = T.tick(s, 1440 * 2).state
    expect(T.menuMetrics(s).availablePortions).toBeGreaterThan(0)
  })
  it('save v3 round-trip and v2 migration adds menu', () => {
    let s = { ...T.newTycoon('Sari', 21), level: 2, reputation: 60 }
    s = T.unlockDish(s, 'rendang').state
    s = T.setDishPrice(s, 'rendang', 28_000).state
    const back = parseSave(serializeSave(s))
    expect(back.state?.schemaVersion).toBe(4)
    expect(back.state?.menu.rendang.unlocked).toBe(true)
    expect(back.state?.menu.rendang.price).toBe(28_000)
    // v2 save: strip menu/daily/stats additions, set version 2 + priceLevel
    const raw = JSON.parse(serializeSave(T.newTycoon('Lama', 5))) as Record<string, unknown>
    raw['schemaVersion'] = 2; raw['priceLevel'] = 1.2
    delete raw['menu']
    const daily = raw['daily'] as Record<string, unknown>
    delete daily['cooked']; delete daily['demandPortions']; delete daily['soldPortions']
    const stats = raw['stats'] as Record<string, unknown>
    delete stats['portionsSold']; delete stats['dishesUnlocked']
    const migrated = parseSave(JSON.stringify(raw))
    expect(migrated.error).toBeUndefined()
    expect(migrated.state?.schemaVersion).toBe(4)
    expect(migrated.state?.menu.telur_dadar.unlocked).toBe(true)
    expect(migrated.state?.menu.telur_dadar.price).toBe(12_000) // 10rb x1.2
    expect(migrated.state?.cash).toBe(15_000_000)
  })
})
