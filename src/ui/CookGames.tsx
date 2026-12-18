import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { TYCOON, type DishId } from '../data/balance'
import {
  COOK_GAMES, balanceScore, clampScore, cookSpeed, cookZoneHalfWidth,
  frothScore, ratioScore, rhythmScore, roundsScore, sequenceScore, zoneScore,
} from '../core/cook-games'
import { useGameStore } from '../store/game-store'
import { playSfx } from './audio'
import { FoodArt, type FoodArtName } from './food-art'
import { useModal } from './use-modal'

/**
 * Shared shell for the cooking overlay: announces itself as a modal
 * dialog, traps focus, closes on Escape and restores focus afterwards.
 */
function CookModal({ dish, title, onClose, children }: {
  dish: { name: string }; title: string; onClose: () => void; children: ReactNode
}) {
  const { ref, dialogProps } = useModal<HTMLDivElement>(onClose)
  return (
    <div className="modal cook-modal" {...dialogProps} aria-label={`Masak ${dish.name}: ${title}`} ref={ref}>
      {children}
    </div>
  )
}

/**
 * One unique cooking minigame per dish. All return a 4–20 score into the
 * existing cookDish quality formula. Mouse, touch, and keyboard supported;
 * Esc / Batal cancels without consuming bahan.
 */
export function CookGame() {
  const dishId = useGameStore((s) => s.cookDishId)
  const finish = useGameStore((s) => s.finishJob)
  const cancel = useGameStore((s) => s.cancelCook)
  const settings = useGameStore((s) => s.settings)
  const [left, setLeft] = useState(0)
  const [firstTime, setFirstTime] = useState(false)
  const liveScore = useRef(8)
  const doneRef = useRef(false)

  const def = dishId ? COOK_GAMES[dishId] : null
  const dish = dishId ? TYCOON.menu.dishes[dishId] : null
  const reduced = settings.reducedMotion
    || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const speed = cookSpeed(dish?.difficulty ?? 2) * (reduced ? 0.62 : 1)
  const half = cookZoneHalfWidth(dish?.difficulty ?? 2) * (reduced ? 1.5 : 1)

  const done = useCallback((score: number) => {
    if (doneRef.current) return
    doneRef.current = true
    if (settings.sfx) playSfx(score >= 14 ? 'plate' : score >= 9 ? 'click' : 'fail')
    finish(clampScore(score))
  }, [finish, settings.sfx])

  useEffect(() => {
    if (!dishId || !def) return
    doneRef.current = false
    liveScore.current = 8
    setLeft(def.seconds)
    try {
      const seen = JSON.parse(localStorage.getItem('resto.cookSeen') ?? '[]') as string[]
      setFirstTime(!seen.includes(dishId))
      if (!seen.includes(dishId)) localStorage.setItem('resto.cookSeen', JSON.stringify([...seen, dishId]))
    } catch { setFirstTime(false) }
    const t = setInterval(() => setLeft((l) => {
      if (l <= 0.1) { clearInterval(t); done(liveScore.current); return 0 }
      return Math.round((l - 0.1) * 10) / 10
    }), 100)
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape') cancel() }
    window.addEventListener('keydown', onKey)
    return () => { clearInterval(t); window.removeEventListener('keydown', onKey) }
  }, [dishId, def, done, cancel])

  if (!dishId || !def || !dish) return null
  const ctx: Ctx = { dishId, speed, half, done, live: (s) => { liveScore.current = s }, sfx: settings.sfx }
  return (
    <div className="modal-backdrop">
      <CookModal dish={dish} title={def.title} onClose={() => cancel()}>
        <div className="cook-head">
          <FoodArt name={dishId} className="dish-art" />
          <span className="grow"><h2>{def.title}</h2><small>{dish.name} · kesulitan {'★'.repeat(dish.difficulty)}</small></span>
          <span className="tag gold" aria-label={`Sisa waktu ${Math.ceil(left)} detik`}>{Math.ceil(left)} detik</span>
        </div>
        <p>{def.instruction}</p>
        {firstTime && <p className="cook-hint">{def.hint}</p>}
        <div className="cook-stage">
          {def.mechanic === 'flip' && <FlipGame {...ctx} />}
          {def.mechanic === 'steam' && <SteamGame {...ctx} />}
          {def.mechanic === 'pour' && <PourGame {...ctx} />}
          {def.mechanic === 'stir' && <StirGame {...ctx} />}
          {def.mechanic === 'balance' && <BalanceGame {...ctx} />}
          {def.mechanic === 'whisk' && <WhiskGame {...ctx} />}
          {def.mechanic === 'pound' && <PoundGame {...ctx} />}
          {def.mechanic === 'grill' && <GrillGame {...ctx} />}
          {def.mechanic === 'sequence' && <SequenceGame {...ctx} />}
          {def.mechanic === 'tenderness' && <TendernessGame {...ctx} />}
        </div>
        <button className="chip cook-cancel" onClick={cancel}>Batal (Esc) — bahan tidak terpakai</button>
      </CookModal>
    </div>
  )
}

