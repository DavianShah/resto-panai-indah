import { create } from 'zustand'
import * as T from '../core/tycoon'
import { TYCOON, type AdId, type BranchId, type DishId, type ExpansionId, type FacilityId, type GoodId, type SidePlotId, type StaffId } from '../data/balance'
import { browserStorage, loadGame, loadSettings, parseSave, saveGame, saveSettings, serializeSave } from '../save/save'
import type { Settings } from '../data/schema'
import { playSfx } from '../ui/audio'
import type { Speed } from '../core/time-scale'

export type Panel = 'none' | 'dishes' | 'candidates' | 'missions' | 'assets' | 'finance' | 'shop' | 'loans' | 'invest' | 'jobs' | 'messages' | 'menu' | 'map'
interface Store {
  screen: 'title' | 'game'
  game: T.TycoonState | null
  panel: Panel
  toasts: { id: number; text: string }[]
  paused: boolean
  speed: Speed
  minigame: 'marker' | 'sort' | 'cook' | null
  settings: Settings
  hasSave: boolean
  saveWarning: boolean
  savedAt: number
  setPanel: (p: Panel) => void
  setSpeed: (s: 0.5 | 1 | 2) => void
  setPaused: (p: boolean) => void
  toast: (text: string) => void
  apply: (r: T.TResult) => void
  newGame: (name: string) => void
  continueGame: () => void
  autoContinue: () => void
  tickReal: (seconds: number) => void
  flushSave: () => void
  accept: (id: number) => void; reject: (id: number) => void; collect: () => void
  buyAd: (id: AdId) => void; build: (id: ExpansionId) => void; buyBranch: (id: BranchId) => void; buySidePlot: (id: SidePlotId) => void; buyFacility: (id: FacilityId) => void
  toggleStaff: (id: StaffId) => void; restock: (id: GoodId) => void; toggleKeeper: () => void
  unlockDish: (id: DishId) => void; setDishPrice: (id: DishId, price: number) => void
  buyBahan: (id: DishId, pack: 20 | 50 | 100) => void; startCook: (id: DishId) => void
  startJob: (kind: 'marker' | 'sort') => void; finishJob: (score: number) => void; cancelCook: () => void
  claimMission: (id: string) => void; chooseEvent: (c: 'a' | 'b') => void
  takeLoan: (k: 'bank' | 'rentenir', amt: number) => void; repayLoan: (k: 'bank' | 'rentenir') => void
  invest: (k: 'deposito' | 'emas', amt: number) => void; withdraw: (k: 'deposito' | 'emas') => void
  maintain: (k: 'clean' | 'repair') => void; dismissClosing: (d: number) => void
  claimLogin: () => void
  exportSave: () => string | null; importSave: (text: string) => void
  setSettings: (s: Settings) => void; refreshHasSave: () => void
  // compat for scene
  minigameMenu: string | null
  cookDishId: DishId | null
  finishMinigame: (score: number) => void
  serve: (id: string) => void
}
let toastId = 0
let saveCounter = 0
let autoContinued = false
// Stock-alert crossing tracker: toast only when a dish ENTERS a
// low/empty state (not every tick while it stays low).
let prevAlertKeys = new Set<string>()
const alertKey = (a: T.StockAlert) => `${a.dish}:${a.kind}:${a.level}`
export const useGameStore = create<Store>((set, get) => {
  const persist = (game: T.TycoonState) => {
    const st = browserStorage(); if (!st) { set({ saveWarning: true }); return }
    if (saveGame(st, game)) set({ saveWarning: false, savedAt: Date.now() })
    else set({ saveWarning: true })
  }
  const checkStockAlerts = (g: T.TycoonState, force = false) => {
    const alerts = T.stockAlerts(g)
    const keys = new Set(alerts.map(alertKey))
    const fresh = alerts.filter((a) => force || !prevAlertKeys.has(alertKey(a)))
    prevAlertKeys = keys
    // Empty first, max 2 toasts; the Menu badge carries the rest.
    fresh.sort((a, b) => (a.level === 'empty' ? 0 : 1) - (b.level === 'empty' ? 0 : 1))
    for (const a of fresh.slice(0, 2)) get().toast(T.stockAlertText(a))
  }
  const apply = (r: T.TResult) => {
    if (r.error) { get().toast(r.error); playSfx('fail'); return }
    set({ game: r.state })
    checkStockAlerts(r.state)
    for (const e of r.events.slice(0, 3)) get().toast(e)
    if (r.events.length) playSfx('coin')
    persist(r.state)
  }
  const act = (fn: (g: T.TycoonState) => T.TResult) => () => { const g = get().game; if (g) apply(fn(g)) }
  return {
    screen: 'title', game: null, panel: 'none', toasts: [], paused: false, speed: 1,
    minigame: null, settings: loadSettings(browserStorage()), hasSave: false, saveWarning: false, savedAt: 0,
    minigameMenu: null, cookDishId: null,
    setPanel: (panel) => set({ panel }),
    setSpeed: (speed) => set({ speed }),
    setPaused: (paused) => set({ paused }),
    toast: (text) => { const id = ++toastId; set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text }] })); setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 2600) },
    apply,
    newGame: (name) => { const g = T.newTycoon(name, Math.floor(Math.random() * 1e9)); prevAlertKeys = new Set(T.stockAlerts(g).map(alertKey)); set({ game: g, screen: 'game', panel: 'candidates' }); persist(g); get().toast('Selamat datang di Resto Panai Indah! Terima pelanggan pertamamu.') },
    continueGame: () => {
      const st = browserStorage(); if (!st) return
      const r = loadGame(st)
      if (!r.state) { get().toast(r.error ?? 'Tidak ada save.'); return }
      let g = r.state
      const savedAt = Date.parse(g.savedAt)
      if (!Number.isNaN(savedAt)) {
        const awaySec = Math.max(0, (Date.now() - savedAt) / 1000)
        // Away time is already paid at the offline rate by
        // applyOffline; anything beyond its cap is simply lost, same
        // as before.
        const off = T.applyOffline(g, awaySec)
        g = off.state
        // applyOffline is silent for gaps under two minutes (no event),
        // so only announce when it actually credited something.
        if (off.events.length) for (const e of off.events.slice(0, 3)) setTimeout(() => get().toast(e), 300)
      }
      // login calendar
      const today = new Date().toISOString().slice(0, 10)
      if (!g.loginDays.includes(today)) g = { ...g, loginDays: [...g.loginDays, today] }
      set({ game: g, screen: 'game' }); persist(g)
      checkStockAlerts(g, true)
    },
    // Returning player: a valid save goes straight into the game,
    // no name/title gate. New players (no save) see the title.
    autoContinue: () => {
      if (autoContinued) return
      autoContinued = true
      const st = browserStorage(); if (!st) return
      if (loadGame(st).state) get().continueGame()
      else get().refreshHasSave()
    },
    tickReal: (seconds) => {
      const { game, paused, speed, screen } = get()
      if (!game || paused || screen !== 'game' || game.closingPending) return
      // Background tab / closed window: time still passes but the
      // earning rate is the offline rate (half), same as a reload
      // after being away. Foreground keeps the full rate.
      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden'
      // Slice long gaps instead of dropping them: a throttled timer
      // that fires once a minute still credits the whole minute, and
      // per-slice work stays bounded.
      let left = seconds * (hidden ? TYCOON.offlineRate : 1)
      let state = game
      while (left > 0.001) {
        const slice = Math.min(left, 5)
        left -= slice
        const r = T.tick(state, slice * TYCOON.minutesPerSecond * speed)
        state = r.state
        for (const e of r.events.slice(0, 2)) get().toast(e)
      }
      set({ game: state })
      checkStockAlerts(state)
      if (++saveCounter % 10 === 0) persist(state)
    },
    flushSave: () => { const g = get().game; if (g) persist(g) },
    accept: (id) => act((g) => T.acceptCandidate(g, id))(),
    reject: (id) => act((g) => T.rejectCandidate(g, id))(),
    collect: act((g) => T.collectCash(g)),
    buyAd: (id) => act((g) => T.buyAd(g, id))(),
    build: (id) => act((g) => T.buildExpansion(g, id))(),
    buyBranch: (id) => act((g) => T.buyBranch(g, id))(),
    buySidePlot: (id) => act((g) => T.buySidePlot(g, id))(),
    buyFacility: (id) => act((g) => T.buyFacility(g, id))(),
    toggleStaff: (id) => act((g) => T.toggleStaff(g, id))(),
    restock: (id) => act((g) => T.restock(g, id, 20))(),
    toggleKeeper: act((g) => T.toggleShopKeeper(g)),
    unlockDish: (id) => act((g) => T.unlockDish(g, id))(),
    setDishPrice: (id, price) => act((g) => T.setDishPrice(g, id, price))(),
    buyBahan: (id, pack) => act((g) => T.buyBahan(g, id, pack))(),
    startCook: (id) => {
      const g = get().game; if (!g) return
      if (T.cookBatchesLeft(g) <= 0) { get().toast('Dapur sudah masak maksimal hari ini.'); return }
      if (g.menu[id].bahan < 5) { get().toast('Bahan habis. Beli bahan dulu.'); return }
      set({ minigame: 'cook', minigameMenu: null, cookDishId: id, panel: 'none' })
    },
    // Only the marker job uses the canvas overlay; the sort job is a
    // React modal and must not also show the marker minigame on top.
    startJob: (kind) => {
      const g = get().game; if (!g) return
      if (g.energy <= 0) { get().toast('Energi habis, tunggu besok.'); return }
      set({ minigame: kind, minigameMenu: kind === 'marker' ? 'rendang' : null, cookDishId: null, panel: 'none' })
    },
    finishJob: (score) => {
      const dish = get().cookDishId
      set({ minigame: null, minigameMenu: null, cookDishId: null, panel: dish ? 'dishes' : get().panel })
      if (dish) act((g) => T.cookDish(g, dish, score))()
      else act((g) => T.sideJobReward(g, score))()
    },
    cancelCook: () => set({ minigame: null, minigameMenu: null, cookDishId: null, panel: 'dishes' }),
    finishMinigame: (score) => get().finishJob(score >= 20 ? 20 : score >= 12 ? 12 : 4),
    serve: () => get().collect(),
    claimMission: (id) => act((g) => T.claimMission(g, id))(),
    chooseEvent: (c) => act((g) => T.chooseEvent(g, c))(),
    takeLoan: (k, amt) => act((g) => T.takeLoan(g, k, amt))(),
    repayLoan: (k) => act((g) => T.repayLoan(g, k, 1_000_000))(),
    invest: (k, amt) => act((g) => T.invest(g, k, amt))(),
    withdraw: (k) => act((g) => T.withdraw(g, k))(),
    maintain: (k) => act((g) => T.maintain(g, k))(),
    dismissClosing: (d) => act((g) => T.dismissClosing(g, d))(),
    claimLogin: () => {
      const g = get().game; if (!g) return
      if (g.loginClaimed >= g.loginDays.length) { get().toast('Bonus login hari ini sudah diklaim.'); return }
      const reward = 100_000 + (g.loginClaimed % 7) * 50_000
      const next = { ...g, cash: g.cash + reward, loginClaimed: g.loginClaimed + 1 }
      set({ game: next }); persist(next); get().toast(`Bonus login hari ke-${next.loginClaimed}: +Rp${reward.toLocaleString('id-ID')}`)
    },
    exportSave: () => { const g = get().game; return g ? serializeSave(g) : null },
    importSave: (text) => { const r = parseSave(text); if (!r.state) { get().toast(r.error ?? 'Import gagal.'); return } set({ game: r.state, screen: 'game' }); persist(r.state); checkStockAlerts(r.state, true); get().toast('Save berhasil diimpor.') },
    setSettings: (settings) => { set({ settings }); const st = browserStorage(); if (st) saveSettings(st, settings) },
    refreshHasSave: () => { const st = browserStorage(); set({ hasSave: !!st && !!(st.getItem('resto.save.v3') ?? st.getItem('resto.save.v2') ?? st.getItem('warung.save')) }) },
  }
})
