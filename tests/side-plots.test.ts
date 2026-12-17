import * as T from '../src/core/tycoon'
import { parseSave, serializeSave } from '../src/save/save'
import { darknessAt, warmthAt, minutesToBoundary } from '../src/scenes/daylight'

describe('side plots (bangunan sebelah)', () => {
  it('gates by level and cash, rejects double buy', () => {
    const s = T.newTycoon('A', 5)
    expect(T.buySidePlot(s, 'rumahUni').error).toContain('level')
    const rich = { ...s, level: 6 }
    const r = T.buySidePlot(rich, 'rumahUni')
    expect(r.error).toBeUndefined()
    expect(r.state.cash).toBe(s.cash - 10_000_000)
    expect(r.state.sidePlots.rumahUni.status).toBe('building')
    expect(T.buySidePlot(r.state, 'rumahUni').error).toBeTruthy()
    expect(T.buySidePlot({ ...rich, cash: 1_000_000 }, 'kosPutra').error).toContain('Kas')
  })
  it('renovation opens terrace: capacity, income, upkeep, wealth', () => {
    let s = { ...T.newTycoon('A', 5), level: 6 }
    const cap0 = T.capacity(s)
    s = T.buySidePlot(s, 'rumahUni').state
    s = T.tick(s, 1440 * 3).state
    expect(s.sidePlots.rumahUni.status).toBe('open')
    expect(T.capacity(s)).toBe(cap0 + 8)
    expect(T.monthlyBills(s).some((b) => b.label.includes('teras'))).toBe(true)
    expect(T.wealth(s)).toBeGreaterThan(s.cash)
    const withTerrace = T.tick(s, 1440).state.collectable
    const without = T.tick({ ...s, sidePlots: T.defaultSidePlots() }, 1440).state.collectable
    expect(withTerrace).toBeGreaterThan(without)
  })
  it('worker limit shared with expansions and branches', () => {
    let s = { ...T.newTycoon('A', 5), level: 8, cash: 60_000_000 }
    s = T.buySidePlot(s, 'rumahUni').state
    s = T.buySidePlot(s, 'kosPutra').state
    expect(T.buildExpansion(s, 'gudang').error).toContain('Tukang')
  })
  it('v3 save migrates to v4 with neighbour plots', () => {
    const s = T.newTycoon('Sari', 21)
    const raw = JSON.parse(serializeSave(s)) as Record<string, unknown>
    raw['schemaVersion'] = 3
    delete raw['sidePlots']
    const back = parseSave(JSON.stringify(raw))
    expect(back.state?.schemaVersion).toBe(4)
    expect(back.state?.sidePlots.rumahUni.status).toBe('neighbour')
    expect(back.state?.sidePlots.kosPutra.status).toBe('neighbour')
  })
})

describe('stock alerts', () => {
  it('thresholds: sajian low/empty, bahan low/empty, locked ignored', () => {
    const s = T.newTycoon('A', 5)
    expect(T.stockAlerts(s)).toEqual([])
    s.menu.telur_dadar.sajian = 9
    s.menu.ayam_pop.sajian = 0
    s.menu.telur_dadar.bahan = 19
    s.menu.ayam_pop.bahan = 4
    s.menu.rendang.sajian = 0 // locked: no alert
    const alerts = T.stockAlerts(s)
    expect(alerts).toContainEqual({ dish: 'telur_dadar', kind: 'sajian', level: 'low', portions: 9 })
    expect(alerts).toContainEqual({ dish: 'ayam_pop', kind: 'sajian', level: 'empty', portions: 0 })
    expect(alerts).toContainEqual({ dish: 'telur_dadar', kind: 'bahan', level: 'low', portions: 19 })
    expect(alerts).toContainEqual({ dish: 'ayam_pop', kind: 'bahan', level: 'empty', portions: 4 })
    expect(alerts.some((a) => a.dish === 'rendang')).toBe(false)
    expect(T.stockAlertText(alerts[0]!)).toContain('Telur Dadar')
  })
  it('boundary values are not low', () => {
    const s = T.newTycoon('A', 5)
    s.menu.telur_dadar.sajian = 10
    s.menu.telur_dadar.bahan = 20
    expect(T.stockAlerts(s)).toEqual([])
  })
})

describe('daylight curve', () => {
  it('darkness ramps smoothly, no step at phase boundaries', () => {
    expect(darknessAt(720)).toBe(0)
    expect(darknessAt(0)).toBe(1)
    expect(darknessAt(1110)).toBeCloseTo(0.5, 1)
    // continuity across the old hard boundaries (360/600/1260)
    for (const m of [360, 600, 1260]) {
      expect(Math.abs(darknessAt(m) - darknessAt(m - 1))).toBeLessThan(0.02)
    }
    let prev = darknessAt(1020)
    for (let m = 1021; m <= 1200; m++) {
      const d = darknessAt(m)
      expect(d).toBeGreaterThanOrEqual(prev)
      expect(d - prev).toBeLessThan(0.02)
      prev = d
    }
  })
  it('warmth peaks at sunrise and sunset', () => {
    expect(warmthAt(390)).toBe(1)
    expect(warmthAt(1110)).toBe(1)
    expect(warmthAt(720)).toBe(0)
  })
  it('warmth fades in without a corner', () => {
    // A linear bell has a slope jump at 0; smoothstep must not.
    const slope = (m: number) => Math.abs(warmthAt(m + 1) - warmthAt(m))
    expect(slope(1110 - 150)).toBeLessThan(0.005) // was a hard corner: ~0.0067 jump
    expect(slope(1110 - 120)).toBeGreaterThan(0.005)
    expect(warmthAt(1110 - 75)).toBeCloseTo(0.5, 1)
  })
  it('counts game minutes to the next phase boundary', () => {
    expect(minutesToBoundary(0)).toBe(360)
    expect(minutesToBoundary(350)).toBe(10)
    expect(minutesToBoundary(600)).toBe(0) // exactly on a boundary
    expect(minutesToBoundary(601)).toBe(659) // next is 1260
    expect(minutesToBoundary(1250)).toBe(10)
    expect(minutesToBoundary(1439)).toBe(361) // wraps to 360 next day
  })
})