interface Ctx {
  dishId: DishId
  speed: number
  half: number
  done: (score: number) => void
  live: (score: number) => void
  sfx: boolean
}

function useTick(ms = 50): number {
  const [t, setT] = useState(0)
  useEffect(() => {
    const start = performance.now()
    const id = setInterval(() => setT((performance.now() - start) / 1000), ms)
    return () => clearInterval(id)
  }, [ms])
  return t
}
function useKeys(handler: (code: string, down: boolean) => void) {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => {
    const dn = (e: KeyboardEvent) => { if (e.code === 'Space') e.preventDefault(); if (!e.repeat) ref.current(e.code, true) }
    const up = (e: KeyboardEvent) => ref.current(e.code, false)
    window.addEventListener('keydown', dn); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up) }
  }, [])
}
const tri = (x: number) => { const f = x % 2; return f < 1 ? f : 2 - f }

function ZoneBar({ pos, center, half, label }: { pos: number; center: number; half: number; label: string }) {
  return (
    <div className="cook-bar" role="img" aria-label={label}>
      <span className="cook-zone" style={{ left: `${(center - half) * 100}%`, width: `${half * 200}%` }} />
      <span className="cook-marker" style={{ left: `${Math.min(1, Math.max(0, pos)) * 100}%` }} />
    </div>
  )
}

/* Telur Dadar — flip timing, 3 rounds */
function FlipGame({ speed, half, done, live, sfx }: Ctx) {
  const t = useTick()
  const [round, setRound] = useState(0)
  const [scores, setScores] = useState<number[]>([])
  const centers = [0.5, 0.38, 0.62]
  const pos = tri(t * 0.55 * speed)
  const flip = useCallback(() => {
    const s = zoneScore(pos, centers[round] ?? 0.5, half)
    const next = [...scores, s]
    setScores(next); live(roundsScore(next))
    if (sfx) playSfx('fry')
    if (next.length >= 3) done(roundsScore(next)); else setRound(round + 1)
  }, [pos, round, scores, half, done, live, sfx])
  useKeys((code, down) => { if (down && (code === 'Space' || code === 'Enter')) flip() })
  return (<>
    <div className="cook-visual" style={{ transform: `rotate(${(pos - 0.5) * 24}deg)` }}><FoodArt name="telur_dadar" /></div>
    <ZoneBar pos={pos} center={centers[round] ?? 0.5} half={half} label="Penanda balik dadar" />
    <p>Balik ke-{round + 1}/3 {scores.length > 0 && `· skor ${scores.map((s) => Math.round(s)).join(' · ')}`}</p>
    <button className="primary big" onClick={flip}>BALIK! (Spasi)</button>
  </>)
}

// live() and sfx get a new identity on every parent render (the countdown
// re-renders 10x a second), so any effect that lists them as a dependency
// restarts its timer before it can fire - the minigame freezes. Keep them
// in refs and depend only on real state.
function useLatest<T>(v: T) {
  const r = useRef(v); r.current = v
  return r
}

