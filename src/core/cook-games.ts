/**
 * Per-dish cooking minigames: config + pure scoring.
 * Every game returns a score in [4, 20] — the same scale the old marker
 * minigame used — so cookDish's quality formula, juru masak floor, and
 * batch limits are unchanged. 4 = participation floor, 20 = perfect.
 */
import type { DishId } from '../data/balance'

export type CookMechanic =
  | 'flip' | 'steam' | 'pour' | 'stir' | 'balance'
  | 'whisk' | 'pound' | 'grill' | 'sequence' | 'tenderness'

export interface CookGameDef {
  mechanic: CookMechanic
  title: string
  instruction: string
  hint: string
  seconds: number
}

export const COOK_GAMES: Record<DishId, CookGameDef> = {
  telur_dadar: {
    mechanic: 'flip', title: 'Balik Dadar', seconds: 9,
    instruction: 'Tekan BALIK saat penanda di zona hijau. Tiga kali balik!',
    hint: 'Dadar Padang tebal — balik tepat waktu biar tidak gosong sebelah.',
  },
  ayam_pop: {
    mechanic: 'steam', title: 'Buang Uap Kukusan', seconds: 9,
    instruction: 'Klik katup uap yang menyembur sebelum tekanan penuh!',
    hint: 'Ayam pop dikukus pelan. Lepaskan uap tiap katup membuka.',
  },
  es_teh: {
    mechanic: 'pour', title: 'Tuang Es Teh', seconds: 8,
    instruction: 'Tahan untuk menuang, lepas tepat di garis target.',
    hint: 'Jangan sampai tumpah — pelanggan benci gelas lengket.',
  },
  rendang: {
    mechanic: 'stir', title: 'Aduk Rendang', seconds: 10,
    instruction: 'Gerakkan sendok mengikuti titik bumbu yang berputar.',
    hint: 'Rendang harus diaduk terus sampai berminyak. Ikuti titiknya!',
  },
  gulai_ikan: {
    mechanic: 'balance', title: 'Seimbangkan Bumbu', seconds: 12,
    instruction: 'Geser santan, asam, dan cabai ke zona target, lalu cicipi.',
    hint: 'Gulai ikan: santan kental, asam segar, cabai berani.',
  },
  teh_talua: {
    mechanic: 'whisk', title: 'Kocok Teh Talua', seconds: 8,
    instruction: 'Ketuk bergantian A/D (atau tombol) sampai busa naik ke zona emas.',
    hint: 'Kocok telur sampai berbusa lembut, jangan sampai pecah.',
  },
  dendeng: {
    mechanic: 'pound', title: 'Geprek Dendeng', seconds: 9,
    instruction: 'Ketuk tepat saat lingkaran menyentuh daging. Empat geprekan!',
    hint: 'Geprek dendeng sampai seratnya lepas, lalu balado menyala.',
  },
  ayam_bakar: {
    mechanic: 'grill', title: 'Bakar di Arang', seconds: 10,
    instruction: 'Klik tiap ayam saat meternya di zona emas, sebelum gosong!',
    hint: 'Olesan santan pedas mudah gosong — angkat tepat waktu.',
  },
  soto_padang: {
    mechanic: 'sequence', title: 'Racik Soto Padang', seconds: 14,
    instruction: 'Hafalkan urutan bahan, lalu klik dengan urutan yang sama.',
    hint: 'Paru kering, perkedel, bihun, seledri, bawang goreng… urut!',
  },
  gulai_tunjang: {
    mechanic: 'tenderness', title: 'Empukkan Tunjang', seconds: 9,
    instruction: 'Tahan untuk merebus, lepas saat meter di zona empuk.',
    hint: 'Tunjang butuh sabar: kurang lama alot, kelamaan hancur.',
  },
}

export const clampScore = (n: number): number =>
  Math.round(Math.min(20, Math.max(4, n)) * 10) / 10

/** Timing/zone stop: pos & center & halfWidth in 0..1. Perfect centre = 20. */
export function zoneScore(pos: number, center: number, halfWidth: number): number {
  const d = Math.abs(pos - center)
  if (d <= halfWidth) return clampScore(20 - (d / halfWidth) * 4)
  return clampScore(16 - ((d - halfWidth) / Math.max(0.01, 0.5 - halfWidth)) * 12)
}

/** Average of per-round zone scores (flips, pours, releases). */
export function roundsScore(scores: number[]): number {
  if (scores.length === 0) return 4
  return clampScore(scores.reduce((a, b) => a + b, 0) / scores.length)
}

/** Rhythm taps: errors in seconds from each beat; missing a beat = big error. */
export function rhythmScore(errors: (number | null)[]): number {
  if (errors.length === 0) return 4
  const per = errors.map((e) => {
    if (e === null) return 4
    const a = Math.abs(e)
    if (a <= 0.08) return 20
    if (a <= 0.18) return 16
    if (a <= 0.32) return 11
    return 6
  })
  return roundsScore(per)
}

/** Fraction-based games (stir in-zone time, steam vents caught, grill saves). */
export function ratioScore(ratio: number): number {
  return clampScore(4 + Math.min(1, Math.max(0, ratio)) * 16)
}

/** Spice balance: values & targets in 0..100. Mean distance drives score. */
export function balanceScore(values: number[], targets: number[]): number {
  if (values.length === 0) return 4
  const mean = values.reduce((a, v, i) => a + Math.abs(v - (targets[i] ?? 50)), 0) / values.length
  return clampScore(20 - mean * 0.45)
}

/** Sequence memory: correct picks minus wrong picks, order matters. */
export function sequenceScore(correct: number, total: number, wrong: number): number {
  if (total <= 0) return 4
  return clampScore(4 + (Math.max(0, correct - wrong * 0.5) / total) * 16)
}

/** Whisk froth: final level vs target band, overflow penalised. */
export function frothScore(level: number, target: number, overflowed: boolean): number {
  const base = zoneScore(level, target, 0.12)
  return clampScore(overflowed ? base - 5 : base)
}

/** Difficulty scaling: higher dish difficulty = faster / narrower. */
export function cookSpeed(difficulty: number): number {
  return 0.75 + difficulty * 0.22 // 0.97 (diff 1) .. 1.85 (diff 5)
}
export function cookZoneHalfWidth(difficulty: number): number {
  return Math.max(0.045, 0.13 - difficulty * 0.016) // 0.114 .. 0.05
}
