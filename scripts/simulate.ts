import * as T from '../src/core/tycoon'
import { TYCOON, type AdId, type ExpansionId, type FacilityId } from '../src/data/balance'

type Strategy = 'murah' | 'wajar' | 'premium'
const PRICE_FACTOR: Record<Strategy, number> = { murah: 0.8, wajar: 1.0, premium: 1.35 }

function manageMenu(s: T.TycoonState, strategy: Strategy): T.TycoonState {
  // set prices to strategy factor
  for (const id of T.DISH_IDS) {
    if (s.menu[id].unlocked) {
      s = T.setDishPrice(s, id, TYCOON.menu.dishes[id].price * PRICE_FACTOR[strategy]).state
    }
  }
  // unlock dishes when gates met and cash comfortable
  for (const id of T.DISH_IDS) {
    const d = TYCOON.menu.dishes[id]
    if (!s.menu[id].unlocked && s.level >= d.unlockLevel && s.reputation >= d.unlockRep && s.cash > d.unlockCost * 4) {
      s = T.unlockDish(s, id).state
    }
  }
  // buy bahan + cook to keep etalase stocked
  for (const id of T.DISH_IDS) {
    if (!s.menu[id].unlocked) continue
    if (s.menu[id].bahan < 25 && s.cash > 1_500_000) s = T.buyBahan(s, id, 50).state
  }
  let guard = 0
  while (T.cookBatchesLeft(s) > 0 && guard++ < 3) {
    const needy = T.DISH_IDS.filter((id) => s.menu[id].unlocked && s.menu[id].bahan >= 20)
      .sort((a, b) => s.menu[a].sajian - s.menu[b].sajian)[0]
    if (!needy || T.menuMetrics(s).availablePortions > T.dishDemandPerDay(s) * 1.3) break
    s = T.cookDish(s, needy, 14).state
  }
  return s
}

function run(strategy: Strategy, seed: number) {
  let s = T.newTycoon('Sim', seed)
  s = manageMenu(s, strategy)
  for (let day = 0; day < 360; day++) {
    s = T.tick(s, 1440).state
    if (s.closingPending) s = T.dismissClosing(s, 0).state
    if (s.event) s = T.chooseEvent(s, 'a').state
    while (s.candidates.length && s.regulars.length < T.capacity(s)) {
      const best = [...s.candidates].sort((a, b) => b.budget - a.budget)[0]!
      s = T.acceptCandidate(s, best.id).state
    }
    if (s.collectable > 200_000) s = T.collectCash(s).state
    const adBudget = strategy === 'murah' ? 400_000 : strategy === 'wajar' ? 500_000 : 900_000
    if (Object.keys(s.ads).length === 0 && s.candidates.length < 3 && s.regulars.length < T.capacity(s) && s.cash > 3_000_000) {
      const ads = (Object.keys(TYCOON.ads) as AdId[]).filter((id) => s.level >= TYCOON.ads[id].minLevel && TYCOON.ads[id].cost <= adBudget)
      const pick = ads[ads.length - 1]; if (pick) s = T.buyAd(s, pick).state
    }
    for (const id of Object.keys(TYCOON.expansions) as ExpansionId[]) {
      if (!s.built.includes(id) && s.level >= TYCOON.expansions[id].minLevel && s.cash > TYCOON.expansions[id].cost * 1.4) { s = T.buildExpansion(s, id).state; break }
    }
    for (const id of Object.keys(TYCOON.facilities) as FacilityId[]) {
      if (!s.facilities.includes(id) && s.level >= TYCOON.facilities[id].minLevel && s.cash > TYCOON.facilities[id].cost * 3) { s = T.buyFacility(s, id).state; break }
    }
    for (const def of TYCOON.branches) {
      const b = s.branches.find((x) => x.id === def.id)
      if (b?.status === 'broken' && s.level >= def.minLevel && s.cash > def.cost * 1.5) { s = T.buyBranch(s, def.id).state; break }
    }
    if (s.level >= 2 && !s.staff.includes('kasir')) s = T.toggleStaff(s, 'kasir').state
    if (s.level >= 3 && T.menuMetrics(s).variety >= 4 && !s.staff.includes('juruMasak')) s = T.toggleStaff(s, 'juruMasak').state
    if (s.cleanliness < 45) s = T.maintain(s, 'clean').state
    s = manageMenu(s, strategy)
    for (const m of T.MISSIONS) { const r = T.claimMission(s, m.id); if (!r.error) s = r.state }
  }
  return s
}
for (const strat of ['murah', 'wajar', 'premium'] as const) {
  const runs = Array.from({ length: 30 }, (_, i) => run(strat, 1000 + i * 77))
  const avg = (f: (s: T.TycoonState) => number) => Math.round(runs.reduce((a, s) => a + f(s), 0) / runs.length)
  console.log(`${strat} (harga x${PRICE_FACTOR[strat]}): level ${avg((s) => s.level)} | kas Rp${avg((s) => s.cash).toLocaleString('id-ID')} | kekayaan Rp${avg((s) => T.wealth(s)).toLocaleString('id-ID')} | pelanggan ${avg((s) => s.regulars.length)}/${avg((s) => T.capacity(s))} | rep ${avg((s) => s.reputation)} | menu ${avg((s) => T.menuMetrics(s).variety)} | kualitas ${avg((s) => T.menuMetrics(s).avgQuality)} | porsi terjual ${avg((s) => s.stats.portionsSold).toLocaleString('id-ID')} | cabang buka ${avg((s) => s.branches.filter((b) => b.status === 'open').length)}`)
}