/* Ayam Pop — steam vents whack */
function SteamGame({ speed, done, live, sfx }: Ctx) {
  const VENTS = 6
  // Escalating round: a vent opens, and the longer you survive the shorter
  // the window (1100ms down to 380ms) so the last seconds are the tense
  // ones instead of a flat metronome.
  const WINDOW_START = 1100, WINDOW_END = 380
  const [active, setActive] = useState(-1)
  const [hits, setHits] = useState(0)
  const [misses, setMisses] = useState(0)
  const [combo, setCombo] = useState(0)
  const st = useRef({ active: -1, hits: 0, misses: 0, combo: 0, best: 0, opened: 0, spawns: 0 })
  const id = useRef<number | undefined>(undefined)
  // live/sfx get a new identity on every parent render (the countdown
  // re-renders 10x a second), so they must never be effect dependencies:
  // that restarted the timer before it could ever fire.
  const liveRef = useLatest(live)
  const sfxRef = useLatest(sfx)
  const speedRef = useLatest(speed)

  const scoreNow = () => {
    const s = st.current
    // Reward the streak, not just the total: perfect play scores near 20.
    const base = s.opened === 0 ? 0.5 : s.hits / s.opened
    liveRef.current(clampScore(4 + base * 12 + Math.min(1, s.best / 8) * 4))
  }

  const open = useCallback(() => {
    const s = st.current
    s.spawns += 1
    const t = Math.min(1, s.spawns / 22)
    const windowMs = (WINDOW_START - (WINDOW_START - WINDOW_END) * t) / speedRef.current
    let next = Math.floor(Math.random() * VENTS)
    if (next === s.active) next = (next + 1 + Math.floor(Math.random() * (VENTS - 1))) % VENTS
    s.active = next; s.opened += 1
    setActive(next)
    clearTimeout(id.current)
    id.current = window.setTimeout(() => {
      // Too slow: the vent closes on its own and the combo breaks.
      if (st.current.active !== -1) {
        st.current.active = -1; st.current.misses += 1; st.current.combo = 0
        setActive(-1); setMisses(st.current.misses); setCombo(0)
        if (sfxRef.current) playSfx('fail')
        scoreNow()
      }
      open()
    }, windowMs)
  }, [])

  useEffect(() => { open(); return () => clearTimeout(id.current) }, [open])

  const tap = useCallback((i: number) => {
    const s = st.current
    if (i !== s.active) {
      // Wrong vent: combo breaks, but it does not cost a "miss".
      s.combo = 0; setCombo(0)
      if (sfxRef.current) playSfx('fail')
      return
    }
    clearTimeout(id.current)
    s.active = -1; s.hits += 1; s.combo += 1; s.best = Math.max(s.best, s.combo)
    setActive(-1); setHits(s.hits); setCombo(s.combo)
    if (sfxRef.current) playSfx('plate')
    scoreNow()
    open()
  }, [open])

  useKeys((code, down) => { if (down && code.startsWith('Digit')) tap(Number(code.slice(5)) - 1) })
  void done
  const accuracy = st.current.opened ? Math.round((hits / Math.max(1, st.current.opened)) * 100) : 100
  return (<>
    <div className="cook-visual"><FoodArt name="ayam_pop" /></div>
    <div className="steam-grid">
      {Array.from({ length: VENTS }, (_, i) => (
        <button key={i} className={`steam-vent ${i === active ? 'active' : ''}`} onClick={() => tap(i)}
          aria-label={`Katup uap ${i + 1}${i === active ? ' menyembur' : ''}`}>
          {i === active ? <FoodArt name="steam" className="steam-mark" /> : '·'}<small>{i + 1}</small>
        </button>
      ))}
    </div>
    <p>Uap dilepas {hits} · meleset {misses} · akurasi {accuracy}%{combo >= 3 ? ` · kombo x${combo}` : ''}</p>
  </>)
}

