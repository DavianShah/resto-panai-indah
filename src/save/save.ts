import { settingsSchema, tycoonSchema, type Settings } from '../data/schema'
import { defaultBranches, defaultMenu, defaultSidePlots, DISH_IDS, newTycoon, SIDE_PLOT_IDS, type TycoonState } from '../core/tycoon'
export const SAVE_KEY = 'resto.save.v3'
export const BACKUP_KEY = 'resto.save.v3.backup'
export const SETTINGS_KEY = 'warung.settings'
export const MAX_IMPORT_BYTES = 200_000
export interface StorageLike { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void }
export function browserStorage(): StorageLike | null { try { return window.localStorage } catch { return null } }
export function parseSave(text: string): { state?: TycoonState; error?: string } {
  if (text.length > MAX_IMPORT_BYTES) return { error: 'File terlalu besar.' }
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return { error: 'File bukan JSON valid.' } }
  if (typeof raw !== 'object' || raw === null) return { error: 'Format tidak dikenal.' }
  const obj = raw as Record<string, unknown>
  const version = obj['schemaVersion']
  if (version === 1) {
    // Migrasi dari mode 14 hari: mulai tycoon baru, bawa nama + bonus kas.
    const player = obj['player'] as { name?: string } | undefined
    const s = newTycoon(player?.name ?? 'Buyung', 12345)
    s.cash += Math.min(5_000_000, typeof obj['money'] === 'number' ? obj['money'] : 0)
    return { state: s }
  }
  if (version === 2) {
    // Migrasi v2 -> v3 (menu & dapur): tambah menu default, harga dish
    // diskalakan priceLevel lama; daily/stats menu mulai dari 0.
    const priceLevel = typeof obj['priceLevel'] === 'number' ? obj['priceLevel'] : 1
    obj['schemaVersion'] = 4
    obj['menu'] = defaultMenu(priceLevel)
    const daily = (obj['daily'] ?? {}) as Record<string, unknown>
    obj['daily'] = { accepted: 0, collected: 0, jobs: 0, ads: 0, cooked: 0, demandPortions: 0, soldPortions: 0, ...daily }
    const stats = (obj['stats'] ?? {}) as Record<string, unknown>
    obj['stats'] = { accepted: 0, collectedTotal: 0, monthsClosed: 0, jobsDone: 0, portionsSold: 0, dishesUnlocked: 2, ...stats }
  }
  if (version === 3) {
    // Migrasi v3 -> v4 (bangunan sebelah bisa dibeli): tetangga mulai
    // sebagai 'neighbour', belum dibeli.
    obj['schemaVersion'] = 4
    if (!obj['sidePlots']) obj['sidePlots'] = defaultSidePlots()
  }
  if (typeof version !== 'number' || version > 4) return { error: 'Save dari versi lebih baru.' }
  const parsed = tycoonSchema.safeParse(obj)
  if (!parsed.success) return { error: 'Save rusak atau di luar rentang.' }
  const state = parsed.data as unknown as TycoonState
  if (!Array.isArray(state.branches) || state.branches.length === 0) state.branches = defaultBranches()
  if (!state.sidePlots) state.sidePlots = defaultSidePlots()
  for (const id of SIDE_PLOT_IDS) if (!state.sidePlots[id]) state.sidePlots[id] = { status: 'neighbour', daysLeft: 0 }
  for (const id of DISH_IDS) if (!state.menu[id]) state.menu[id] = defaultMenu()[id]
  return { state }
}
export function serializeSave(state: TycoonState): string {
  return JSON.stringify({ ...state, savedAt: new Date().toISOString() })
}
export function saveGame(storage: StorageLike, state: TycoonState): boolean {
  try {
    const old = storage.getItem(SAVE_KEY)
    if (old && parseSave(old).state) storage.setItem(BACKUP_KEY, old)
    storage.setItem(SAVE_KEY, serializeSave(state)); return true
  } catch { return false }
}
export function loadGame(storage: StorageLike): { state?: TycoonState; error?: string } {
  const main = storage.getItem(SAVE_KEY) ?? storage.getItem('resto.save.v2') ?? storage.getItem('warung.save')
  if (!main) return {}
  const r = parseSave(main)
  if (r.state) return r
  const backup = storage.getItem(BACKUP_KEY)
  if (backup) { const b = parseSave(backup); if (b.state) return b }
  return r.error ? { error: r.error } : {}
}
export function loadSettings(storage: StorageLike | null): Settings {
  try { const t = storage?.getItem(SETTINGS_KEY); if (t) { const p = settingsSchema.safeParse(JSON.parse(t)); if (p.success) return p.data } } catch { /* default */ }
  return { music: true, sfx: true, reducedMotion: false }
}
export function saveSettings(storage: StorageLike, s: Settings): void { try { storage.setItem(SETTINGS_KEY, JSON.stringify(s)) } catch { /* ignore */ } }
