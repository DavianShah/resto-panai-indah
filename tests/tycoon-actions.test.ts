import * as T from '../src/core/tycoon'
import { TYCOON } from '../src/data/balance'

/** Fresh state with overrides; actions return a cloned state so this is safe. */
const at = (over: Partial<T.TycoonState> = {}): T.TycoonState => ({ ...T.newTycoon('Tes', 11), ...over })

describe('actions: error paths leave state untouched', () => {
  it('acceptCandidate: unknown id and full tables', () => {
    const s = at()
    expect(T.acceptCandidate(s, 999).error).toContain('tidak ditemukan')
    const full = at({ regulars: [] })
    while (full.regulars.length < T.capacity(full)) {
      const r = T.acceptCandidate(full, full.candidates[0]!.id)
      expect(r.error).toBeUndefined()
      full.regulars = r.state.regulars
      full.candidates = [...r.state.candidates, { ...r.state.regulars[0]!, id: 900 + full.regulars.length }]
    }
    expect(T.acceptCandidate(full, full.candidates[0]!.id).error).toContain('Meja penuh')
  })
  it('collectCash needs Rp1000 accumulated', () => {
    const s = at({ collectable: 999 })
    expect(T.collectCash(s).error).toBeTruthy()
    const ok = T.collectCash({ ...s, collectable: 1500.7 })
    expect(ok.error).toBeUndefined()
    expect(ok.state.cash).toBe(s.cash + 1500)
  })
  it('buyAd: level gate then cash gate', () => {
    const ad = TYCOON.ads['aplikasi']
    expect(T.buyAd(at(), 'aplikasi').error).toContain('level')
    expect(T.buyAd(at({ level: ad.minLevel, cash: 0 }), 'aplikasi').error).toContain('Kas')
    expect(T.buyAd(at({ level: ad.minLevel }), 'aplikasi').state.ads.aplikasi).toBe(ad.days)
  })
  it('buildExpansion: duplicate, level, worker, cash', () => {
    const ex = TYCOON.expansions['gudang']
    expect(T.buildExpansion(at({ built: ['gudang'] }), 'gudang').error).toContain('Sudah')
    expect(T.buildExpansion(at({ constructions: [{ id: 'gudang', daysLeft: 1 }] }), 'gudang').error).toContain('Sudah')
    expect(T.buildExpansion(at(), 'gudang').error).toContain('level')
    expect(T.buildExpansion(at({ level: ex.minLevel, workers: 1, constructions: [{ id: 'lantai2', daysLeft: 2 }] }), 'gudang').error).toContain('Tukang')
    expect(T.buildExpansion(at({ level: ex.minLevel, cash: 0 }), 'gudang').error).toContain('Kas')
  })
  it('buyBranch: already bought, level, cash', () => {
    const s = at({ branches: T.defaultBranches().map((b, i) => (i === 0 ? { ...b, status: 'open' as const } : b)) })
    const id = s.branches[0]!.id
    expect(T.buyBranch(s, id).error).toContain('sudah dibeli')
    expect(T.buyBranch(at(), id).error).toContain('level')
  })
  it('buyFacility: duplicate, level, cash', () => {
    const f = TYCOON.facilities['dapur']
    expect(T.buyFacility(at({ facilities: ['dapur'] }), 'dapur').error).toContain('Sudah')
    expect(T.buyFacility(at(), 'dapur').error).toContain('level')
    expect(T.buyFacility(at({ level: f.minLevel, cash: 0 }), 'dapur').error).toContain('Kas')
  })
  it('restock: cash gate, success adds stock', () => {
    expect(T.restock(at({ cash: 0 }), 'kerupuk', 10).error).toContain('Kas')
    const s = at()
    const r = T.restock(s, 'kerupuk', 10)
    expect(r.state.shop.kerupuk).toBe(s.shop.kerupuk + 10)
  })
  it('toggleStaff: hire then fire', () => {
    const st = TYCOON.staff['kasir']
    expect(T.toggleStaff(at(), 'kasir').error).toContain('level')
    const hired = T.toggleStaff(at({ level: st.minLevel }), 'kasir')
    expect(hired.state.staff).toContain('kasir')
    expect(T.toggleStaff(hired.state, 'kasir').state.staff).not.toContain('kasir')
  })
  it('claimMission: unknown, already claimed, not finished, reward', () => {
    const s = at()
    expect(T.claimMission(s, 'nope').error).toContain('tidak ditemukan')
    expect(T.claimMission(s, 'd-accept').error).toContain('Belum')
    const done = at({ daily: { ...s.daily, accepted: 1 } })
    const r = T.claimMission(done, 'd-accept')
    expect(r.error).toBeUndefined()
    expect(r.state.cash).toBe(done.cash + 100_000)
    expect(T.claimMission(r.state, 'd-accept').error).toContain('Sudah')
  })
  it('chooseEvent: nothing pending, then both choices apply', () => {
    expect(T.chooseEvent(at(), 'a').error).toBeTruthy()
    const ev = { id: 'e1', from: 'Tamu', text: 'Halo', a: 'A', b: 'B', cashA: -50_000, repA: -5, cashB: 10_000, repB: 2 }
    const s = at({ event: ev })
    const a = T.chooseEvent(s, 'a')
    expect(a.state.cash).toBe(s.cash - 50_000)
    expect(a.state.reputation).toBe(s.reputation - 5)
    expect(a.state.event).toBeNull()
    expect(T.chooseEvent(s, 'b').state.cash).toBe(s.cash + 10_000)
  })
  it('loans: gate, cap, take and repay', () => {
    const def = TYCOON.loans['bank']
    expect(T.takeLoan(at(), 'bank', 1_000_000).error).toContain('syarat')
    const rich = at({ level: def.minLevel, reputation: def.minRep })
    expect(T.takeLoan(rich, 'bank', 0).error).toContain('Maksimal')
    expect(T.takeLoan(rich, 'bank', def.max + 1).error).toContain('Maksimal')
    const taken = T.takeLoan(rich, 'bank', 5_000_000)
    expect(taken.state.loans.bank).toBe(5_000_000)
    expect(taken.state.cash).toBe(rich.cash + 5_000_000)
    expect(T.repayLoan(taken.state, 'bank', 2_000_000).state.loans.bank).toBe(3_000_000)
    expect(T.repayLoan({ ...taken.state, cash: 0 }, 'bank', 1).error).toBeTruthy()
  })
  it('investments: minimum, cash, withdraw empty', () => {
    const min = TYCOON.investments['deposito'].min
    expect(T.invest(at({ cash: min - 1 }), 'deposito', min).error).toContain('Kas')

    const rich = at({ cash: 10_000_000 })
    expect(T.invest(rich, 'deposito', min - 1).error).toBeTruthy()
    const inv = T.invest(rich, 'deposito', min)
    expect(inv.state.investments.deposito).toBe(min)
    const out = T.withdraw(inv.state, 'deposito')
    expect(out.state.cash).toBe(rich.cash)
    expect(out.state.investments.deposito).toBe(0)
    expect(T.withdraw(at(), 'emas').error).toBeTruthy()
  })
  it('maintain: cash gate, clamps to 100', () => {
    expect(T.maintain(at({ cash: 0 }), 'clean').error).toBeTruthy()
    const s = at({ cleanliness: 95, cash: 1_000_000 })
    expect(T.maintain(s, 'clean').state.cleanliness).toBe(100)
    expect(T.maintain(at({ cash: 1_000_000 }), 'repair').state.condition).toBeGreaterThan(85)
  })
  it('sideJobReward: energy, daily cap, payout', () => {
    expect(T.sideJobReward(at({ energy: 0 }), 10).error).toContain('Energi')
    const capped = at({ daily: { ...at().daily, jobs: TYCOON.sideJobs.dailyCap } })
    expect(T.sideJobReward(capped, 10).error).toContain('Batas')
    const r = T.sideJobReward(at(), 10)
    expect(r.state.cash).toBeGreaterThan(at().cash)
    expect(r.state.energy).toBe(at().energy - 1)
  })
})