/* Es Teh — pour hold/release */
function PourGame({ speed, half, done, live, sfx }: Ctx) {
  const [level, setLevel] = useState(0)
  const holding = useRef(false)
  const levelRef = useRef(0)
  const target = 0.78
  useEffect(() => {
    const id = setInterval(() => {
      if (holding.current) {
        levelRef.current += 0.016 * speed
        setLevel(levelRef.current)
        if (levelRef.current >= 1.08) done(4)
      }
    }, 50)
    return () => clearInterval(id)
  }, [speed, done])
  // live outside the interval: it is only needed while pouring, and calling
  // it from inside the effect would make it a dependency again.
  useEffect(() => { live(zoneScore(level, target, half)) }, [level])
  const start = () => { holding.current = true; if (sfx) playSfx('click') }
  const stop = () => { if (!holding.current) return; holding.current = false; done(zoneScore(levelRef.current, target, half)) }
  useKeys((code, down) => { if (code === 'Space') { if (down) start(); else stop() } })
  return (<>
    <div className="pour-wrap">
      <div className="pour-glass">
        <span className="pour-target" style={{ bottom: `${target * 100}%` }} />
        <span className="pour-fill" style={{ height: `${Math.min(1, level) * 100}%` }} />
        <span className="pour-ice"><FoodArt name="ice" /></span>
      </div>
    </div>
    <p>{level > 0.95 ? 'Awas tumpah!' : 'Tahan tombol / Spasi, lepas di garis emas'}</p>
    <button className="primary big" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}>TAHAN UNTUK TUANG</button>
  </>)
}

/* Rendang — circular stir follow */
function StirGame({ speed, live, sfx }: Ctx) {
  const t = useTick()
  const [spoon, setSpoon] = useState(0)
  const stats = useRef({ inZone: 0, total: 0 })
  const target = (t * 0.9 * speed) % (Math.PI * 2)
  useEffect(() => {
    const diff = Math.abs(((spoon - target) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI)
    stats.current.total += 1
    if (diff < 0.6) stats.current.inZone += 1
    live(ratioScore(stats.current.inZone / Math.max(1, stats.current.total)))
  }, [t, spoon, target])
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setSpoon(Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)))
  }
  useKeys((code, down) => {
    if (!down) return
    if (code === 'ArrowLeft' || code === 'KeyA') setSpoon((s) => s - 0.35)
    if (code === 'ArrowRight' || code === 'KeyD') setSpoon((s) => s + 0.35)
    if (sfx && (code === 'ArrowLeft' || code === 'ArrowRight')) playSfx('click')
  })
  const dot = (a: number, r: number) => ({ left: `${50 + Math.cos(a) * r}%`, top: `${50 + Math.sin(a) * r}%` })
  return (<>
    <div className="stir-pot" onPointerMove={onMove} onPointerDown={onMove} role="img" aria-label="Panci rendang, gerakkan sendok mengikuti titik bumbu">
      <span className="stir-target" style={dot(target, 36)} />
      <span className="stir-spoon" style={dot(spoon, 36)}><FoodArt name="spoon" className="spoon-art" /></span>
      <span className="stir-center"><FoodArt name="meat" /></span>
    </div>
    <p>Gerakkan mouse/sentuh di panci, atau ← → untuk memutar sendok</p>
  </>)
}

/* Gulai Ikan — spice balance sliders */
function BalanceGame({ done, live, sfx }: Ctx) {
  const targets = [72, 45, 62]
  const [vals, setVals] = useState([30, 75, 35])
  const labels = ['Santan', 'Asam kandis', 'Cabai'] as const
  // live is unstable (new identity each parent render); depending on it
  // would re-run this on every countdown tick for no benefit.
  useEffect(() => { live(balanceScore(vals, targets)) }, [vals])
  return (<>
    <div className="cook-visual"><FoodArt name="gulai_ikan" /></div>
    {labels.map((label, i) => (
      <label key={label} className="balance-row">
        <span>{label}</span>
        <span className="balance-track">
          <span className="balance-zone" style={{ left: `${(targets[i] ?? 50) - 9}%`, width: '18%' }} />
          <input type="range" min={0} max={100} value={vals[i]} aria-label={label}
            onChange={(e) => setVals(vals.map((v, j) => (j === i ? Number(e.target.value) : v)))} />
        </span>
        <b>{vals[i]}</b>
      </label>
    ))}
    <button className="primary big" onClick={() => { if (sfx) playSfx('plate'); done(balanceScore(vals, targets)) }}>CICIPI & SAJIKAN</button>
  </>)
}

