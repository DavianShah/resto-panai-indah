import {
  BACKUP_KEY, MAX_IMPORT_BYTES, SAVE_KEY, SETTINGS_KEY,
  loadGame, loadSettings, parseSave, saveGame, saveSettings, serializeSave,
  type StorageLike,
} from '../src/save/save'
import * as T from '../src/core/tycoon'

/** In-memory localStorage stand-in; `failSet` makes writes throw like a full quota. */
function memStorage(initial: Record<string, string> = {}, failSet = false): StorageLike & { data: Record<string, string> } {
  const data = { ...initial }
  return {
    data,
    getItem: (k) => (k in data ? data[k]! : null),
    setItem: (k, v) => {
      if (failSet) throw new Error('QuotaExceededError')
      data[k] = v
    },
  }
}

describe('parseSave (import)', () => {
  it('round-trips a real save', () => {
    const s = T.newTycoon('Sari', 7)
    const r = parseSave(serializeSave(s))
    expect(r.error).toBeUndefined()
    expect(r.state?.name).toBe('Sari')
    expect(r.state?.schemaVersion).toBe(4)
  })
  it('rejects oversized input before parsing', () => {
    expect(parseSave('x'.repeat(MAX_IMPORT_BYTES + 1)).error).toContain('besar')
  })
  it('rejects malformed JSON and non-object JSON', () => {
    expect(parseSave('{not json').error).toContain('JSON')
    expect(parseSave('null').error).toContain('Format')
    expect(parseSave('42').error).toContain('Format')
  })
  it('rejects saves from a newer version', () => {
    const raw = JSON.parse(serializeSave(T.newTycoon('A', 1))) as Record<string, unknown>
    raw['schemaVersion'] = 99
    expect(parseSave(JSON.stringify(raw)).error).toContain('lebih baru')
  })
  it('rejects out-of-range values (corrupt save)', () => {
    const raw = JSON.parse(serializeSave(T.newTycoon('A', 1))) as Record<string, unknown>
    raw['reputation'] = 500
    expect(parseSave(JSON.stringify(raw)).error).toContain('rusak')
  })
  it('migrates v1 (14-day mode) to a fresh tycoon keeping name and capped cash', () => {
    const r = parseSave(JSON.stringify({ schemaVersion: 1, player: { name: 'Budi' }, money: 9_000_000 }))
    expect(r.state?.schemaVersion).toBe(4)
    expect(r.state?.name).toBe('Budi')
    // startCash + min(5jt, money)
    expect(r.state!.cash).toBeGreaterThanOrEqual(5_000_000)
    const noName = parseSave(JSON.stringify({ schemaVersion: 1 }))
    expect(noName.state?.name).toBe('Buyung')
  })
  it('migrates v2 to v4: menu seeded, daily/stats defaults added, priceLevel applied', () => {
    const raw = JSON.parse(serializeSave(T.newTycoon('A', 1))) as Record<string, unknown>
    raw['schemaVersion'] = 2
    raw['priceLevel'] = 1.2
    delete raw['menu']
    delete raw['daily']
    delete raw['stats']
    delete raw['sidePlots']
    const r = parseSave(JSON.stringify(raw))
    expect(r.error).toBeUndefined()
    expect(r.state?.schemaVersion).toBe(4)
    expect(Object.keys(r.state!.menu).length).toBeGreaterThan(0)
    expect(r.state?.daily.cooked).toBe(0)
    expect(r.state?.stats.dishesUnlocked).toBe(2)
  })
})

describe('saveGame / loadGame (localStorage)', () => {
  it('saves and loads the latest state', () => {
    const st = memStorage()
    const s = T.newTycoon('Davi', 3)
    expect(saveGame(st, s)).toBe(true)
    expect(st.data[SAVE_KEY]).toBeDefined()
    expect(loadGame(st).state?.name).toBe('Davi')
  })
  it('keeps the previous save as backup when overwriting', () => {
    const st = memStorage()
    saveGame(st, { ...T.newTycoon('Lama', 3) })
    const prev = st.data[SAVE_KEY]
    saveGame(st, { ...T.newTycoon('Baru', 4) })
    expect(st.data[BACKUP_KEY]).toBe(prev)
    expect(loadGame(st).state?.name).toBe('Baru')
  })
  it('falls back to the backup when the main save is corrupt', () => {
    const st = memStorage()
    saveGame(st, { ...T.newTycoon('Aman', 3) })
    saveGame(st, { ...T.newTycoon('Rusak', 4) })
    st.data[SAVE_KEY] = '{"schemaVersion":4,"garbage":true}'
    expect(loadGame(st).state?.name).toBe('Aman')
  })
  it('reports an error when both main and backup are corrupt', () => {
    const st = memStorage({ [SAVE_KEY]: 'garbage', [BACKUP_KEY]: 'garbage' })
    expect(loadGame(st).error).toBeTruthy()
  })
  it('returns empty when nothing is stored', () => {
    expect(loadGame(memStorage())).toEqual({})
  })
  it('reads legacy keys when the v3 key is absent', () => {
    const st = memStorage({ 'warung.save': serializeSave(T.newTycoon('Legacy', 9)) })
    expect(loadGame(st).state?.name).toBe('Legacy')
  })
  it('returns false instead of throwing when storage writes fail', () => {
    expect(saveGame(memStorage({}, true), T.newTycoon('A', 1))).toBe(false)
  })
})

describe('settings', () => {
  it('defaults when storage is empty or unavailable', () => {
    expect(loadSettings(memStorage())).toEqual({ music: true, sfx: true, reducedMotion: false })
    expect(loadSettings(null)).toEqual({ music: true, sfx: true, reducedMotion: false })
  })
  it('round-trips saved settings', () => {
    const st = memStorage()
    saveSettings(st, { music: false, sfx: true, reducedMotion: true })
    expect(loadSettings(st)).toEqual({ music: false, sfx: true, reducedMotion: true })
  })
  it('ignores invalid or corrupt stored settings', () => {
    expect(loadSettings(memStorage({ [SETTINGS_KEY]: '{"music":"yes"}' }))).toEqual({ music: true, sfx: true, reducedMotion: false })
    expect(loadSettings(memStorage({ [SETTINGS_KEY]: 'not json' }))).toEqual({ music: true, sfx: true, reducedMotion: false })
  })
  it('does not throw when storage writes fail', () => {
    expect(() => saveSettings(memStorage({}, true), { music: false, sfx: false, reducedMotion: false })).not.toThrow()
  })
})