describe('menu & dapur', () => {
  const unlocked = () => {
    const m = T.defaultMenu()
    m.es_teh = { ...m.es_teh, unlocked: false }
    return at({ menu: m, level: 10, reputation: 90, cash: 50_000_000 })
  }
  it('unlockDish: already open, gates, success', () => {
    expect(T.unlockDish(at(), 'telur_dadar').error).toContain('sudah terbuka')
    expect(T.unlockDish(at(), 'rendang').error).toMatch(/level|reputasi/)
    const s = unlocked()
    expect(T.unlockDish({ ...s, cash: 0 }, 'es_teh').error).toBe('Kas kurang untuk resep & peralatan.')
    const r = T.unlockDish(s, 'es_teh')
    expect(r.error).toBeUndefined()
    expect(r.state.menu.es_teh.unlocked).toBe(true)
    expect(r.state.stats.dishesUnlocked).toBe(s.stats.dishesUnlocked + 1)
  })
  it('setDishPrice: locked gate, clamped to price band', () => {
    const locked = at()
    locked.menu.telur_dadar = { ...locked.menu.telur_dadar, unlocked: false }
    expect(T.setDishPrice(locked, 'telur_dadar', 10_000).error).toContain('belum terbuka')
    const d = TYCOON.menu.dishes['telur_dadar']
    const s = unlocked()
    expect(T.setDishPrice(s, 'telur_dadar', 1e9).state.menu.telur_dadar.price).toBe(d.price * TYCOON.menu.priceMaxFactor)
    expect(T.setDishPrice(s, 'telur_dadar', 0).state.menu.telur_dadar.price).toBe(d.price * TYCOON.menu.priceMinFactor)
  })
  it('buyBahan: locked, cash, bulk discount applied', () => {
    const locked = at()
    locked.menu.telur_dadar = { ...locked.menu.telur_dadar, unlocked: false }
    expect(T.buyBahan(locked, 'telur_dadar', 20).error).toContain('belum terbuka')
    expect(T.buyBahan({ ...unlocked(), cash: 0 }, 'telur_dadar', 20).error).toContain('Kas')
    const s = unlocked()
    const r = T.buyBahan(s, 'telur_dadar', 100)
    const expected = Math.round(TYCOON.menu.dishes.telur_dadar.bahanCost * 100 * (1 - TYCOON.menu.bulkDiscount['100']))
    expect(s.cash - r.state.cash).toBe(expected)
    expect(r.state.menu.telur_dadar.bahan).toBe(s.menu.telur_dadar.bahan + 100)
  })
  it('cookDish: locked, no bahan, batch limit shared, quality improves with score', () => {
    const locked = at()
    locked.menu.telur_dadar = { ...locked.menu.telur_dadar, unlocked: false }
    expect(T.cookDish(locked, 'telur_dadar', 10).error).toContain('belum terbuka')
    const noBahan = unlocked()
    noBahan.menu.telur_dadar = { ...noBahan.menu.telur_dadar, bahan: 1 }
    expect(T.cookDish(noBahan, 'telur_dadar', 10).error).toContain('Bahan')
    const busy = unlocked()
    busy.daily.cooked = T.cookBatchesLeft(busy)
    expect(T.cookDish(busy, 'telur_dadar', 10).error).toContain('maksimal')
    const s = unlocked()
    s.menu.telur_dadar = { ...s.menu.telur_dadar, bahan: 40, sajian: 0 }
    const bad = T.cookDish(s, 'telur_dadar', 0)
    const good = T.cookDish(s, 'telur_dadar', 20)
    expect(good.state.menu.telur_dadar.quality).toBeGreaterThan(bad.state.menu.telur_dadar.quality)
    expect(good.state.menu.telur_dadar.sajian).toBeGreaterThan(0)
  })
  it('cookBatchesLeft grows with dapur facility and juruMasak staff', () => {
    const base = T.cookBatchesLeft(at())
    expect(T.cookBatchesLeft(at({ facilities: ['dapur'] }))).toBe(base + 2)
    expect(T.cookBatchesLeft(at({ staff: ['juruMasak'] }))).toBe(base + 2)
  })
  it('dismissClosing: clears flag and shifts prices within the band', () => {
    const s = at({ closingPending: true })
    const up = T.dismissClosing(s, 0.1)
    expect(up.state.closingPending).toBe(false)
    for (const id of T.DISH_IDS) {
      const d = TYCOON.menu.dishes[id]
      expect(up.state.menu[id].price).toBeLessThanOrEqual(d.price * TYCOON.menu.priceMaxFactor)
      expect(up.state.menu[id].price).toBeGreaterThanOrEqual(d.price * TYCOON.menu.priceMinFactor)
    }
    expect(T.dismissClosing(s, 0).state.closingPending).toBe(false)
  })
})