/* Teh Talua — whisk alternating taps */
function WhiskGame({ speed, done, live, sfx }: Ctx) {
  const [froth, setFroth] = useState(0.08)
  const [side, setSide] = useState<'A' | 'D'>('A')
  const frothRef = useRef(0.08)
  const overflow = useRef(false)
  const target = 0.75
  useEffect(() => {
    const id = setInterval(() => {
      frothRef.current = Math.max(0, frothRef.current - 0.012 * speed)
      setFroth(frothRef.current)
      live(frothScore(frothRef.current, target, overflow.current))
    }, 100)
    return () => clearInterval(id)
  }, [speed])
  const tap = useCallback((s: 'A' | 'D') => {
    const good = s === side
    frothRef.current += good ? 0.055 : 0.018
    if (frothRef.current > 1) { frothRef.current = 1; overflow.current = true }
    setSide(s === 'A' ? 'D' : 'A'); setFroth(frothRef.current)
    if (sfx) playSfx('click')
    live(frothScore(frothRef.current, target, overflow.current))
  }, [side, live, sfx])
  useKeys((code, down) => {
    if (!down) return
    if (code === 'KeyA' || code === 'ArrowLeft') tap('A')
    if (code === 'KeyD' || code === 'ArrowRight') tap('D')
    if (code === 'Space') tap(side)
  })
  return (<>
    <div className="pour-wrap"><div className="pour-glass whisk-glass">
      <span className="pour-target" style={{ bottom: `${target * 100}%` }} />
      <span className="pour-fill froth-fill" style={{ height: `${froth * 100}%` }} />
      <span className="pour-ice"><FoodArt name="teh_talua" className="pour-art" /></span>
    </div></div>
    <p>{overflow.current ? 'Busa pecah! Kurangi kocokan.' : `Ketuk bergantian — sekarang ${side}`}</p>
    <div className="row wrap" style={{ justifyContent: 'center' }}>
      <button className={`primary ${side === 'A' ? '' : 'dim'}`} onClick={() => tap('A')}>◀ A</button>
      <button className={`primary ${side === 'D' ? '' : 'dim'}`} onClick={() => tap('D')}>D ▶</button>
      <button className="chip" onClick={() => done(frothScore(frothRef.current, target, overflow.current))}>Sajikan</button>
    </div>
  </>)
}

/* Dendeng — rhythm pound */
function PoundGame({ speed, done, live, sfx }: Ctx) {
  const t = useTick(30)
  const beats = useMemo(() => [1.4, 2.9, 4.4, 5.9].map((b) => b / speed), [speed])
  const [errors, setErrors] = useState<(number | null)[]>([null, null, null, null])
  const errorsRef = useRef<(number | null)[]>([null, null, null, null])
  const [flash, setFlash] = useState('')
  useEffect(() => {
    live(rhythmScore(errorsRef.current))
    if (t > (beats[3] ?? 6) + 0.7) done(rhythmScore(errorsRef.current))
  }, [t, beats, done, live])
  const tap = useCallback(() => {
    let best = -1; let bestErr = 9
    beats.forEach((b, i) => {
      if (errorsRef.current[i] === null && Math.abs(t - b) < bestErr) { bestErr = Math.abs(t - b); best = i }
    })
    if (best >= 0 && bestErr < 0.75) {
      errorsRef.current = errorsRef.current.map((e, i) => (i === best ? t - (beats[best] ?? 0) : e))
      setErrors(errorsRef.current)
      setFlash(bestErr <= 0.1 ? 'Pas!' : bestErr <= 0.25 ? 'Bagus' : 'Meleset…')
      if (sfx) playSfx('plate')
    }
  }, [t, beats, sfx])
  useKeys((code, down) => { if (down && (code === 'Space' || code === 'Enter')) tap() })
  const nextBeat = beats.find((b, i) => errors[i] === null && t < b + 0.6) ?? beats[3] ?? 6
  const ring = Math.max(0.25, 1 - Math.max(0, nextBeat - t) * 0.9)
  return (<>
    <div className="pound-stage" onPointerDown={tap} role="button" aria-label="Geprek dendeng">
      <span className="pound-ring" style={{ transform: `scale(${ring})` }} />
      <span className="pound-meat"><FoodArt name="meat" /></span>
    </div>
    <p>{flash || 'Ketuk daging / Spasi saat lingkaran menyentuh daging'} · {errors.filter((e) => e !== null).length}/4</p>
    <button className="primary big" onClick={tap}>GEPREK! (Spasi)</button>
  </>)
}

