import * as T from '../src/core/tycoon'
import { parseSave, serializeSave } from '../src/save/save'

describe('tycoon core', () => {
  it('starts with candidates and cash', () => {
    const s = T.newTycoon('Buyung', 42)
    expect(s.cash).toBe(15_000_000); expect(s.candidates.length).toBe(2); expect(T.capacity(s)).toBe(8)
  })
  it('accept + accrual + collect', () => {
    let s = T.newTycoon('A', 7)
    s = T.acceptCandidate(s, s.candidates[0]!.id).state
    expect(s.regulars.length).toBe(1)
    s = T.tick(s, 1440 * 3).state
    expect(s.collectable).toBeGreaterThan(50_000)
    const before = s.cash; s = T.collectCash(s).state
    expect(s.cash).toBeGreaterThan(before); expect(s.collectable).toBe(0)
  })
  it('capacity blocks accept', () => {
    let s = T.newTycoon('A', 7)
    s = { ...s, regulars: Array.from({length:8},(_,i)=>({...s.candidates[0]!,id:100+i,happiness:60,daysWithUs:0})) }
    expect(T.acceptCandidate(s, s.candidates[0]!.id).error).toBeTruthy()
  })
  it('ads bring candidates and expire', () => {
    let s = T.newTycoon('A', 11); s = T.buyAd(s, 'brosur').state
    expect(s.ads.brosur).toBe(3)
    s = T.tick(s, 1440 * 4).state
    expect(s.ads.brosur).toBeUndefined()
  })
  it('month closing deducts bills and reports', () => {
    let s = T.newTycoon('A', 3); s = T.tick(s, 1440 * 31).state
    expect(s.closingPending).toBe(true); expect(s.lastClosing?.month).toBe(1)
    expect(s.lastClosing!.bills.length).toBeGreaterThan(2)
    s = T.dismissClosing(s, 0.05).state; expect(s.priceLevel).toBeCloseTo(1.05)
  })
  it('construction completes after build days', () => {
    let s = T.newTycoon('A', 5); s = { ...s, level: 3 }
    s = T.buildExpansion(s, 'gudang').state
    s = T.tick(s, 1440 * 3).state
    expect(s.built).toContain('gudang'); expect(T.capacity(s)).toBe(14)
  })
  it('level gates and facility reputation', () => {
    const s = T.newTycoon('A', 5)
    expect(T.buyFacility(s, 'dapur').error).toBeTruthy()
    const r = T.buyFacility(s, 'etalase'); expect(r.state.reputation).toBeGreaterThan(s.reputation)
  })
  it('loans eligibility and repay', () => {
    let s = T.newTycoon('A', 5)
    expect(T.takeLoan(s, 'bank', 1_000_000).error).toBeTruthy()
    s = T.takeLoan(s, 'rentenir', 2_000_000).state; expect(s.loans.rentenir).toBe(2_000_000)
    s = T.repayLoan(s, 'rentenir', 1_000_000).state; expect(s.loans.rentenir).toBe(1_000_000)
  })
  it('side job energy and missions', () => {
    let s = T.newTycoon('A', 9)
    s = T.sideJobReward(s, 20).state; expect(s.energy).toBe(2); expect(s.cash).toBeGreaterThan(15_000_000)
    s = T.acceptCandidate(s, s.candidates[0]!.id).state
    const r = T.claimMission(s, 'd-accept'); expect(r.error).toBeUndefined()
    expect(T.claimMission(r.state, 'd-accept').error).toBeTruthy()
  })
  it('offline earnings capped and construction progresses', () => {
    let s = T.newTycoon('A', 13); s = { ...s, level: 3 }
    s = T.buildExpansion(s, 'gudang').state
    const r = T.applyOffline(s, 3600 * 24)
    expect(r.state.built).toContain('gudang'); expect(r.events[0]).toContain('pergi')
  })
  it('save round-trip v3 and v1 migration', () => {
    const s = T.tick(T.newTycoon('Sari', 21), 5000).state
    const back = parseSave(serializeSave(s))
    expect(back.state?.name).toBe('Sari'); expect(back.state?.cash).toBe(s.cash)
    const v1 = parseSave(JSON.stringify({ schemaVersion: 1, player: { name: 'Lama' }, money: 2_000_000 }))
    expect(v1.state?.schemaVersion).toBe(4); expect(v1.state?.cash).toBe(17_000_000)
    expect(parseSave('{"schemaVersion":99}').error).toBeTruthy()
    expect(parseSave('bukan json').error).toBeTruthy()
  })
  it('fuzz: stats stay in range, no NaN', () => {
    let s = T.newTycoon('F', 99)
    for (let i = 0; i < 400; i++) {
      s = T.tick(s, 720).state
      if (s.candidates.length && s.regulars.length < T.capacity(s)) s = T.acceptCandidate(s, s.candidates[0]!.id).state
      if (s.collectable > 100_000) s = T.collectCash(s).state
      if (s.closingPending) s = T.dismissClosing(s, 0).state
      if (s.event) s = T.chooseEvent(s, i % 2 ? 'a' : 'b').state
      expect(Number.isFinite(s.cash)).toBe(true)
      expect(s.reputation).toBeGreaterThanOrEqual(0); expect(s.reputation).toBeLessThanOrEqual(100)
      expect(s.cleanliness).toBeGreaterThanOrEqual(0); expect(s.collectable).toBeGreaterThanOrEqual(0)
    }
    expect(s.stats.monthsClosed).toBeGreaterThan(3)
  })
})