describe('applyOffline', () => {
  it('ignores very short absences', () => {
    const s = at()
    expect(T.applyOffline(s, 60).state).toEqual(s)
  })
  it('caps at offlineCapHours and earns at the offline rate', () => {
    const s = at()
    const r = T.applyOffline(s, TYCOON.offlineCapHours * 3600 * 5)
    const capped = T.applyOffline(s, TYCOON.offlineCapHours * 3600).state
    expect(r.state.totalDays).toBe(capped.totalDays)
    expect(r.state.collectable).toBe(capped.collectable)
    expect(r.events[0]).toContain('Selama kamu pergi')
  })
})

describe('nextGoal tips', () => {
  it('walks the priority list without throwing', () => {
    expect(T.nextGoal(at())).toContain('terima pelanggan tetap')
    expect(T.nextGoal(at({ collectable: 300_000, regulars: [at().regulars[0] ?? ({} as never)] }))).toContain('ambil kas')
    expect(T.nextGoal(at({ ads: { brosur: 1 } }))).toBeTruthy()
    const full = at({ ads: { brosur: 1 }, facilities: ['dapur'] })
    full.regulars = Array(T.capacity(full)).fill(full.regulars[0] ?? ({ name: 'x' } as never))
    expect(T.nextGoal(full)).toContain('meja penuh')
  })
})