/* Ayam Bakar — grill flip zones */
function GrillGame({ speed, half, done, live, sfx }: Ctx) {
  const t = useTick()
  const rates = [0.11, 0.145, 0.085]
  const [locked, setLocked] = useState<(number | null)[]>([null, null, null])
  const lockedRef = useRef<(number | null)[]>([null, null, null])
  const center = 0.72
  const levels = rates.map((r) => Math.min(1, t * r * speed))
  useEffect(() => {
    let changed = false
    levels.forEach((lv, i) => {
      // Burnt: score it as the worst-case placement rather than an
      // arbitrary 5, so the score reflects what the player did.
      if (lockedRef.current[i] === null && lv >= 1) { lockedRef.current[i] = zoneScore(1, center, half + 0.05); changed = true }
    })
    if (changed) setLocked([...lockedRef.current])
    const doneScores = lockedRef.current.filter((s): s is number => s !== null)
    if (doneScores.length) live(roundsScore(doneScores))
    if (doneScores.length >= 3) done(roundsScore(doneScores))
  }, [t, levels, done])
  const flip = useCallback((i: number) => {
    if (lockedRef.current[i] !== null) return
    const lv = Math.min(1, t * (rates[i] ?? 0.1) * speed)
    lockedRef.current = lockedRef.current.map((s, j) => (j === i ? zoneScore(lv, center, half + 0.05) : s))
    setLocked([...lockedRef.current])
    if (sfx) playSfx('fry')
  }, [t, speed, half, sfx])
  useKeys((code, down) => { if (down && code.startsWith('Digit')) flip(Number(code.slice(5)) - 1) })
  return (<>
    <div className="grill-row">
      {levels.map((lv, i) => (
        <button key={i} className={`grill-piece ${locked[i] !== null ? 'locked-piece' : ''}`} onClick={() => flip(i)}
          aria-label={`Ayam ${i + 1}, kematangan ${Math.round(lv * 100)} persen`}>
          <span className="grill-art" style={{ filter: `brightness(${1.15 - lv * 0.55}) saturate(${1 + lv})` }}><FoodArt name="meat" /></span>
          <span className="cook-bar small">
            <span className="cook-zone gold" style={{ left: `${(center - half - 0.05) * 100}%`, width: `${(half + 0.05) * 200}%` }} />
            <span className="cook-marker" style={{ left: `${lv * 100}%` }} />
          </span>
          <small>{locked[i] !== null ? `Skor ${Math.round(locked[i] ?? 0)}` : `Angkat ${i + 1}`}</small>
        </button>
      ))}
    </div>
    <p>Arang membara — klik ayam / tombol 1–3 di zona emas</p>
  </>)
}

/* Soto Padang — sequence memory */
/* Each topping is drawn as its own SVG; no emoji, so the tray looks the
   same on every device. */