describe('branch buildings', () => {
  it('starts with 5 broken buildings', () => {
    const s = T.newTycoon('A', 5)
    expect(s.branches.length).toBe(5)
    expect(s.branches.every((b) => b.status === 'broken')).toBe(true)
  })
  it('buy gates: level and cash', () => {
    const s = T.newTycoon('A', 5)
    expect(T.buyBranch(s, 'blok-b').error).toContain('level')
    const rich = { ...s, level: 4, cash: 1_000_000 }
    expect(T.buyBranch(rich, 'blok-b').error).toContain('Kas')
  })
  it('buy, renovate, open: capacity + income + wealth', () => {
    let s = { ...T.newTycoon('A', 5), level: 4, cash: 30_000_000 }
    const capBefore = T.capacity(s)
    const r = T.buyBranch(s, 'blok-b'); expect(r.error).toBeUndefined(); s = r.state
    expect(s.cash).toBe(12_000_000)
    expect(s.branches.find((b) => b.id === 'blok-b')?.status).toBe('building')
    expect(T.buyBranch(s, 'blok-b').error).toBeTruthy()
    s = T.tick(s, 1440 * 5).state
    expect(s.branches.find((b) => b.id === 'blok-b')?.status).toBe('open')
    expect(T.capacity(s)).toBe(capBefore + 10)
    const incomeBefore = s.collectable
    s = T.tick(s, 1440).state
    expect(s.collectable - incomeBefore).toBeGreaterThan(150_000)
    expect(T.wealth(s)).toBeGreaterThan(s.cash)
    expect(T.monthlyBills(s).some((b) => b.label.includes('cabang'))).toBe(true)
  })
  it('save round-trip keeps branches; old save without branches defaults', () => {
    let s = { ...T.newTycoon('A', 5), level: 4, cash: 30_000_000 }
    s = T.buyBranch(s, 'blok-b').state
    const back = parseSave(serializeSave(s))
    expect(back.state?.branches.find((b) => b.id === 'blok-b')?.status).toBe('building')
    const raw = JSON.parse(serializeSave(T.newTycoon('Lama', 5))) as Record<string, unknown>
    delete raw['branches']
    const migrated = parseSave(JSON.stringify(raw))
    expect(migrated.state?.branches.length).toBe(5)
  })
})
