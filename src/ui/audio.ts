/** Synthesized audio (docs/05): pentatonic BGM loops + one-shot SFX. No files. */
let ctx: AudioContext | null = null
let musicTimer: number | null = null
let step = 0

function ensureCtx(): AudioContext | null {
  // Headless browsers, SSR and locked-down webviews have no
  // AudioContext at all; feature-detect instead of throwing.
  if (typeof window === 'undefined' || !('AudioContext' in window || 'webkitAudioContext' in window)) return null
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch { return null }
}
function tone(freq: number, dur: number, type: OscillatorType, gain = 0.06, when = 0): void {
  const ac = ensureCtx()
  if (!ac) return
  const osc = ac.createOscillator()
  const amp = ac.createGain()
  osc.type = type
  osc.frequency.value = freq
  const t = ac.currentTime + when
  amp.gain.setValueAtTime(gain, t)
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(amp).connect(ac.destination)
  osc.start(t); osc.stop(t + dur)
}
export type Sfx = 'coin' | 'plate' | 'fry' | 'click' | 'fail' | 'unlock' | 'notify'
export function playSfx(name: Sfx): void {
  switch (name) {
    case 'coin': tone(1320, 0.12, 'square', 0.04); tone(1760, 0.18, 'square', 0.04, 0.07); break
    case 'plate': tone(880, 0.08, 'triangle', 0.07); break
    case 'fry': tone(220, 0.3, 'sawtooth', 0.02); tone(330, 0.3, 'sawtooth', 0.015, 0.05); break
    case 'click': tone(660, 0.05, 'square', 0.03); break
    case 'fail': tone(220, 0.25, 'square', 0.05); tone(165, 0.35, 'square', 0.05, 0.15); break
    case 'unlock': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.06, i * 0.09)); break
    // Two quick rising notes: short and distinct from the coin jingle, so a
    // notification is recognisable without being annoying when it repeats.
    case 'notify': tone(988, 0.09, 'sine', 0.05); tone(1319, 0.14, 'sine', 0.045, 0.09); break
  }
}
const DAY_SCALE = [523, 587, 659, 784, 880, 784, 659, 587]
const NIGHT_SCALE = [392, 440, 523, 587, 523, 440]
export function startMusic(night: boolean): void {
  stopMusic()
  const scale = night ? NIGHT_SCALE : DAY_SCALE
  const interval = night ? 620 : 420
  musicTimer = window.setInterval(() => {
    tone(scale[step % scale.length] ?? 523, 0.5, 'triangle', 0.025)
    if (step % 4 === 0) tone((scale[0] ?? 523) / 2, 0.9, 'sine', 0.03)
    step += 1
  }, interval)
}
export function stopMusic(): void {
  if (musicTimer !== null) { clearInterval(musicTimer); musicTimer = null }
}