const SOTO_ITEMS: { id: string; label: string; art: FoodArtName }[] = [
  { id: 'paru', label: 'Paru kering', art: 'meat' },
  { id: 'perkedel', label: 'Perkedel', art: 'egg' },
  { id: 'bihun', label: 'Bihun', art: 'cabbage' },
  { id: 'seledri', label: 'Seledri', art: 'garlic' },
  { id: 'bawang', label: 'Bawang goreng', art: 'onion' },
  { id: 'kerupuk', label: 'Kerupuk merah', art: 'dendeng' },
]
function SequenceGame({ speed, done, live, sfx }: Ctx) {
  const seq = useMemo(() => Array.from({ length: 5 }, () => Math.floor(Math.random() * SOTO_ITEMS.length)), [])
  const [showIdx, setShowIdx] = useState(0)
  const [phase, setPhase] = useState<'show' | 'input'>('show')
  const [picked, setPicked] = useState(0)
  const [wrong, setWrong] = useState(0)
  useEffect(() => {
    if (phase !== 'show') return
    const id = setInterval(() => {
      setShowIdx((i) => {
        if (i >= seq.length) { clearInterval(id); setPhase('input'); return i }
        return i + 1
      })
    }, 720 / speed)
    return () => clearInterval(id)
  }, [phase, seq.length, speed])
  const pick = useCallback((i: number) => {
    if (phase !== 'input') return
    if (i === seq[picked]) {
      const next = picked + 1; setPicked(next)
      if (sfx) playSfx('click')
      live(sequenceScore(next, seq.length, wrong))
      if (next >= seq.length) done(sequenceScore(next, seq.length, wrong))
    } else {
      setWrong((w) => w + 1)
      if (sfx) playSfx('fail')
      live(sequenceScore(picked, seq.length, wrong + 1))
    }
  }, [phase, seq, picked, wrong, done, sfx])
  useKeys((code, down) => { if (down && code.startsWith('Digit')) pick(Number(code.slice(5)) - 1) })
  const showing = phase === 'show' && showIdx > 0 && showIdx <= seq.length ? seq[showIdx - 1] : -1
  return (<>
    <p>{phase === 'show'
      ? <>Hafalkan: {showIdx === 0 ? '…' : seq.slice(0, showIdx).map((i, k) => {
          const item = SOTO_ITEMS[i]
          return <span key={k} className="seq-chip">{k > 0 ? ' ' : ''}{item && <FoodArt name={item.art} />}</span>
        })}</>
      : `Urutkan! Benar ${picked}/${seq.length}${wrong ? ` · salah ${wrong}` : ''}`}</p>
    <div className="sort-grid seq-grid">
      {SOTO_ITEMS.map((item, i) => (
        <button key={item.id} className={i === showing ? 'seq-show' : ''} onClick={() => pick(i)}
          aria-label={`${item.label}, tombol ${i + 1}`}>
          <FoodArt name={item.art} />
          <small>{item.label}</small>
        </button>
      ))}
    </div>
  </>)
}

/* Gulai Tunjang — tenderness hold/release */
function TendernessGame({ speed, half, done, live, sfx }: Ctx) {
  const t = useTick()
  const [level, setLevel] = useState(0)
  const holding = useRef(false)
  const levelRef = useRef(0)
  const center = 0.76
  const wobble = Math.sin(t * 5) * 0.02
  useEffect(() => {
    const id = setInterval(() => {
      if (holding.current) {
        levelRef.current += 0.015 * speed
        setLevel(levelRef.current)
        if (levelRef.current >= 1.05) done(5)
      }
    }, 50)
    return () => clearInterval(id)
  }, [speed, done])
  // live outside the interval: it gets a new identity every parent render,
  // so depending on it restarted the timer 10x a second.
  useEffect(() => { live(zoneScore(level, center, half)) }, [level])
  const start = () => { holding.current = true; if (sfx) playSfx('fry') }
  const stop = () => { if (!holding.current) return; holding.current = false; done(zoneScore(levelRef.current, center, half)) }
  useKeys((code, down) => { if (code === 'Space') { if (down) start(); else stop() } })
  return (<>
    <div className="cook-visual"><FoodArt name="gulai_tunjang" /></div>
    <ZoneBar pos={Math.min(1, level + wobble)} center={center} half={half} label="Meter keempukan tunjang" />
    <p>{level < 0.5 ? 'Masih alot…' : level < 0.68 ? 'Mulai empuk…' : level <= 0.86 ? 'Empuk! Lepas sekarang!' : 'Hancur! Lepas!'}</p>
    <button className="primary big" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}>TAHAN UNTUK REBUS</button>
  </>)
}
