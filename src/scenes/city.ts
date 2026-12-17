import Phaser from 'phaser'
import { box, poly, px, py, shade, slab, tree } from './iso'
import { bike, car } from './actors'
import { drawBuilding, type BSpec } from './building-art'
import { PARKED_CARS } from './traffic'
import { BRANCH_PLOTS, drawBranchPlot, type BranchPlot, type BranchStatus } from './branch-art'
import { TYCOON, type BranchId, type SidePlotId } from '../data/balance'

export type BranchStatusMap = Partial<Record<BranchId, BranchStatus>>
export type SidePlotStatus = 'neighbour' | 'building' | 'open'
export type SidePlotStatusMap = Partial<Record<SidePlotId, SidePlotStatus>>
const sideStatus = (m: SidePlotStatusMap | undefined, id: SidePlotId): SidePlotStatus => m?.[id] ?? 'neighbour'
/** Which CORE building is a buyable side plot (Tanaka: bangunan
 * sebelah resto bisa dibeli -> teras meja luar). */
const sidePlotOf = (b: BSpec): SidePlotId | null =>
  b.label === 'RUMAH UNI' ? 'rumahUni' : b.label === 'KOS PUTRA' ? 'kosPutra' : null
/** Outdoor table spots per side plot (shared with scene diners). */
export const SIDE_TABLES: Record<SidePlotId, [number, number][]> = {
  rumahUni: [[-2.0, 2.3], [-1.0, 3.7], [0.7, 2.7]],
  kosPutra: [[9.7, 2.4], [11.3, 3.6], [12.7, 2.2]],
}
export const SIDE_PLOT_BOUNDS: Record<SidePlotId, { x0: number; y0: number; x1: number; y1: number }> = {
  rumahUni: { x0: -3.0, y0: 0.9, x1: 1.7, y1: 5.0 },
  kosPutra: { x0: 8.2, y0: 0.7, x1: 13.9, y1: 5.0 },
}
const branchStatus = (m: BranchStatusMap | undefined, id: BranchId): BranchStatus => m?.[id] ?? 'broken'
const branchDefOf = (id: BranchId) => TYCOON.branches.find((b) => b.id === id)!
const isFrontPlot = (p: BranchPlot): boolean => p.y0 >= 14.6
function branchLabels(p: BranchPlot, status: BranchStatus, openIndex: number): CityLabel[] {
  const def = branchDefOf(p.id)
  const cx = (p.x0 + p.x1) / 2
  const depth = LABEL_FRONT // sign text must sit over occluder chunks, not behind them
  if (status === 'open') {
    return [{ x: px(cx, p.y1), y: py(cx, p.y1, p.h + 118), text: `CABANG ${openIndex} · ${def.area.toUpperCase()}`,
      bg: '#A8261D', fg: '#F6EBD3', size: '13px', depth: LABEL_FRONT }]
  }
  const sx = px(cx, p.y1 + 0.35); const sy = py(cx, p.y1 + 0.35)
  if (status === 'building') {
    return [
      { x: sx, y: sy - 106, text: 'RENOVASI', bg: '#231A16', fg: '#F0A81C', size: '14px', depth },
      { x: sx, y: sy - 86, text: `Calon Cabang · ${def.area}`, bg: '#231A16', fg: '#F6EBD3', size: '10px', depth },
      { x: sx, y: sy - 68, text: 'tukang lagi kerja…', bg: '#231A16', fg: '#F6EBD3', size: '10px', depth },
    ]
  }
  return [
    { x: sx, y: sy - 106, text: 'DIJUAL · CALON CABANG', bg: '#F0A81C', fg: '#231A16', size: '12px', depth },
    { x: sx, y: sy - 86, text: def.area, bg: '#F0A81C', fg: '#231A16', size: '11px', depth },
    { x: sx, y: sy - 68, text: `Rp ${Math.round(def.cost / 1e6)}jt · Lv ${def.minLevel}`, bg: '#F0A81C', fg: '#231A16', size: '11px', depth },
  ]
}

/**
 * Static big-city diorama around the resto, Papi-Kos scale: grid
 * gx -36..58 / gy -32..54 (~3.3x the previous map area). Blok A-D,
 * main road + cross road + west cross street + north/south ring roads,
 * wide river with two bridges and a tepi sungai promenade, kampung
 * across the river, perumahan rows, pasar, lapangan, taman, landmarks,
 * kavling DIJUAL plots and broken branch buildings.
 * Indonesian architecture throughout: ruko signboards, genteng roofs,
 * warung tenda, pos ronda, gapura, musholla, palem/pisang, kabel
 * listrik semrawut, spanduk. No European slate/dormer/chimney cues.
 *
 * Baked in 1024px chunks per phase by the scene (a single texture for
 * this world would exceed mobile MAX_TEXTURE_SIZE); drawCity takes
 * optional screen-space bounds and skips off-chunk detail.
 * Roads doubled earlier: main asphalt gy 6.9-12.4, cross gx 14.8-20.2,
 * west gx -24.8..-19.4, north gy -23..-17.6, south gy 40..45.4,
 * sidewalks 1.9 tiles. Resto plot gx 1.5-8.5 / gy 0.5-5.6 stays clear.
 */
export interface CityLabel { x: number; y: number; text: string; bg: string; fg?: string; size?: string; depth?: number }
export interface Bounds { x: number; y: number; w: number; h: number }

const LABEL_BEHIND = 1.5
const LABEL_FRONT = 4
/** Front occluders stand in front of main/cross/south traffic. */
function isFrontBuilding(b: BSpec): boolean {
  return b.y0 >= 14.6 || b.x0 >= 22.1
}
/** Mid occluders stand in front of north/west ring traffic only. */
function isMidBuilding(b: BSpec): boolean {
  return !isFrontBuilding(b) && !isEastNeighbour(b) && (b.y0 >= -16.5 || b.x0 >= -17.5)
}
/** KOS PUTRA sits east of the resto on the same row: in iso depth it
 * stands IN FRONT of the resto's east edge, so it bakes in its own
 * layer above the resto (depth 3.05), not with the mid occluders
 * behind it — otherwise the resto platform slab slices across the
 * kos facade and its west wall reads as a floating grey pillar. */
function isEastNeighbour(b: BSpec): boolean {
  return b.label === 'KOS PUTRA'
}
export const WORLD = { x: -3980, y: -2180, w: 8000, h: 4650 }
export const GRID = { x0: -53, x1: 79, y0: -47, y1: 71 }

function rng(seed: number): () => number {
  let s = seed
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
}
function inBounds(bounds: Bounds | undefined, x: number, y: number, margin = 0): boolean {
  if (!bounds) return true
  return x >= bounds.x - margin && x <= bounds.x + bounds.w + margin &&
    y >= bounds.y - margin && y <= bounds.y + bounds.h + margin
}
function buildingInBounds(bounds: Bounds | undefined, b: BSpec): boolean {
  if (!bounds) return true
  const xs = [px(b.x0, b.y1), px(b.x1, b.y0), px(b.x1, b.y1), px(b.x0, b.y0)]
  const top = py((b.x0 + b.x1) / 2, b.y0, b.h + 190)
  const bottom = py(b.x1, b.y1) + 60
  return Math.max(...xs) >= bounds.x - 80 && Math.min(...xs) <= bounds.x + bounds.w + 80 &&
    bottom >= bounds.y - 40 && top <= bounds.y + bounds.h + 40
}

// Indonesian palettes: cream/pastel plaster walls, genteng clay roofs
// (terracotta shades, blue/grey genteng beton), teal/green accents.
const WALLS = [0xf2e3c2, 0xf0d9b0, 0xe8dcc0, 0xdfe8d0, 0xf0dcc8, 0xd8e4ea, 0xe8d8e8, 0xf6e8d8, 0xcfe0d8, 0xf2d8b8, 0xe4e8da, 0xf8ecd4]
const GENTENG = [0xa8542e, 0xb85c2e, 0x9e4a2e, 0x8f4a3a, 0xa85a34, 0x3a6a8a, 0x5d7a6a, 0x7a6a4a]
const RUKO_WALLS = [0xf0c8a8, 0xd8e8f0, 0xf2e0b8, 0xe8d0e0, 0xc8e0d0, 0xf6e3ba, 0xdce8f4]

const CORE_BUILDINGS: BSpec[] = [
  // far north skyline: apartemen/kos towers, pastel plaster
  { x0: -15, y0: -13, x1: -11, y1: -9.5, h: 300, wall: 0xe8dcc0, roof: 0x5d7a6a, kind: 'flat' },
  { x0: -10, y0: -13.5, x1: -6, y1: -10, h: 360, wall: 0xf0d9b0, roof: 0x7a6a4a, kind: 'flat' },
  { x0: -5, y0: -12.5, x1: -1.5, y1: -9.5, h: 270, wall: 0xdfe8d0, roof: 0x3a6a8a, kind: 'flat' },
  { x0: 0.5, y0: -13, x1: 5, y1: -10, h: 330, wall: 0xf2e3c2, roof: 0x0e7c6b, kind: 'flat', label: 'APARTEMEN PANAI', labelBg: '#0E7C6B' },
  { x0: 6, y0: -12.5, x1: 9.5, y1: -9.5, h: 250, wall: 0xe8d8e8, roof: 0x8a5a72, kind: 'flat' },
  { x0: 22.1, y0: -13, x1: 26.1, y1: -9.5, h: 380, wall: 0xf0d0d8, roof: 0x8a2e4f, kind: 'flat', label: 'KOS PRIMADONA', labelBg: '#8A2E4F' },
  { x0: 27.1, y0: -12.5, x1: 30.6, y1: -9.5, h: 290, wall: 0xcfe0d8, roof: 0x2e7a6a, kind: 'flat' },
  { x0: -15, y0: -8.5, x1: -11.5, y1: -5.5, h: 180, wall: 0xdfe8d0, roof: 0xa8542e },
  { x0: 27.1, y0: -8.5, x1: 30.6, y1: -5.5, h: 200, wall: 0xf0d9b0, roof: 0xb85c2e },
  // north-west: masjid + sekolah
  { x0: -9.5, y0: -8.5, x1: -5.5, y1: -5, h: 120, wall: 0xf2ecd8, roof: 0x2e7a6a, kind: 'dome', label: 'MASJID NURUL IMAN', labelBg: '#2E7A6A' },
  { x0: -4.5, y0: -8.5, x1: -0.5, y1: -5.5, h: 110, wall: 0xf0d9a0, roof: 0xa8542e, kind: 'shop', label: 'SD NEGERI 01', labelBg: '#B85C2E' },
  { x0: 0.5, y0: -8.5, x1: 4, y1: -6, h: 150, wall: 0xe8dcc0, roof: 0x9e4a2e, kind: 'ruko' },
  { x0: 5, y0: -8.5, x1: 8.5, y1: -6, h: 190, wall: 0xf2e0b8, roof: 0x7a4f9e, kind: 'flat', label: 'HOTEL MELATI', labelBg: '#7A4F9E' },
  { x0: 9.5, y0: -8.5, x1: 12.8, y1: -5.5, h: 140, wall: 0xd8e4ea, roof: 0x3a6a8a, kind: 'ruko' },
  { x0: 22.1, y0: -8.5, x1: 26.1, y1: -5.5, h: 160, wall: 0xe8d9b0, roof: 0x9e5a2e, kind: 'shop', label: 'KANTOR LURAH', labelBg: '#5d7a4a' },
  // mid row behind resto street
  { x0: -14.5, y0: -4.5, x1: -11, y1: -1.5, h: 120, wall: 0xf0dcc8, roof: 0xa8542e },
  { x0: -10, y0: -4.5, x1: -6.5, y1: -1.5, h: 95, wall: 0xd8e8d0, roof: 0x4f7a35, label: 'PUSKESMAS', labelBg: '#2E7A6A' },
  { x0: -5.5, y0: -4, x1: -2.5, y1: -1.5, h: 140, wall: 0xd8e4ea, roof: 0x3a6a8a, kind: 'ruko' },
  // Resto neighbours pulled back/shrunk (Tanaka: platform overlapped the
  // side houses): gang alleys both sides of the resto footprint gx 2..8
  // (west 2.0 tiles, east 3.1 tiles to KOS PUTRA so its facade clears
  // the resto platform corner on screen), labels centred on each house.
  { x0: -2.8, y0: 1.2, x1: 0, y1: 4.4, h: 86, wall: 0xf0d9b0, roof: 0xa8542e, label: 'RUMAH UNI', labelBg: '#5d7a4a' },
  { x0: -6.5, y0: 1, x1: -3.5, y1: 4.4, h: 105, wall: 0xf0dcc8, roof: 0x8f4a3a },
  { x0: -10, y0: 1, x1: -7.5, y1: 4.4, h: 90, wall: 0xd0e0c8, roof: 0x5d7a4a },
  { x0: -13.5, y0: 1, x1: -11, y1: 4.4, h: 125, wall: 0xe8dcc0, roof: 0xb85c2e },
  { x0: 11.1, y0: 0.8, x1: 13.7, y1: 4.4, h: 104, wall: 0xd8e4ea, roof: 0x2e5f7a, label: 'KOS PUTRA', labelBg: '#2E5F7A', labelDy: -16 },
  { x0: 22.1, y0: 1.1, x1: 26, y1: 4.4, h: 130, wall: 0xf0e0c0, roof: 0x4a3226, kind: 'gonjong', label: 'RUMAH GADANG', labelBg: '#A8261D' },
  { x0: 26.1, y0: 0.5, x1: 29.1, y1: 4.4, h: 100, wall: 0xc8dcc8, roof: 0x4f7a35 },
  { x0: 30.1, y0: 0.5, x1: 32.6, y1: 4.4, h: 150, wall: 0xf2d8b8, roof: 0xa85a34, kind: 'ruko' },
  // south of main road: ruko / warteg / bengkel / pasar side
  { x0: -14.5, y0: 14.6, x1: -11.5, y1: 18, h: 95, wall: 0xf0d9b0, roof: 0x9e5a2e, kind: 'ruko' },
  { x0: -3.5, y0: 14.6, x1: -0.5, y1: 18, h: 85, wall: 0xf0dcc0, roof: 0xa8542e, kind: 'shop', label: 'WARTEG BAHARI', labelBg: '#4F7A35', labelDx: 58 },
  { x0: 0.5, y0: 14.6, x1: 3.5, y1: 18, h: 110, wall: 0xe8d0e0, roof: 0x6a4a8a, kind: 'ruko' },
  { x0: 4.5, y0: 14.6, x1: 7.5, y1: 18, h: 90, wall: 0xc8dce8, roof: 0x3a6a8a, kind: 'shop', label: 'TOKO BANGUNAN', labelBg: '#3A6A8A' },
  { x0: 8.5, y0: 14.6, x1: 11.5, y1: 18, h: 100, wall: 0xe0d8c0, roof: 0x7a6a4a, kind: 'shop', label: 'BENGKEL JAYA', labelBg: '#3d434b' },
  { x0: 22.1, y0: 14.6, x1: 25.1, y1: 18, h: 115, wall: 0xf0c8a8, roof: 0xb85c2e, kind: 'shop', label: 'MINIMARKET', labelBg: '#B85C2E' },
  { x0: 26.1, y0: 14.6, x1: 29.1, y1: 18, h: 95, wall: 0xd0e4d8, roof: 0x4a7a5a, kind: 'ruko' },
  { x0: 30.1, y0: 14.6, x1: 32.6, y1: 18, h: 135, wall: 0xe4d4b8, roof: 0xa85a34, kind: 'ruko' },
]

interface RowOpts {
  hMin: number; hMax: number; kinds: NonNullable<BSpec['kind']>[]
  labels?: [string, string][]; wMin?: number; wMax?: number; gap?: number
}
/** Deterministic building row filling x0..x1 between y0..y1. */
function row(seed: number, x0: number, x1: number, y0: number, y1: number, o: RowOpts): BSpec[] {
  const rand = rng(seed)
  const out: BSpec[] = []
  let x = x0
  let li = 0
  while (x < x1 - 2.2) {
    const w = Math.min(x1 - x, (o.wMin ?? 2.7) + rand() * ((o.wMax ?? 3.7) - (o.wMin ?? 2.7)))
    const kind = o.kinds[Math.floor(rand() * o.kinds.length)] ?? 'hip'
    const label = o.labels && li < o.labels.length && rand() > 0.45 ? o.labels[li++] : undefined
    out.push({
      // disorder: uneven setbacks/frontage, no perfect terrace line
      x0: x + (rand() - 0.5) * 0.1, y0: y0 + rand() * 0.22, x1: x + w, y1: y1 - rand() * 0.26 + (rand() > 0.82 ? 0.14 : 0),
      h: Math.round(o.hMin + rand() * (o.hMax - o.hMin)),
      wall: (kind === 'ruko' || kind === 'shop' ? RUKO_WALLS : WALLS)[Math.floor(rand() * 8)] ?? 0xf2e3c2,
      roof: GENTENG[Math.floor(rand() * GENTENG.length)] ?? 0xa8542e,
      kind,
      ...(label ? { label: label[0], labelBg: label[1] } : {}),
    })
    x += w + (o.gap ?? 0.45) + rand() * (o.gap !== undefined ? o.gap * 0.8 : 0.5)
  }
  return out
}

const EXPANSION: BSpec[] = [
  // north towers beyond the ring road (Blok A/B skyline continues)
  ...row(11, -34, -27.2, -30, -25.8, { hMin: 230, hMax: 380, kinds: ['flat'], wMin: 3.4, wMax: 4.6 }),
  ...row(12, -17, 12.6, -30, -25.8, { hMin: 240, hMax: 420, kinds: ['flat'], wMin: 3.6, wMax: 5,
    labels: [['KOS MELATI', '#8A2E4F'], ['APARTEMEN CEMPAKA', '#0E7C6B']] }),
  ...row(13, 22.6, 55, -30, -25.8, { hMin: 230, hMax: 400, kinds: ['flat'], wMin: 3.6, wMax: 5,
    labels: [['HOTEL ANGGREK', '#7A4F9E'], ['KOS PUTRI', '#8A2E4F']] }),
  // north-mid rows flanking the old skyline
  ...row(14, -34, -27.2, -15.4, -11.8, { hMin: 130, hMax: 240, kinds: ['flat', 'ruko'] }),
  ...row(15, 33.5, 55, -15.4, -11.8, { hMin: 140, hMax: 260, kinds: ['flat', 'ruko'],
    labels: [['KOS EKSEKUTIF', '#2E5F7A']] }),
  ...row(16, -34, -27.2, -8.5, -5, { hMin: 90, hMax: 160, kinds: ['ruko', 'hip', 'shop'],
    labels: [['TOKO BERKAH', '#4F7A35']] }),
  ...row(17, 33.5, 55, -8.5, -5, { hMin: 100, hMax: 190, kinds: ['ruko', 'flat', 'shop'],
    labels: [['RUKO BLOK C', '#B85C2E'], ['KOS BUNGA', '#8A2E4F']] }),
  ...row(18, -34, -31, -4.5, -1.5, { hMin: 80, hMax: 140, kinds: ['hip', 'ruko'] }),
  ...row(19, 33.5, 36.2, -4.5, -1.5, { hMin: 90, hMax: 150, kinds: ['ruko', 'shop'],
    labels: [['WARUNG KOPI SENJA', '#6a4a2e']] }),
  // west kampung/ruko + east blok C street rows
  ...row(20, -34, -27.2, 1, 4.4, { hMin: 75, hMax: 125, kinds: ['hip', 'shop', 'ruko'],
    labels: [['WARUNG BU TINI', '#4F7A35']] }),
  ...row(21, 33.5, 44, 1, 4.4, { hMin: 95, hMax: 165, kinds: ['ruko', 'flat'],
    labels: [['KOS BLOK C', '#2E5F7A']] }),
  ...row(22, -29, -27.2, 14.6, 18, { hMin: 85, hMax: 140, kinds: ['ruko', 'shop'],
    labels: [['TOKO KELONTONG', '#B85C2E']] }),
  ...row(23, 33.5, 43.7, 14.6, 18, { hMin: 90, hMax: 160, kinds: ['ruko', 'shop', 'flat'],
    labels: [['RUMAH MAKAN Sederhana'.toUpperCase(), '#A8261D'], ['APOTEK SEHAT', '#2E7A6A']] }),
  // kampung seberang: dense small genteng houses, musholla, warung
  ...row(24, -34, -27.2, 28.6, 32.6, { hMin: 58, hMax: 98, kinds: ['hip', 'hip', 'shop'], wMin: 2.1, wMax: 2.9, gap: 0.16 }),
  ...row(25, -17, -7, 28.6, 32.6, { hMin: 58, hMax: 102, kinds: ['hip', 'hip', 'shop'], wMin: 2.1, wMax: 2.9, gap: 0.16,
    labels: [['WARUNG MAK IYAH', '#4F7A35']] }),
  { x0: -6.4, y0: 28.6, x1: -3.4, y1: 32.6, h: 78, wall: 0xf2ecd8, roof: 0x2e7a6a, kind: 'musholla', label: 'MUSHOLLA AL-IKHLAS', labelBg: '#2E7A6A' },
  ...row(26, -2.8, 7.6, 28.6, 32.6, { hMin: 58, hMax: 100, kinds: ['hip', 'shop', 'hip'], wMin: 2.1, wMax: 2.9, gap: 0.16 }),
  ...row(27, 22.6, 55, 28.6, 32.6, { hMin: 65, hMax: 110, kinds: ['hip', 'ruko', 'shop'],
    labels: [['KOS SEBERANG', '#2E5F7A'], ['WARTEG SEBERANG', '#4F7A35']] }),
  ...row(28, -34, -27.2, 33.6, 37.6, { hMin: 56, hMax: 94, kinds: ['hip'], wMin: 2.0, wMax: 2.8, gap: 0.14 }),
  ...row(29, -17, 7.5, 33.6, 37.6, { hMin: 56, hMax: 97, kinds: ['hip', 'hip', 'shop'], wMin: 2.0, wMax: 2.8, gap: 0.14 }),
  ...row(30, 22.6, 27, 33.6, 37.6, { hMin: 65, hMax: 105, kinds: ['hip', 'ruko'] }),
  ...row(34, 33, 55, 33.6, 37.6, { hMin: 65, hMax: 105, kinds: ['hip', 'ruko'],
    labels: [['TOKO BANGUNAN 2', '#3A6A8A']] }),
  // perumahan south of the ring road
  ...row(31, -34, -27.2, 47.6, 51.6, { hMin: 62, hMax: 102, kinds: ['hip'], wMin: 2.2, wMax: 3.0, gap: 0.2 }),
  ...row(32, -17, 12.6, 47.6, 51.6, { hMin: 62, hMax: 107, kinds: ['hip', 'hip', 'shop'], wMin: 2.2, wMax: 3.0, gap: 0.2,
    labels: [['WARUNG PERUMAHAN', '#4F7A35']] }),
  ...row(33, 22.6, 55, 47.6, 51.6, { hMin: 70, hMax: 115, kinds: ['hip', 'ruko'],
    labels: [['KOS PERUMAHAN', '#2E5F7A']] }),
]


// Outer districts (TheoTown-scale grid): kampung barat, kawasan gudang
// timur, apartemen utara, perumahan selatan — zoned fill between the
// collector roads so the map reads as one continuous city.
const OUTER: BSpec[] = [
  // far north apartment band + row south of kolektor utara
  ...row(41, -51, -43, -45, -41.5, { hMin: 200, hMax: 340, kinds: ['flat'], wMin: 3.4, wMax: 4.6 }),
  ...row(42, -35, -27.2, -45, -41.5, { hMin: 210, hMax: 360, kinds: ['flat'], wMin: 3.4, wMax: 4.6 }),
  ...row(43, -17, 12.6, -45, -41.5, { hMin: 220, hMax: 390, kinds: ['flat'], wMin: 3.6, wMax: 5,
    labels: [['APARTEMEN UTARA', '#0E7C6B']] }),
  ...row(44, 22.6, 55, -45, -41.5, { hMin: 210, hMax: 370, kinds: ['flat'], wMin: 3.6, wMax: 5 }),
  ...row(45, 62.8, 77, -45, -41.5, { hMin: 190, hMax: 330, kinds: ['flat'], wMin: 3.4, wMax: 4.8 }),
  ...row(46, -51, -43, -33.4, -31.2, { hMin: 90, hMax: 160, kinds: ['ruko', 'flat'] }),
  ...row(47, -35, -27.2, -33.4, -31.2, { hMin: 95, hMax: 170, kinds: ['ruko', 'flat'] }),
  ...row(48, -17, 12.6, -33.4, -31.2, { hMin: 100, hMax: 180, kinds: ['ruko', 'shop', 'flat'],
    labels: [['RUKO UTARA', '#B85C2E']] }),
  ...row(49, 22.6, 55, -33.4, -31.2, { hMin: 100, hMax: 185, kinds: ['ruko', 'flat'] }),
  ...row(50, 62.8, 77, -33.4, -31.2, { hMin: 90, hMax: 165, kinds: ['ruko', 'flat'] }),
  // west kampung + east komersial fill on existing bands
  ...row(51, -51, -43, -15.4, -11.8, { hMin: 70, hMax: 130, kinds: ['hip', 'ruko'] }),
  ...row(52, 62.8, 77, -15.4, -11.8, { hMin: 120, hMax: 220, kinds: ['flat', 'ruko'],
    labels: [['KOS TIMUR', '#2E5F7A']] }),
  ...row(53, -51, -43, -8.5, -5, { hMin: 62, hMax: 105, kinds: ['hip', 'shop'], wMin: 2.1, wMax: 2.9, gap: 0.16,
    labels: [['WARUNG KAMPUNG BARAT', '#4F7A35']] }),
  ...row(54, 70.6, 77, -8.5, -5, { hMin: 90, hMax: 150, kinds: ['ruko', 'shop'] }),
  ...row(55, -51, -43, -4.5, -1.5, { hMin: 60, hMax: 100, kinds: ['hip'], wMin: 2.0, wMax: 2.8, gap: 0.14 }),
  ...row(56, 44.5, 55, -4.5, -1.5, { hMin: 85, hMax: 145, kinds: ['ruko', 'shop', 'hip'],
    labels: [['TOKO BLOK C', '#B85C2E']] }),
  ...row(57, 62.8, 77, -4.5, -1.5, { hMin: 85, hMax: 140, kinds: ['ruko', 'shop'] }),
  ...row(58, -51, -43, 1, 4.4, { hMin: 60, hMax: 102, kinds: ['hip', 'shop'], wMin: 2.0, wMax: 2.8, gap: 0.14 }),
  ...row(59, 44.3, 55, 1, 4.4, { hMin: 90, hMax: 150, kinds: ['ruko', 'flat'] }),
  ...row(60, 62.8, 77, 1, 4.4, { hMin: 90, hMax: 155, kinds: ['ruko', 'shop'],
    labels: [['RUKO TIMUR', '#B85C2E']] }),
  ...row(78, 48.4, 55, 14.6, 18, { hMin: 90, hMax: 155, kinds: ['ruko', 'shop'] }),
  ...row(61, -51, -43, 14.6, 18, { hMin: 65, hMax: 110, kinds: ['hip', 'shop'], wMin: 2.1, wMax: 2.9, gap: 0.16 }),
  // kawasan gudang timur: wide low flat-roof warehouses
  { x0: 62.8, y0: 14.6, x1: 68.5, y1: 18, h: 78, wall: 0xd8d2c2, roof: 0x7a8a92, kind: 'flat', label: 'GUDANG LOGISTIK', labelBg: '#6a5a42' },
  { x0: 69.2, y0: 14.6, x1: 74.5, y1: 18, h: 92, wall: 0xcdd6da, roof: 0x5d7a8a, kind: 'flat' },
  { x0: 75.1, y0: 14.6, x1: 78.5, y1: 18, h: 70, wall: 0xe0d8c8, roof: 0x8a7a5a, kind: 'flat' },
  ...row(62, -44.6, -43, 28.6, 32.6, { hMin: 56, hMax: 90, kinds: ['hip'], wMin: 2.0, wMax: 2.6, gap: 0.14 }),
  ...row(63, 62.8, 77, 28.6, 32.6, { hMin: 65, hMax: 110, kinds: ['hip', 'ruko'] }),
  ...row(64, -51, -43, 33.6, 37.6, { hMin: 56, hMax: 95, kinds: ['hip'], wMin: 2.0, wMax: 2.8, gap: 0.14,
    labels: [['MUSHOLLA BARAT', '#2E7A6A']] }),
  ...row(65, 62.8, 77, 33.6, 37.6, { hMin: 65, hMax: 108, kinds: ['hip', 'ruko', 'shop'] }),
  // perumahan selatan bands
  ...row(66, -51, -43, 47.6, 51.6, { hMin: 60, hMax: 100, kinds: ['hip'], wMin: 2.2, wMax: 3.0, gap: 0.2 }),
  ...row(67, 68.6, 77, 47.6, 51.6, { hMin: 65, hMax: 110, kinds: ['hip', 'ruko'] }),
  ...row(68, -51, -43, 53.8, 57.7, { hMin: 60, hMax: 100, kinds: ['hip'], wMin: 2.2, wMax: 3.0, gap: 0.2 }),
  ...row(69, -35, -27.2, 53.8, 57.7, { hMin: 62, hMax: 104, kinds: ['hip', 'shop'], wMin: 2.2, wMax: 3.0, gap: 0.2 }),
  ...row(70, -17, 12.6, 53.8, 57.7, { hMin: 62, hMax: 106, kinds: ['hip', 'hip', 'shop'], wMin: 2.2, wMax: 3.0, gap: 0.2,
    labels: [['WARUNG SELATAN', '#4F7A35']] }),
  ...row(71, 22.6, 55, 53.8, 57.7, { hMin: 66, hMax: 112, kinds: ['hip', 'ruko'] }),
  ...row(72, 62.8, 77, 53.8, 57.7, { hMin: 66, hMax: 110, kinds: ['hip', 'ruko'] }),
  ...row(73, -51, -43, 65, 69.5, { hMin: 56, hMax: 94, kinds: ['hip'], wMin: 2.0, wMax: 2.8, gap: 0.14 }),
  ...row(74, -35, -27.2, 65, 69.5, { hMin: 58, hMax: 96, kinds: ['hip'], wMin: 2.0, wMax: 2.8, gap: 0.14 }),
  ...row(75, -17, 12.6, 65, 69.5, { hMin: 58, hMax: 98, kinds: ['hip', 'shop'], wMin: 2.0, wMax: 2.8, gap: 0.14,
    labels: [['KAMPUNG SELATAN', '#5d7a4a']] }),
  ...row(76, 22.6, 55, 65, 69.5, { hMin: 62, hMax: 104, kinds: ['hip', 'ruko'] }),
  ...row(77, 62.8, 77, 65, 69.5, { hMin: 62, hMax: 102, kinds: ['hip', 'ruko'] }),
]

const BUILDINGS: BSpec[] = [...CORE_BUILDINGS, ...EXPANSION, ...OUTER]

interface Kavling { x0: number; y0: number; x1: number; y1: number; name: string; price: string; signGx?: number; sign?: boolean }
const KAVLING: Kavling[] = [
  // No sign board: this plot sits directly behind the resto, so the
  // board + DIJUAL labels (depth 1.5, under the resto bake at 3) were
  // sliced by the gonjong crest — only "DI...L" peeked over the roof
  // at hero zoom. Raising it clears the finials only by tucking under
  // the top HUD, and west/east spots hit Rumah Uni / the roof face.
  // Grass + fence stay, cleanly hidden behind the roof.
  { x0: -1.5, y0: -4.5, x1: 1.5, y1: -1.5, name: 'Kavling Blok A', price: 'Rp 85jt', sign: false },
  { x0: 44, y0: -15.4, x1: 47.5, y1: -11.8, name: 'Kavling Blok C', price: 'Rp 160jt' },
]

// Roads: [asphalt0, asphalt1] per orientation; sidewalks 1.9 each side.
// Road hierarchy: jalan utama (5.5 wide) + jalan kolektor (3.4).
const H_ROADS = [
  { a0: -38.5, a1: -35.1, name: 'utara2' },
  { a0: -23, a1: -17.6, name: 'north' },
  { a0: 6.9, a1: 12.4, name: 'main' },
  { a0: 40, a1: 45.4, name: 'south' },
  { a0: 59.6, a1: 63, name: 'selatan2' },
]
const V_ROADS = [
  { a0: -40.8, a1: -37.4, name: 'barat2' },
  { a0: -24.8, a1: -19.4, name: 'west' },
  { a0: 14.8, a1: 20.2, name: 'cross' },
  { a0: 57.5, a1: 60.9, name: 'timur' },
]
const nearJunction = (v: number, roads: { a0: number; a1: number }[], pad: number): boolean =>
  roads.some((r) => v > r.a0 - pad && v < r.a1 + pad)

function roadMarkings(g: Phaser.GameObjects.Graphics, bounds?: Bounds): void {
  const cream = 0xf6ebd3
  for (const r of H_ROADS) {
    const mid = (r.a0 + r.a1) / 2
    for (let gx = GRID.x0; gx < GRID.x1; gx += 1.4) {
      if (nearJunction(gx, V_ROADS, 0.9)) continue
      if (!inBounds(bounds, px(gx, mid), py(gx, mid), 60)) continue
      slab(g, gx, mid - 0.07, gx + 0.7, mid + 0.07, 1.6, 0xe5a823)
      slab(g, gx, r.a0 + 0.96, gx + 0.7, r.a0 + 1.04, 1.6, cream, 0.75)
      slab(g, gx, r.a1 - 1.04, gx + 0.7, r.a1 - 0.96, 1.6, cream, 0.75)
    }
    for (let gx = GRID.x0 + 0.8; gx < GRID.x1; gx += 2.8) {
      if (nearJunction(gx, V_ROADS, 2.6)) continue
      if (!inBounds(bounds, px(gx, mid), py(gx, mid), 60)) continue
      slab(g, gx, r.a0 + 0.05, gx + 0.09, r.a0 + 0.95, 1.6, cream, 0.6)
      slab(g, gx, r.a1 - 0.95, gx + 0.09, r.a1 - 0.05, 1.6, cream, 0.6)
    }
  }
  for (const r of V_ROADS) {
    const mid = (r.a0 + r.a1) / 2
    for (let gy = GRID.y0; gy < GRID.y1; gy += 1.4) {
      if (nearJunction(gy, H_ROADS, 0.9)) continue
      if (gy > 18.4 && gy < 28.6) continue // bridge deck
      if (!inBounds(bounds, px(mid, gy), py(mid, gy), 60)) continue
      slab(g, mid - 0.07, gy, mid + 0.07, gy + 0.7, 1.6, 0xe5a823)
      slab(g, r.a0 + 0.96, gy, r.a0 + 1.04, gy + 0.7, 1.6, cream, 0.75)
      slab(g, r.a1 - 1.04, gy, r.a1 - 0.96, gy + 0.7, 1.6, cream, 0.75)
    }
  }
  // Crosswalks + stop lines at every junction, all four arms.
  for (const h of H_ROADS) for (const v of V_ROADS) {
    if (!inBounds(bounds, px((v.a0 + v.a1) / 2, (h.a0 + h.a1) / 2), py((v.a0 + v.a1) / 2, (h.a0 + h.a1) / 2), 420)) continue
    for (let i = 0; i < 10; i++) {
      slab(g, v.a0 - 1.8, h.a0 + 0.2 + i * 0.52, v.a0 - 0.7, h.a0 + 0.52 + i * 0.52, 1.6, cream, 0.85)
      slab(g, v.a1 + 0.7, h.a0 + 0.2 + i * 0.52, v.a1 + 1.8, h.a0 + 0.52 + i * 0.52, 1.6, cream, 0.85)
      slab(g, v.a0 + 0.2 + i * 0.52, h.a0 - 1.8, v.a0 + 0.52 + i * 0.52, h.a0 - 0.7, 1.6, cream, 0.85)
      slab(g, v.a0 + 0.2 + i * 0.52, h.a1 + 0.7, v.a0 + 0.52 + i * 0.52, h.a1 + 1.8, 1.6, cream, 0.85)
    }
    const hm = (h.a0 + h.a1) / 2; const vm = (v.a0 + v.a1) / 2
    slab(g, v.a0 - 2.25, h.a0 + 1, v.a0 - 2.05, hm - 0.1, 1.6, cream)
    slab(g, v.a1 + 2.05, hm + 0.1, v.a1 + 2.25, h.a1 - 1, 1.6, cream)
    slab(g, v.a0 + 1, h.a0 - 2.25, vm - 0.1, h.a0 - 2.05, 1.6, cream)
    slab(g, vm + 0.1, h.a1 + 2.05, v.a1 - 1, h.a1 + 2.25, 1.6, cream)
  }
}

function sidewalkDetail(g: Phaser.GameObjects.Graphics, night: boolean, bounds?: Bounds): void {
  const line = night ? 0x6e675a : 0xb8ab90
  const curb = night ? 0x9a927e : 0xe8e0cc
  for (const r of H_ROADS) {
    for (let gx = GRID.x0; gx < GRID.x1; gx += 1) {
      if (nearJunction(gx, V_ROADS, -0.1)) continue
      if (!inBounds(bounds, px(gx, r.a0), py(gx, r.a0), 80)) continue
      slab(g, gx, r.a0 - 1.9, gx + 0.07, r.a0, 1.15, line, 0.55)
      slab(g, gx, r.a1, gx + 0.07, r.a1 + 1.9, 1.15, line, 0.55)
    }
    slab(g, GRID.x0, r.a0 - 0.08, GRID.x1, r.a0, 1.3, curb)
    slab(g, GRID.x0, r.a1, GRID.x1, r.a1 + 0.08, 1.3, curb)
  }
  for (const r of V_ROADS) {
    for (let gy = GRID.y0; gy < GRID.y1; gy += 1) {
      if (nearJunction(gy, H_ROADS, -0.1)) continue
      if (!inBounds(bounds, px(r.a0, gy), py(r.a0, gy), 80)) continue
      slab(g, r.a0 - 1.9, gy, r.a0, gy + 0.07, 1.15, line, 0.55)
      slab(g, r.a1, gy, r.a1 + 1.9, gy + 0.07, 1.15, line, 0.55)
    }
    slab(g, r.a0 - 0.08, GRID.y0, r.a0, GRID.y1, 1.3, curb)
    slab(g, r.a1, GRID.y0, r.a1 + 0.08, GRID.y1, 1.3, curb)
  }
  // Planters + benches along the main road sidewalks.
  for (let gx = -33; gx < 56; gx += 4.4) {
    if (gx > 0.5 && gx < 10) continue
    if (nearJunction(gx, V_ROADS, 2.2)) continue
    if (!inBounds(bounds, px(gx, 9.65), py(gx, 9.65), 160)) continue
    for (const gy of [5.35, 13.65]) {
      box(g, gx, gy, gx + 0.85, gy + 0.4, 0, 16, night ? 0x7a5a3a : 0x9a6a42)
      g.fillStyle(night ? 0x2e5a34 : 0x4f8a3e)
      g.fillCircle(px(gx + 0.22, gy + 0.2), py(gx + 0.22, gy + 0.2, 24), 11)
      g.fillCircle(px(gx + 0.62, gy + 0.2), py(gx + 0.62, gy + 0.2, 27), 12)
      g.fillStyle(0xe0483a)
      g.fillCircle(px(gx + 0.4, gy + 0.2), py(gx + 0.4, gy + 0.2, 32), 3.2)
    }
    box(g, gx + 1.7, 13.7, gx + 2.75, 14.02, 0, 13, night ? 0x6a4a2e : 0x8a6540)
    box(g, gx + 1.7, 13.7, gx + 2.75, 13.8, 13, 26, night ? 0x6a4a2e : 0x8a6540)
  }
}

function drawKavlingSign(
  g: Phaser.GameObjects.Graphics,
  k: Kavling,
  tint = 1,
): { sx: number; sy: number } {
  for (let gx = k.x0; gx <= k.x1; gx += 0.55) {
    box(g, gx, k.y1 - 0.06, gx + 0.09, k.y1 + 0.03, 0, 26, shade(0x8a6a42, tint))
  }
  const signGx = k.signGx ?? (k.x0 + k.x1) / 2
  const sx = px(signGx, k.y1); const sy = py(signGx, k.y1)
  if (k.sign === false) return { sx, sy } // fence only, no board
  // Board sized for three centred lines (DIJUAL / name / price): the
  // longest name, 'Tanah Tepi Sungai' at 10px bold, measures ~119px
  // with label padding, so a 132px board keeps every pill on the board
  // instead of spilling past its edge into the neighbouring building.
  g.fillStyle(shade(0x6a4a2e, tint))
  g.fillRect(sx - 46, sy - 62, 6, 62); g.fillRect(sx + 40, sy - 62, 6, 62)
  g.fillStyle(shade(0xf0a81c, tint)); g.fillRoundedRect(sx - 66, sy - 124, 132, 64, 6)
  g.lineStyle(3, shade(0x231a16, tint)); g.strokeRoundedRect(sx - 66, sy - 124, 132, 64, 6)
  return { sx, sy }
}

/** Pasar stalls with tarpaulin roofs (parameterised position). */
function drawPasar(g: Phaser.GameObjects.Graphics, ox: number, oy: number, cols: number, tint = 1): void {
  for (let r = 0; r < 2; r++) for (let i = 0; i < cols; i++) {
    const gx = ox + i * 1.7; const gy = oy + r * 1.7
    box(g, gx, gy, gx + 1.45, gy + 1.1, 0, 32, shade(0xb08954, tint))
    for (let s = 0; s < 5; s++) {
      poly(g, [[px(gx + s * 0.29, gy - 0.12), py(gx + s * 0.29, gy - 0.12, 74)], [px(gx + (s + 1) * 0.29, gy - 0.12), py(gx + (s + 1) * 0.29, gy - 0.12, 74)],
        [px(gx + (s + 1) * 0.29, gy + 1.25), py(gx + (s + 1) * 0.29, gy + 1.25, 58)], [px(gx + s * 0.29, gy + 1.25), py(gx + s * 0.29, gy + 1.25, 58)]],
        shade(s % 2 ? 0xf6ebd3 : [0xa8261d, 0x4f7a35, 0xe5a823, 0x2e7a6a][(i + r) % 4] ?? 0xa8261d, tint))
    }
    for (let c = 0; c < 4; c++) {
      g.fillStyle(shade([0xa8261d, 0xe5a823, 0x4f7a35, 0xf2762e][(i + c + r) % 4] ?? 0xa8261d, tint))
      g.fillCircle(px(gx + 0.3 + c * 0.32, gy + 0.55), py(gx + 0.3 + c * 0.32, gy + 0.55, 38), 8)
    }
  }
}

// ---- Indonesian street props -------------------------------------------

function palm(g: Phaser.GameObjects.Graphics, gx: number, gy: number, s = 1, tint = 1, lod = 1): void {
  const x = px(gx, gy); const y = py(gx, gy)
  g.fillStyle(0x231a16, 0.18); g.fillEllipse(x + 8 * s, y + 2, 34 * s, 10 * s)
  g.lineStyle(5 * s, shade(0x8a6a42, tint))
  g.beginPath(); g.moveTo(x, y)
  g.lineTo(x + 4 * s, y - 34 * s); g.lineTo(x + 10 * s, y - 64 * s); g.strokePath()
  const tx = x + 10 * s; const ty = y - 64 * s
  // Low-detail tier: fronds are a few pixels wide at city zoom, so half
  // of them (and the coconut cluster) are invisible anyway.
  for (let i = 0; i < (lod === 0 ? 3 : 7); i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4
    const ex = tx + Math.cos(a) * 30 * s; const ey = ty + Math.sin(a) * 11 * s - 6 * s
    g.lineStyle(3.4 * s, shade(i % 2 ? 0x3f8a3e : 0x4f9a44, tint))
    g.beginPath(); g.moveTo(tx, ty)
    g.lineTo((tx + ex) / 2, Math.min(ty, ey) - 9 * s); g.lineTo(ex, ey + 7 * s); g.strokePath()
  }
  if (lod !== 0) { g.fillStyle(shade(0x6a8a2e, tint)); g.fillCircle(tx - 4 * s, ty + 4 * s, 4.4 * s); g.fillCircle(tx + 4 * s, ty + 5 * s, 4 * s) }
}

function banana(g: Phaser.GameObjects.Graphics, gx: number, gy: number, s = 1, tint = 1, lod = 1): void {
  const x = px(gx, gy); const y = py(gx, gy)
  g.fillStyle(0x231a16, 0.16); g.fillEllipse(x, y + 2, 28 * s, 9 * s)
  poly(g, [[x - 3.4 * s, y], [x + 3.4 * s, y], [x + 2 * s, y - 30 * s], [x - 2 * s, y - 30 * s]], shade(0x7ab86a, tint))
  for (let i = 0; i < (lod === 0 ? 3 : 6); i++) {
    const a = -Math.PI * 0.92 + (i / (lod === 0 ? 2 : 5)) * Math.PI * 0.95
    const ex = x + Math.cos(a) * 30 * s; const ey = y - 30 * s + Math.sin(a) * 20 * s
    poly(g, [[x, y - 32 * s], [ex, ey], [x + Math.cos(a) * 12 * s, y - 24 * s + Math.sin(a) * 8 * s]],
      shade(i % 2 ? 0x5da244 : 0x6fb84e, tint))
  }
}

/** Warung tenda: tarpaulin tent stall with stools + banner. */
function warungTenda(g: Phaser.GameObjects.Graphics, gx: number, gy: number, color: number, tint = 1): void {
  box(g, gx, gy, gx + 1.9, gy + 1.15, 0, 34, shade(0xb08954, tint))
  for (const [dx, dy] of [[0.06, 0.06], [1.78, 0.06], [0.06, 1.05], [1.78, 1.05]] as const) {
    g.lineStyle(3, shade(0x6a5238, tint))
    g.lineBetween(px(gx + dx, gy + dy), py(gx + dx, gy + dy), px(gx + dx, gy + dy), py(gx + dx, gy + dy, 66))
  }
  poly(g, [[px(gx - 0.18, gy - 0.18), py(gx - 0.18, gy - 0.18, 82)], [px(gx + 2.08, gy - 0.18), py(gx + 2.08, gy - 0.18, 82)],
    [px(gx + 2.08, gy + 1.35), py(gx + 2.08, gy + 1.35, 64)], [px(gx - 0.18, gy + 1.35), py(gx - 0.18, gy + 1.35, 64)]],
    shade(color, tint))
  poly(g, [[px(gx - 0.18, gy + 1.35), py(gx - 0.18, gy + 1.35, 64)], [px(gx + 2.08, gy + 1.35), py(gx + 2.08, gy + 1.35, 64)],
    [px(gx + 2.08, gy + 1.35), py(gx + 2.08, gy + 1.35, 50)], [px(gx - 0.18, gy + 1.35), py(gx - 0.18, gy + 1.35, 50)]],
    shade(0xf6ebd3, tint))
  for (let i = 0; i < 5; i++) {
    const x = px(gx + 0.35 + i * 0.36, gy + 1.38); const y = py(gx + 0.35 + i * 0.36, gy + 1.38, 57)
    g.fillStyle(shade(color, tint)); g.fillCircle(x, y, 3.6)
  }
  for (let i = 0; i < 3; i++) {
    const x = px(gx + 0.45 + i * 0.55, gy + 1.62); const y = py(gx + 0.45 + i * 0.55, gy + 1.62)
    g.fillStyle(shade(0x4a90c2, tint)); g.fillRect(x - 8, y - 15, 16, 6)
    g.fillStyle(shade(0x3a6a8a, tint)); g.fillRect(x - 6, y - 9, 3, 9); g.fillRect(x + 3, y - 9, 3, 9)
  }
}

/** Gerobak kaki lima: pushcart with big umbrella. */
function gerobak(g: Phaser.GameObjects.Graphics, gx: number, gy: number, color: number, tint = 1): void {
  box(g, gx, gy, gx + 1.25, gy + 0.75, 14, 48, shade(0xd8c8a8, tint))
  poly(g, [[px(gx + 0.1, gy + 0.75), py(gx + 0.1, gy + 0.75, 46)], [px(gx + 1.15, gy + 0.75), py(gx + 1.15, gy + 0.75, 46)],
    [px(gx + 1.15, gy + 0.75), py(gx + 1.15, gy + 0.75, 26)], [px(gx + 0.1, gy + 0.75), py(gx + 0.1, gy + 0.75, 26)]],
    shade(0xbfe3ea, 0.9 * tint))
  for (const dx of [0.18, 1.07]) {
    const x = px(gx + dx, gy + 0.8); const y = py(gx + dx, gy + 0.8)
    g.fillStyle(shade(0x2c2f33, tint)); g.fillCircle(x, y - 9, 10)
    g.fillStyle(shade(0x9aa0a4, tint)); g.fillCircle(x, y - 9, 4.4)
  }
  const ux = px(gx + 0.62, gy + 0.38); const uy = py(gx + 0.62, gy + 0.38)
  g.lineStyle(3, shade(0x6a5238, tint)); g.lineBetween(ux, uy - 48, ux, uy - 104)
  g.fillStyle(shade(color, tint)); g.fillEllipse(ux, uy - 106, 104, 34)
  g.fillStyle(shade(color, 1.14 * tint)); g.fillEllipse(ux - 8, uy - 112, 76, 24)
  g.fillStyle(shade(0xf6ebd3, tint)); g.fillCircle(ux, uy - 120, 4)
}

/** Becak: bicycle rickshaw with passenger seat + canopy. */
function becak(g: Phaser.GameObjects.Graphics, gx: number, gy: number, tint = 1): void {
  const x = px(gx, gy); const y = py(gx, gy)
  g.fillStyle(0x231a16, 0.2); g.fillEllipse(x, y + 2, 62, 14)
  for (const [dx, r] of [[-24, 12], [16, 13], [30, 11]] as const) {
    g.lineStyle(3.4, shade(0x2c2f33, tint)); g.strokeCircle(x + dx, y - r, r)
    g.lineStyle(1.6, shade(0x9aa0a4, tint))
    g.lineBetween(x + dx - r, y - r, x + dx + r, y - r); g.lineBetween(x + dx, y - r * 2, x + dx, y)
  }
  g.fillStyle(shade(0x2e7a6a, tint)); g.fillRoundedRect(x - 34, y - 40, 40, 20, 5) // passenger seat
  g.fillStyle(shade(0x256a5a, tint)); g.fillRoundedRect(x - 36, y - 56, 12, 38, 5)
  g.fillStyle(shade(0xe5a823, tint))
  g.beginPath(); g.arc(x - 14, y - 40, 27, Math.PI, 0); g.closePath(); g.fillPath()
  g.fillStyle(shade(0xf2c14e, tint)); g.fillRect(x - 41, y - 43, 54, 5)
  g.lineStyle(3.4, shade(0x3a4048, tint))
  g.lineBetween(x + 8, y - 24, x + 24, y - 44); g.lineBetween(x + 24, y - 44, x + 32, y - 40)
  g.fillStyle(shade(0x6a4a2e, tint)); g.fillRect(x + 12, y - 50, 14, 6)
}

/** Pos ronda: neighbourhood watch hut with kentongan. */
function posRonda(g: Phaser.GameObjects.Graphics, gx: number, gy: number, tint = 1): void {
  box(g, gx, gy, gx + 1.5, gy + 1.3, 0, 30, shade(0xc9a86a, tint))
  for (const [dx, dy] of [[0.08, 0.08], [1.42, 0.08], [0.08, 1.22], [1.42, 1.22]] as const) {
    g.lineStyle(4, shade(0x6a5238, tint))
    g.lineBetween(px(gx + dx, gy + dy), py(gx + dx, gy + dy, 30), px(gx + dx, gy + dy), py(gx + dx, gy + dy, 78))
  }
  poly(g, [[px(gx - 0.25, gy - 0.25), py(gx - 0.25, gy - 0.25, 92)], [px(gx + 1.75, gy - 0.25), py(gx + 1.75, gy - 0.25, 92)],
    [px(gx + 1.75, gy + 1.55), py(gx + 1.75, gy + 1.55, 78)], [px(gx - 0.25, gy + 1.55), py(gx - 0.25, gy + 1.55, 78)]],
    shade(0xa8542e, tint))
  const kx = px(gx + 1.62, gy + 1.3); const ky = py(gx + 1.62, gy + 1.3)
  g.fillStyle(shade(0x8a6540, tint)); g.fillRoundedRect(kx - 5, ky - 52, 10, 30, 5)
  g.fillStyle(shade(0x5a4028, tint)); g.fillRect(kx - 5, ky - 52, 10, 5)
}

/** Gapura: entrance arch over a road (pillars + curved top + sign). */
function gapura(g: Phaser.GameObjects.Graphics, gx0: number, gx1: number, gy: number, tint = 1): void {
  for (const gx of [gx0, gx1]) {
    box(g, gx - 0.32, gy - 0.32, gx + 0.32, gy + 0.32, 0, 150, shade(0xf2e3c2, tint))
    box(g, gx - 0.42, gy - 0.42, gx + 0.42, gy + 0.42, 150, 166, shade(0xa8261d, tint))
    box(g, gx - 0.2, gy - 0.2, gx + 0.2, gy + 0.2, 166, 196, shade(0xf2e3c2, tint))
    const x = px(gx, gy); const y = py(gx, gy, 196)
    g.fillStyle(shade(0xf0a81c, tint)); g.fillCircle(x, y - 8, 7)
  }
  const x0 = px(gx0, gy); const y0 = py(gx0, gy, 158)
  const x1 = px(gx1, gy); const y1 = py(gx1, gy, 158)
  g.lineStyle(17, shade(0xa8261d, tint))
  g.beginPath(); g.moveTo(x0, y0)
  g.lineTo((x0 + x1) / 2, Math.min(y0, y1) - 34); g.lineTo(x1, y1); g.strokePath()
  g.lineStyle(4, shade(0xf0a81c, tint))
  g.beginPath(); g.moveTo(x0, y0 + 9)
  g.lineTo((x0 + x1) / 2, Math.min(y0, y1) - 25); g.lineTo(x1, y1 + 9); g.strokePath()
}

/** Tugu: small monument obelisk on a roundabout island. */
function tugu(g: Phaser.GameObjects.Graphics, gx: number, gy: number, tint = 1): void {
  const x = px(gx, gy); const y = py(gx, gy)
  g.fillStyle(shade(0xd8cfc0, tint)); g.fillEllipse(x, y, 92, 34)
  g.fillStyle(shade(0x4f8a3e, tint)); g.fillEllipse(x, y - 3, 76, 27)
  box(g, gx - 0.4, gy - 0.4, gx + 0.4, gy + 0.4, 0, 26, shade(0xe8e0cc, tint))
  poly(g, [[x - 11, y - 26], [x + 11, y - 26], [x + 4, y - 118], [x - 4, y - 118]], shade(0xf2ead6, tint))
  poly(g, [[x, y - 26], [x + 11, y - 26], [x + 4, y - 118], [x, y - 118]], shade(0xd8cdb2, tint))
  g.fillStyle(shade(0xf0a81c, tint)); g.fillCircle(x, y - 128, 9)
  g.fillStyle(shade(0xffd76a, tint)); g.fillCircle(x - 3, y - 131, 3.4)
}

/** Spanduk banner strung between two poles over a sidewalk. */
function spanduk(g: Phaser.GameObjects.Graphics, gx0: number, gx1: number, gy: number, color: number, tint = 1): void {
  const x0 = px(gx0, gy); const y0 = py(gx0, gy, 104)
  const x1 = px(gx1, gy); const y1 = py(gx1, gy, 104)
  for (const [x, y] of [[x0, y0], [x1, y1]] as const) {
    g.lineStyle(3.4, shade(0x6a5238, tint)); g.lineBetween(x, y + 104, x, y - 6)
  }
  const sag = 13
  poly(g, [[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2 + sag], [x1, y1],
    [x1, y1 + 30], [(x0 + x1) / 2, (y0 + y1) / 2 + sag + 30], [x0, y0 + 30]], shade(color, tint))
  g.fillStyle(shade(0xf6ebd3, tint))
  for (let i = 0; i < 7; i++) {
    const t = 0.12 + i * 0.125
    const bx = x0 + (x1 - x0) * t; const by = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag
    g.fillRect(bx - 7, by + 9, 14, 9)
  }
}


/**
 * Disorder pass (Tanaka: "squalid, messy, dirty, disorderly — it's
 * Indonesia, not Europe"): patched asphalt, puddles, cracked paving,
 * selokan drains, sidewalk clutter (bins, karung, crates, irregularly
 * parked motorbikes), wild grass along curbs, gang alleys through the
 * kampung bands. Deterministic; resto forecourt stays clean by contrast.
 */
function drawDisorder(g: Phaser.GameObjects.Graphics, night: boolean, bounds?: Bounds): void {
  const rand = rng(777001)
  const tint = night ? 0.82 : 1
  // patched asphalt + oil stains + puddles on every road
  const roadBands: { axis: 'h' | 'v'; a0: number; a1: number }[] = [
    ...H_ROADS.map((r) => ({ axis: 'h' as const, a0: r.a0, a1: r.a1 })),
    ...V_ROADS.map((r) => ({ axis: 'v' as const, a0: r.a0, a1: r.a1 })),
    { axis: 'h', a0: 19.8, a1: 22.6 }, // riverside road
  ]
  for (let i = 0; i < 420; i++) {
    const band = roadBands[Math.floor(rand() * roadBands.length)]!
    const along = -50 + rand() * 126
    const across = band.a0 + 0.35 + rand() * (band.a1 - band.a0 - 0.7)
    const gx = band.axis === 'h' ? along : across
    const gy = band.axis === 'h' ? across : along * 0.92
    if (gy > 22.6 && gy < 27.2 && band.axis === 'v') continue // bridge deck
    if (!inBounds(bounds, px(gx, gy), py(gx, gy), 70)) continue
    const roll = rand()
    if (roll > 0.72) { // puddle with sky glint
      const x = px(gx, gy); const y = py(gx, gy)
      g.fillStyle(night ? 0x2c4a66 : 0x7ab8d8, 0.55)
      g.fillEllipse(x, y, 26 + rand() * 42, 8 + rand() * 9)
      g.fillStyle(0xeaf6fa, night ? 0.18 : 0.4)
      g.fillEllipse(x - 6, y - 2, 14 + rand() * 16, 4)
    } else if (roll > 0.4) { // darker asphalt patch, iso rectangle
      const w = 0.5 + rand() * 1.1; const d = 0.35 + rand() * 0.6
      if (band.axis === 'h') slab(g, gx, gy, gx + w, gy + d, 1.45, shade(0x2c3036, tint), 0.8)
      else slab(g, gx, gy, gx + d, gy + w, 1.45, shade(0x2c3036, tint), 0.8)
    } else { // crack squiggle
      let cx = px(gx, gy); let cy = py(gx, gy)
      g.lineStyle(1.6, shade(0x22262c, tint), 0.75)
      g.beginPath(); g.moveTo(cx, cy)
      for (let k = 0; k < 4; k++) { cx += 9 + rand() * 13; cy += (rand() - 0.3) * 7; g.lineTo(cx, cy) }
      g.strokePath()
    }
  }
  // selokan (open drain) along main-road curbs + kampung street edges
  for (const gy of [6.72, 12.58, 38.72]) {
    for (let gx = GRID.x0; gx < GRID.x1; gx += 0.95) {
      if (nearJunction(gx, V_ROADS, 0.2)) continue
      if (!inBounds(bounds, px(gx, gy), py(gx, gy), 70)) continue
      slab(g, gx, gy, gx + 0.86, gy + 0.17, 1.2, night ? 0x27312c : 0x44544a, 0.92)
      if (rand() > 0.6) slab(g, gx + 0.1, gy + 0.05, gx + 0.5, gy + 0.11, 1.3, night ? 0x3a6a8a : 0x7ab8c8, 0.6)
    }
  }
  // cracked / lifted sidewalk slabs: darker offset tiles
  for (let i = 0; i < 240; i++) {
    const band = H_ROADS[Math.floor(rand() * H_ROADS.length)]!
    const gx = -50 + rand() * 126
    const gy = rand() > 0.5 ? band.a0 - 1.8 + rand() * 1.5 : band.a1 + 0.3 + rand() * 1.5
    if (!inBounds(bounds, px(gx, gy), py(gx, gy), 60)) continue
    slab(g, gx, gy, gx + 0.55, gy + 0.5, 1.22, shade(rand() > 0.5 ? 0xb0a28a : 0x9a8e76, tint), 0.65)
  }
  // sidewalk clutter: bins, karung, crate stacks, wild grass tufts
  const clutter: { x: number; y: number; draw: () => void }[] = []
  const put = (gx: number, gy: number, draw: () => void) =>
    clutter.push({ x: px(gx, gy), y: py(gx, gy), draw })
  const binAt = (gx: number, gy: number, col: number) => put(gx, gy, () => {
    const x = px(gx, gy); const y = py(gx, gy)
    g.fillStyle(0x141a12, 0.22); g.fillEllipse(x, y + 2, 24, 8)
    g.fillStyle(shade(col, tint)); g.fillRoundedRect(x - 9, y - 24, 18, 24, 3)
    g.fillStyle(shade(col, 0.72 * tint)); g.fillRoundedRect(x - 10, y - 28, 20, 5, 2)
    g.fillStyle(shade(0xe8e2d2, tint), 0.85); g.fillRect(x - 5, y - 31, 10, 4) // sampah poking out
  })
  const karungAt = (gx: number, gy: number, n: number) => put(gx, gy, () => {
    for (let i = 0; i < n; i++) {
      const x = px(gx + (i % 2) * 0.34, gy + Math.floor(i / 2) * 0.1)
      const y = py(gx + (i % 2) * 0.34, gy + Math.floor(i / 2) * 0.1, Math.floor(i / 2) * 11)
      g.fillStyle(shade(i % 2 ? 0xd8c8a8 : 0xcbb894, tint)); g.fillEllipse(x, y - 8, 23, 16)
      g.fillStyle(shade(0xa8946e, tint)); g.fillEllipse(x, y - 15, 13, 7)
    }
  })
  const cratesAt = (gx: number, gy: number) => put(gx, gy, () => {
    box(g, gx, gy, gx + 0.46, gy + 0.38, 0, 16, shade(0xb08954, tint))
    box(g, gx + 0.06, gy + 0.04, gx + 0.5, gy + 0.4, 16, 31, shade(0x9e7a4a, tint))
    if (rand() > 0.5) box(g, gx + 0.52, gy + 0.08, gx + 0.94, gy + 0.44, 0, 15, shade(0x7ab86a, tint))
  })
  const grassAt = (gx: number, gy: number) => put(gx, gy, () => {
    const x = px(gx, gy); const y = py(gx, gy)
    for (let i = 0; i < 7; i++) {
      const lean = (rand() - 0.5) * 12
      g.lineStyle(2, shade(rand() > 0.4 ? 0x5da244 : 0x8aa84e, tint), 0.95)
      g.lineBetween(x + (rand() - 0.5) * 16, y, x + lean, y - 9 - rand() * 11)
    }
  })
  for (let i = 0; i < 130; i++) {
    const band = H_ROADS[Math.floor(rand() * H_ROADS.length)]!
    const gx = -50 + rand() * 126
    if (gx > -0.3 && gx < 10.3 && band.a0 === 6.9) continue // resto forecourt + gangs stay tidy
    if (nearJunction(gx, V_ROADS, 1.8)) continue
    const gy = rand() > 0.5 ? band.a0 - 0.55 - rand() * 1.1 : band.a1 + 0.55 + rand() * 1.1
    const roll = rand()
    if (roll > 0.78) binAt(gx, gy, [0x2e7a4a, 0x2e5f8a, 0x8a9298][Math.floor(rand() * 3)] ?? 0x2e7a4a)
    else if (roll > 0.56) karungAt(gx, gy, 2 + Math.floor(rand() * 3))
    else if (roll > 0.34) cratesAt(gx, gy)
    else grassAt(gx, gy)
  }
  // riverside promenade clutter + parked bikes at irregular spots
  for (let gx = -49; gx < 76; gx += 3.1) {
    if (nearJunction(gx, V_ROADS, 2)) continue
    const r = rng(Math.round(gx * 53 + 9))
    if (r() > 0.45) binAt(gx + r() * 1.4, 19.25, 0x2e7a4a)
    if (r() > 0.55) karungAt(gx + 1.2, 28.15, 2)
    if (r() > 0.6) grassAt(gx + 0.6, 22.45)
    if (r() > 0.5) grassAt(gx + 1.8, 27.15)
  }
  const messyBikes: [number, number, number][] = [
    [-18.5, 19.15, 0x3d4450], [-17.35, 19.5, 0x9e4a3a], [26.5, 19.2, 0x2e6a62],
    [27.65, 19.55, 0xb89a4a], [-6.5, 28.0, 0x4a6a82], [44.5, 19.2, 0x94586a],
    [-26, 13.15, 0x2e6a62], [33, 5.55, 0x3d4450], [-42, 28.0, 0x9e4a3a],
  ]
  for (const [gx, gy, col] of messyBikes) {
    put(gx, gy, () => bike(g, gx, gy, 1, col, night, true))
  }
  clutter.sort((a, b) => a.y - b.y)
  for (const c of clutter) if (inBounds(bounds, c.x, c.y, 160)) c.draw()
  // gang alleys through kampung bands: narrow paved cuts with steps,
  // a drain line and hanging jemuran — the gaps between houses
  for (const [gx, gy0, gy1] of [
    [-12, 28.4, 38], [4, 28.4, 38], [-46, 1, 18.2], [66, 28.4, 38], [-30, 47.4, 58],
  ] as const) {
    if (!inBounds(bounds, px(gx, (gy0 + gy1) / 2), py(gx, (gy0 + gy1) / 2), 520)) continue
    slab(g, gx, gy0, gx + 0.62, gy1, 1.12, shade(0xa89a82, tint))
    slab(g, gx + 0.44, gy0, gx + 0.58, gy1, 1.2, night ? 0x27312c : 0x44544a, 0.9)
    for (let gy = gy0 + 0.7; gy < gy1; gy += 1.5) {
      slab(g, gx + 0.04, gy, gx + 0.42, gy + 0.34, 2.4, shade(0xbfb096, tint))
    }
    const r = rng(Math.round(gx * 71))
    for (let gy = gy0 + 1.6; gy < gy1 - 1; gy += 3.4) {
      if (r() > 0.75) continue
      const x0 = px(gx - 0.5, gy); const y0 = py(gx - 0.5, gy, 86)
      const x1 = px(gx + 1.15, gy); const y1 = py(gx + 1.15, gy, 86)
      g.lineStyle(1.6, shade(0x4a4238, tint), 0.85)
      g.beginPath()
      for (let i = 0; i <= 6; i++) {
        const t = i / 6
        const x = x0 + (x1 - x0) * t; const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 7
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y)
      }
      g.strokePath()
      const cols = [0xe0483a, 0xf2c14e, 0x4a90c2, 0xf6ebd3]
      for (let i = 0; i < 3; i++) {
        const t = 0.22 + i * 0.26
        g.fillStyle(shade(cols[Math.floor(r() * cols.length)] ?? 0xe0483a, tint), 0.92)
        g.fillRoundedRect(x0 + (x1 - x0) * t - 5.5, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 7, 11, 14, 2.5)
      }
    }
  }
}


/** One outdoor table set: table, 4 chairs with backs, plates, drinks. */
function outdoorTable(g: Phaser.GameObjects.Graphics, gx: number, gy: number, night: boolean, umbrella: number): void {
  const t = night ? 0.82 : 1
  // umbrella offset north-west so seated heads stay visible
  const ux = px(gx - 0.34, gy - 0.34); const uy = py(gx - 0.34, gy - 0.34)
  g.fillStyle(0x1c2430, 0.22); g.fillEllipse(px(gx, gy) + 4, py(gx, gy) + 4, 74, 24)
  g.lineStyle(3.4, shade(0x6a5238, t)); g.lineBetween(ux, uy, ux, uy - 78)
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2; const a1 = ((i + 1) / 6) * Math.PI * 2
    poly(g, [[ux, uy - 96],
      [ux + Math.cos(a0) * 46, uy - 74 + Math.sin(a0) * 15],
      [ux + Math.cos(a1) * 46, uy - 74 + Math.sin(a1) * 15]],
      shade(i % 2 ? 0xf6ebd3 : umbrella, t))
  }
  g.fillStyle(shade(umbrella, t)); g.fillCircle(ux, uy - 97, 4)
  // chairs (seat + backrest) on both iso sides
  for (const [cx, cy, back] of [[gx - 0.72, gy, -1], [gx + 0.72, gy, 1], [gx, gy - 0.72, -1], [gx, gy + 0.72, 1]] as const) {
    box(g, cx - 0.2, cy - 0.2, cx + 0.2, cy + 0.2, 6, 24, shade(0x7a5230, t))
    const bx = px(cx, cy); const by = py(cx, cy, 24)
    g.fillStyle(shade(0x8a6540, t))
    g.fillRect(bx + (back < 0 ? -13 : 7), by - 22, 6, 24)
    g.fillRect(bx + (back < 0 ? -13 : 7), by - 22, 6, 5)
  }
  box(g, gx - 0.14, gy - 0.14, gx + 0.14, gy + 0.14, 6, 36, shade(0x6a4a2e, t))
  slab(g, gx - 0.52, gy - 0.52, gx + 0.52, gy + 0.52, 38, shade(0xb98a56, t))
  slab(g, gx - 0.52, gy - 0.52, gx + 0.52, gy + 0.52, 39.2, shade(0xcfa06a, t))
  for (const [ox, oy, col] of [[-0.26, -0.1, 0x8a3b1e], [0.24, 0.18, 0xe5a823], [0.05, -0.3, 0xa8261d]] as const) {
    g.fillStyle(0xffffff); g.fillEllipse(px(gx + ox, gy + oy), py(gx + ox, gy + oy, 41), 21, 10)
    g.fillStyle(shade(col, t)); g.fillEllipse(px(gx + ox, gy + oy), py(gx + ox, gy + oy, 43), 15, 7)
  }
  g.fillStyle(shade(0xf2c14e, t)); g.fillRect(px(gx + 0.34, gy - 0.22) - 3, py(gx + 0.34, gy - 0.22, 52), 6, 12)
  g.fillStyle(shade(0xb5762e, t)); g.fillRect(px(gx - 0.36, gy + 0.3) - 3, py(gx - 0.36, gy + 0.3, 52), 6, 12)
}

/** Bought side plot -> open-air terrace joined to the resto. */
function drawTerrace(g: Phaser.GameObjects.Graphics, id: SidePlotId, night: boolean): void {
  const b = SIDE_PLOT_BOUNDS[id]
  const t = night ? 0.82 : 1
  box(g, b.x0, b.y0, b.x1, b.y1, 0, 7, shade(0xd8c8a8, t))
  for (let gx = Math.ceil(b.x0); gx < b.x1; gx++) for (let gy = Math.ceil(b.y0); gy < b.y1; gy++) {
    if ((gx + gy) % 2 === 0) slab(g, gx, gy, gx + 1, gy + 1, 7.4, shade(0xe8d9bc, t))
  }
  // planter fence along the street edge + potted plants
  for (let gx = b.x0 + 0.3; gx < b.x1 - 0.2; gx += 0.85) {
    box(g, gx, b.y1 - 0.32, gx + 0.62, b.y1 - 0.05, 7, 22, shade(0xa8542e, t))
    const x = px(gx + 0.31, b.y1 - 0.18); const y = py(gx + 0.31, b.y1 - 0.18, 22)
    g.fillStyle(shade(0x3f7a35, t)); g.fillCircle(x - 8, y - 6, 9); g.fillCircle(x + 8, y - 8, 10); g.fillCircle(x, y - 15, 11)
    g.fillStyle(shade(0xe0483a, t)); g.fillCircle(x - 4, y - 13, 3); g.fillCircle(x + 6, y - 7, 3)
  }
  // string-light poles + sagging bulbs over the tables
  const poles: [number, number][] = [[b.x0 + 0.25, b.y0 + 0.3], [b.x1 - 0.25, b.y0 + 0.3], [b.x0 + 0.25, b.y1 - 0.45], [b.x1 - 0.25, b.y1 - 0.45]]
  for (const [gx, gy] of poles) {
    const x = px(gx, gy); const y = py(gx, gy, 7)
    g.lineStyle(3.4, shade(0x4a3a2a, t)); g.lineBetween(x, y, x, y - 92)
  }
  for (const [a, c] of [[0, 1], [2, 3], [0, 2], [1, 3]] as const) {
    const [ax, ay] = poles[a]!; const [cx, cy] = poles[c]!
    const x0 = px(ax, ay); const y0 = py(ax, ay, 99); const x1 = px(cx, cy); const y1 = py(cx, cy, 99)
    g.lineStyle(1.6, 0x2a1608, 0.65); g.beginPath()
    for (let i = 0; i <= 10; i++) {
      const u = i / 10
      const x = x0 + (x1 - x0) * u; const y = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * 15
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y)
    }
    g.strokePath()
    for (let i = 1; i < 8; i++) {
      const u = i / 8
      const x = x0 + (x1 - x0) * u; const y = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * 15
      if (night) { g.fillStyle(0xffc46b, 0.14); g.fillCircle(x, y + 6, 11) }
      g.fillStyle(night ? 0xffe9a8 : 0xf0a81c); g.fillCircle(x, y + 6, night ? 4.4 : 3.6)
    }
  }
  const umbrellas = [0xa8261d, 0x0e7c6b, 0xe5a823]
  SIDE_TABLES[id].forEach(([gx, gy], i) => outdoorTable(g, gx, gy, night, umbrellas[i % 3]!))
}

/** Renovation scaffolding over a bought side building. */
function drawScaffold(g: Phaser.GameObjects.Graphics, b: BSpec, night: boolean): void {
  const t = night ? 0.82 : 1
  for (let gx = b.x0; gx <= b.x1 + 0.01; gx += 0.85) {
    const x = px(gx, b.y1 + 0.28); const y = py(gx, b.y1 + 0.28)
    g.lineStyle(3, shade(0x8a6a42, t)); g.lineBetween(x, y, x, y - b.h - 26)
  }
  for (const z of [34, 68, b.h + 20]) {
    g.lineStyle(3, shade(0xa8845a, t))
    g.lineBetween(px(b.x0, b.y1 + 0.28), py(b.x0, b.y1 + 0.28, z), px(b.x1, b.y1 + 0.28), py(b.x1, b.y1 + 0.28, z))
  }
  poly(g, [[px(b.x0, b.y1 + 0.3), py(b.x0, b.y1 + 0.3, b.h + 22)], [px(b.x1, b.y1 + 0.3), py(b.x1, b.y1 + 0.3, b.h + 22)],
    [px(b.x1, b.y1 + 0.3), py(b.x1, b.y1 + 0.3, 40)], [px(b.x0, b.y1 + 0.3), py(b.x0, b.y1 + 0.3, 40)]], 0x2e7a5a, 0.34)
  box(g, b.x0 + 0.2, b.y1 + 0.45, b.x0 + 1.1, b.y1 + 0.95, 0, 24, shade(0xc9a86a, t))
  box(g, b.x1 - 1.0, b.y1 + 0.45, b.x1 - 0.25, b.y1 + 0.9, 0, 18, shade(0xb08954, t))
}

/**
 * Draws the whole city clipped to `bounds`.
 *
 * Cost note (measured): almost all draw commands come from street trees.
 * Keep per-tree command counts low on the low-detail tier, and keep every
 * bounds margin close to the real extent of what is drawn, otherwise each
 * chunk re-emits its neighbours' art and shrinking chunks stops helping.
 */
export function drawCity(g: Phaser.GameObjects.Graphics, phase: 'day' | 'dawn' | 'night', bounds?: Bounds, branches?: BranchStatusMap, sidePlots?: SidePlotStatusMap, detail = true): CityLabel[] {
  const night = phase === 'night'
  const rand = rng(20261216)
  const GX0 = GRID.x0; const GX1 = GRID.x1; const GY0 = GRID.y0; const GY1 = GRID.y1
  // Kampung river: clean water with a brown tint (Tanaka: too green,
  // then too brown — settled between: clearer sage-tea, never pool
  // blue); shared by the river slab and its apron fade-out.
  const riverCol = night ? 0x2f3833 : phase === 'dawn' ? 0x7d8268 : 0x75806a
  // Ground apron beyond the map diamond: muted olive/brown urban ground
  // in concentric iso rings, alpha + colour fading into the warm haze
  // backdrop so full-city zoom reads as a city in a landscape instead
  // of a diamond island floating on flat sky. Skyline stays visible
  // beyond the fade. Roads + river continue into the apron, fading out.
  const [apronInner, apronOuter] = night ? [0x2a3c2c, 0x2a3358]
    : phase === 'dawn' ? [0x797550, 0xe6c69c] : [0x727e5a, 0xc7d0b4]
  const lerpCol = (a: number, b: number, t: number): number => {
    const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t)
    return (ch(16) << 16) | (ch(8) << 8) | ch(0)
  }
  for (let e = 30; e >= 1.5; e -= 2.375) {
    const t = (e - 1.5) / 28.5 // 0 at city edge, 1 at fade-out rim
    slab(g, GX0 - e, GY0 - e, GX1 + e, GY1 + e, -0.5,
      lerpCol(apronInner, apronOuter, t), 0.1 + 0.42 * Math.pow(1 - t, 2.2))
  }
  // scattered field/block patches in the apron so it isn't flat colour
  const apronRand = rng(777001)
  const patchCols = night ? [0x24382a, 0x2e4030, 0x3a3a2c, 0x33413a]
    : [0x6d7f52, 0x87925f, 0x9a8f66, 0x7a8a68, 0xa39a7c, 0x5f7350]
  for (let i = 0; i < 340; i++) {
    const gx = GX0 - 29 + apronRand() * (GX1 - GX0 + 58)
    const gy = GY0 - 29 + apronRand() * (GY1 - GY0 + 58)
    const dist = Math.max(GX0 - gx, gx - GX1, GY0 - gy, gy - GY1)
    if (dist < 1.2) continue // inside the city diamond
    if (!inBounds(bounds, px(gx, gy), py(gx, gy), 240)) continue
    const a = Math.max(0, 0.62 - dist / 46) * (night ? 0.7 : 1)
    if (a <= 0.02) continue
    slab(g, gx, gy, gx + 2 + apronRand() * 4.5, gy + 1.6 + apronRand() * 3.6, -0.2,
      patchCols[Math.floor(apronRand() * patchCols.length)] ?? 0x6d7f52, a)
  }
  // road + river continuations fading into the apron (3 alpha steps)
  const fadeSegs: [number, number][] = [[20, 0.1], [11, 0.24], [5, 0.42]]
  const asphaltFar = night ? 0x2a2f36 : 0x565e56
  for (const r of H_ROADS) for (const [len, a] of fadeSegs) {
    slab(g, GX0 - len, r.a0, GX0, r.a1, 0.3, asphaltFar, a)
    slab(g, GX1, r.a0, GX1 + len, r.a1, 0.3, asphaltFar, a)
  }
  for (const r of V_ROADS) for (const [len, a] of fadeSegs) {
    slab(g, r.a0, GY0 - len, r.a1, GY0, 0.3, asphaltFar, a)
    slab(g, r.a0, GY1, r.a1, GY1 + len, 0.3, asphaltFar, a)
  }
  for (const [len, a] of fadeSegs) {
    slab(g, GX0 - len, 19.8, GX0, 22.6, 0.3, asphaltFar, a) // riverside road west
    slab(g, GX1, 19.8, GX1 + len, 22.6, 0.3, asphaltFar, a) // riverside road east
    slab(g, GX0 - len, 22.9, GX0, 26.9, 0.25, riverCol, a) // river west
    slab(g, GX1, 22.9, GX1 + len, 26.9, 0.25, riverCol, a) // river east
  }
  // ground + checker (filtered per chunk; loop only the grid range
  // the chunk bounds can touch — the full grid is 132x118=15.6k
  // iterations per chunk bake, most of them discarded)
  slab(g, GX0, GY0, GX1, GY1, 0, night ? 0x2a4a2e : 0x69b84a)
  let cgx0 = GX0; let cgx1 = GX1; let cgy0 = GY0; let cgy1 = GY1
  if (bounds) {
    const inv = (x: number, y: number): [number, number] => [
      ((x - 480) / 32 + (y - 64) / 16) / 2, ((y - 64) / 16 - (x - 480) / 32) / 2,
    ]
    const cs = [inv(bounds.x - 70, bounds.y - 70), inv(bounds.x + bounds.w + 70, bounds.y - 70),
      inv(bounds.x - 70, bounds.y + bounds.h + 70), inv(bounds.x + bounds.w + 70, bounds.y + bounds.h + 70)]
    cgx0 = Math.max(GX0, Math.floor(Math.min(...cs.map((c) => c[0]))))
    cgx1 = Math.min(GX1, Math.ceil(Math.max(...cs.map((c) => c[0]))))
    cgy0 = Math.max(GY0, Math.floor(Math.min(...cs.map((c) => c[1]))))
    cgy1 = Math.min(GY1, Math.ceil(Math.max(...cs.map((c) => c[1]))))
  }
  for (let gx = cgx0; gx < cgx1; gx++) for (let gy = cgy0; gy < cgy1; gy++) {
    if ((gx + gy) % 2 !== 0) continue
    if (!inBounds(bounds, px(gx + 0.5, gy + 0.5), py(gx + 0.5, gy + 0.5), 70)) continue
    slab(g, gx, gy, gx + 1, gy + 1, 0.4, night ? 0x315434 : 0x77c556)
  }
  // block pavements under building districts
  const pave = night ? 0x8a8272 : 0xcfc4ae
  for (const [x0, y0, x1, y1] of [
    [-52, -46.2, 78, -40.4], [-52, -33.2, 78, -24.9], [-52, -15.7, 78, 5.0],
    [-52, 14.3, 78, 18.6], [-52, 28.2, 78, 38.2], [-52, 47.2, 78, 57.9],
    [-52, 64.9, 78, 70.2], [1.7, 4.9, 8.4, 6.2],
  ] as const) slab(g, x0, y0, x1, y1, 0.8, pave)
  // lapangan + taman
  slab(g, -10.5, -0.8, -7, 0.6, 1, night ? 0x2e6a3e : 0x3f9a52)
  slab(g, -8.85, -0.8, -8.65, 0.6, 1.4, 0xf6ebd3)
  slab(g, 22.1, -4.5, 25.6, -2, 1, night ? 0x2e5a34 : 0x5da244)
  slab(g, 36.5, -4.5, 44, -1.5, 1, night ? 0x2e6a3e : 0x3f9a52) // lapangan blok C
  slab(g, 40.1, -4.5, 40.3, -1.5, 1.4, 0xf6ebd3)
  slab(g, -30.5, -4.5, -27.2, -1.5, 1, night ? 0x2e5a34 : 0x5da244) // taman blok D
  slab(g, 62.8, -8.5, 70, -5, 1, night ? 0x2e5a34 : 0x5da244) // taman kota timur
  slab(g, -51, 28.6, -45, 32.6, 1, night ? 0x2e6a3e : 0x3f9a52) // lapangan barat
  // roads + sidewalks (all five)
  const asphalt = night ? 0x2e333a : 0x3d434b
  const walk = night ? 0x8a8272 : 0xd8cfc0
  for (const r of H_ROADS) {
    slab(g, GX0, r.a0 - 1.9, GX1, r.a0, 1, walk)
    slab(g, GX0, r.a0, GX1, r.a1, 1, asphalt)
    slab(g, GX0, r.a1, GX1, r.a1 + 1.9, 1, walk)
  }
  for (const r of V_ROADS) {
    slab(g, r.a0 - 1.9, GY0, r.a0, GY1, 1, walk)
    slab(g, r.a0, GY0, r.a1, GY1, 1, asphalt)
    slab(g, r.a1, GY0, r.a1 + 1.9, GY1, 1, walk)
  }
  sidewalkDetail(g, night, bounds)
  roadMarkings(g, bounds)
  // Riverside (Tanaka's annotated photo): the buildings facing the
  // river get a REAL street, not a one-line path — wide paved sidewalk
  // gy 18.0-19.8 in front of the shop row, riverside road gy 19.8-22.6
  // (traffic route 'riverside'), concrete embankment + railing, river
  // gy 22.9-26.9, wide south promenade gy 26.9-28.6 fronting kampung.
  const paveLine = night ? 0x6e675a : 0xb8ab90
  slab(g, GX0, 18.0, GX1, 19.8, 1, walk) // north wide sidewalk
  slab(g, GX0, 19.8, GX1, 22.6, 1, asphalt) // riverside road
  slab(g, GX0, 22.6, GX1, 22.9, 1.2, night ? 0x7a7466 : 0xcac0aa) // embankment lip
  slab(g, GX0, 22.9, GX1, 26.9, 0.6, riverCol) // river: clean, browny tint
  slab(g, GX0, 23.55, GX1, 26.25, 0.7, night ? 0x3d4740 : phase === 'dawn' ? 0x9aa487 : 0x93a184, 0.85) // lighter clean mid-channel
  slab(g, GX0, 26.9, GX1, 28.6, 1, walk) // south wide promenade
  for (let gx = GX0; gx < GX1; gx += 1) {
    if (!inBounds(bounds, px(gx, 21), py(gx, 21), 90)) continue
    slab(g, gx, 18.0, gx + 0.07, 19.8, 1.15, paveLine, 0.55)
    slab(g, gx, 26.9, gx + 0.07, 28.6, 1.15, paveLine, 0.55)
    // selokan (open drain) along both curbs, dark water glint
    slab(g, gx, 19.62, gx + 0.92, 19.8, 1.18, night ? 0x2c3438 : 0x4a5a52, 0.9)
    slab(g, gx, 26.9, gx + 0.92, 27.06, 1.18, night ? 0x2c3438 : 0x4a5a52, 0.9)
  }
  slab(g, GX0, 18.86, GX1, 18.93, 1.16, paveLine, 0.6)
  slab(g, GX0, 27.72, GX1, 27.79, 1.16, paveLine, 0.6)
  // riverside road markings: centre dashes, edge lines, parking ticks
  for (let gx = GX0; gx < GX1; gx += 1.4) {
    if (nearJunction(gx, V_ROADS, 0.9)) continue
    if (!inBounds(bounds, px(gx, 21.2), py(gx, 21.2), 70)) continue
    slab(g, gx, 21.13, gx + 0.7, 21.27, 1.6, 0xe5a823)
    slab(g, gx, 19.92, gx + 0.7, 20.0, 1.6, 0xf6ebd3, 0.7)
    slab(g, gx, 22.4, gx + 0.7, 22.48, 1.6, 0xf6ebd3, 0.7)
  }
  for (let gx = GX0 + 0.8; gx < GX1; gx += 2.8) {
    if (nearJunction(gx, V_ROADS, 2.6)) continue
    if (!inBounds(bounds, px(gx, 20.2), py(gx, 20.2), 70)) continue
    slab(g, gx, 19.85, gx + 0.09, 20.55, 1.6, 0xf6ebd3, 0.5)
  }
  // muddy banks + dark water edges + pale flow streaks + sampah bits
  slab(g, GX0, 22.9, GX1, 23.25, 0.8, night ? 0x3d3a2e : 0x8a7a58, 0.9)
  slab(g, GX0, 26.55, GX1, 26.9, 0.8, night ? 0x3d3a2e : 0x8a7a58, 0.9)
  slab(g, GX0, 23.25, GX1, 23.55, 0.75, night ? 0x232a26 : 0x55604e, 0.9)
  slab(g, GX0, 26.25, GX1, 26.55, 0.75, night ? 0x232a26 : 0x55604e, 0.9)
  for (let i = 0; i < 200; i++) {
    const gx = GX0 + rand() * (GX1 - GX0); const gy = 23.2 + rand() * 3.4
    if (!inBounds(bounds, px(gx, gy), py(gx, gy), 60)) continue
    slab(g, gx, gy, gx + 0.5 + rand() * 0.9, gy + 0.09, 1, night ? 0x6a7468 : 0xc4cbb2, 0.45)
  }
  for (let i = 0; i < 46; i++) {
    const gx = GX0 + rand() * (GX1 - GX0); const gy = 23.1 + rand() * 3.6
    if (!inBounds(bounds, px(gx, gy), py(gx, gy), 50)) continue
    const x = px(gx, gy); const y = py(gx, gy)
    g.fillStyle([0xe8e2d2, 0x4a90c2, 0xe0483a, 0x7ab86a][Math.floor(rand() * 4)] ?? 0xe8e2d2, 0.7)
    g.fillEllipse(x, y, 5 + rand() * 5, 2.6)
  }
  // embankment railing both banks: posts + double rail, some bent/missing
  for (const gy of [22.72, 27.02]) {
    for (let gx = GX0; gx < GX1; gx += 1.15) {
      if (nearJunction(gx, V_ROADS, 0.3)) continue
      if (!inBounds(bounds, px(gx, gy), py(gx, gy), 90)) continue
      const r = rng(Math.round((gx + 60) * 37 + gy * 91))
      if (r() > 0.93) continue // missing post
      const lean = (r() - 0.5) * 5
      g.lineStyle(3, night ? 0x5a646c : 0x7a848c)
      g.lineBetween(px(gx, gy), py(gx, gy, 0), px(gx, gy) + lean, py(gx, gy, 30))
    }
    for (const z of [30, 17]) {
      g.lineStyle(z === 30 ? 3.4 : 2.4, night ? 0x6a747c : 0x8a949c)
      g.lineBetween(px(GX0, gy), py(GX0, gy, z), px(GX1, gy), py(GX1, gy, z))
    }
  }
  // concrete stairs down to the water + a moored perahu or two
  for (const sx of [-14, 6, 30, 52]) {
    if (!inBounds(bounds, px(sx, 24), py(sx, 24), 200)) continue
    for (let i = 0; i < 4; i++) {
      slab(g, sx, 22.75 + i * 0.22, sx + 1.5, 22.97 + i * 0.22, 8 - i * 2.2, night ? 0x7a7466 : 0xcac0aa)
    }
  }
  for (const [bx, by, col] of [[-20, 25.6, 0x2e7a6a], [24, 24.2, 0xa8542e], [58, 25.8, 0x3a6a8a]] as const) {
    if (!inBounds(bounds, px(bx, by), py(bx, by), 200)) continue
    poly(g, [[px(bx, by), py(bx, by, 7)], [px(bx + 2.6, by), py(bx + 2.6, by, 7)],
      [px(bx + 2.25, by + 0.55), py(bx + 2.25, by + 0.55, 1)], [px(bx + 0.35, by + 0.55), py(bx + 0.35, by + 0.55, 1)]],
      shade(col, night ? 0.8 : 1))
    poly(g, [[px(bx + 0.35, by + 0.55), py(bx + 0.35, by + 0.55, 1)], [px(bx + 2.25, by + 0.55), py(bx + 2.25, by + 0.55, 1)],
      [px(bx + 2.05, by + 0.55), py(bx + 2.05, by + 0.55, -3)], [px(bx + 0.55, by + 0.55), py(bx + 0.55, by + 0.55, -3)]],
      shade(col, night ? 0.55 : 0.72))
    box(g, bx + 1.05, by + 0.12, bx + 1.65, by + 0.48, 6, 20, shade(0xd8c8a8, night ? 0.8 : 1))
  }
  // bridges: deck only over embankment+river now (roads meet at grade)
  for (const v of V_ROADS) {
    slab(g, v.a0 - 0.3, 22.3, v.a1 + 0.3, 27.5, 6, 0x9aa2a8)
    slab(g, v.a0, 22.3, v.a1, 27.5, 8, asphalt)
    for (const gx of [v.a0 - 0.25, v.a1 + 0.11]) {
      for (let gy = 22.5; gy < 27.4; gy += 0.8) {
        if (!inBounds(bounds, px(gx, gy), py(gx, gy), 90)) continue
        box(g, gx, gy, gx + 0.14, gy + 0.14, 6, 34, 0xf0a81c)
      }
      poly(g, [[px(gx + 0.07, 22.5), py(gx + 0.07, 22.5, 36)], [px(gx + 0.07, 27.4), py(gx + 0.07, 27.4, 36)],
        [px(gx + 0.07, 27.4), py(gx + 0.07, 27.4, 30)], [px(gx + 0.07, 22.5), py(gx + 0.07, 22.5, 30)]], 0xc98a1e)
    }
  }
  // pasar raya + pasar seberang
  if (inBounds(bounds, px(-6.5, 16.5), py(-6.5, 16.5), 420)) drawPasar(g, -7.2, 15.2, 4)
  if (inBounds(bounds, px(30, 35.5), py(30, 35.5), 420)) drawPasar(g, 27.5, 34.2, 3)
  // kavling plots + DIJUAL signs
  const labels: CityLabel[] = []
  for (const k of KAVLING) {
    slab(g, k.x0, k.y0, k.x1, k.y1, 1.1, night ? 0x3a6a3e : 0x8fd45e)
    const signGx = k.signGx ?? (k.x0 + k.x1) / 2
    const { sx, sy } = inBounds(bounds, px(signGx, k.y1), py(signGx, k.y1), 220)
      ? drawKavlingSign(g, k)
      : { sx: px(signGx, k.y1), sy: py(signGx, k.y1) }
    if (k.sign === false) continue
    const depth = k.y0 >= 14.6 ? LABEL_FRONT : LABEL_BEHIND
    labels.push({ x: sx, y: sy - 108, text: 'DIJUAL', bg: '#F0A81C', fg: '#231A16', size: '15px', depth })
    labels.push({ x: sx, y: sy - 88, text: k.name, bg: '#F0A81C', fg: '#231A16', size: '10px', depth })
    labels.push({ x: sx, y: sy - 69, text: k.price, bg: '#F0A81C', fg: '#231A16', size: '10px', depth })
  }
  // buildings back-to-front
  const sorted = [...BUILDINGS].sort((a, b) => (a.x0 + a.y0) - (b.x0 + b.y0))
  for (const b of sorted) {
    const sideId = sidePlotOf(b)
    const sideSt = sideId ? sideStatus(sidePlots, sideId) : null
    if (sideSt === 'open') {
      // bought: building replaced by the resto's outdoor terrace
      if (inBounds(bounds, px((b.x0 + b.x1) / 2, 2.9), py((b.x0 + b.x1) / 2, 2.9), 460)) drawTerrace(g, sideId!, night)
      const def = TYCOON.sidePlots[sideId!]
      labels.push({ x: px((b.x0 + b.x1) / 2, b.y1), y: py((b.x0 + b.x1) / 2, b.y1, 128),
        text: `TERAS ${sideId === 'rumahUni' ? 'BARAT' : 'TIMUR'} · +${def.capacity} MEJA LUAR`, bg: '#A8261D', size: '11px', depth: LABEL_FRONT })
      continue
    }
    if (buildingInBounds(bounds, b)) {
      drawBuilding(g, b, night)
      if (sideSt === 'building') drawScaffold(g, b, night)
    }
    if (b.label) {
      labels.push({
        x: px((b.x0 + b.x1) / 2, b.y1) + (b.labelDx ?? 0),
        y: py((b.x0 + b.x1) / 2, b.y1, b.h + (b.kind === 'gonjong' ? 150 : b.kind === 'dome' || b.kind === 'musholla' ? 118 : b.kind === 'flat' || b.kind === 'ruko' ? 82 : 66)) + (b.labelDy ?? 0),
        text: b.label, bg: b.labelBg ?? '#231A16', size: '12px',
        depth: LABEL_FRONT,
      })
      if (sideId && sideSt) {
        const def = TYCOON.sidePlots[sideId]
        labels.push({
          x: px((b.x0 + b.x1) / 2, b.y1),
          y: py((b.x0 + b.x1) / 2, b.y1, b.h + 40) + (b.labelDy ?? 0),
          text: sideSt === 'building' ? 'RENOVASI · JADI TERAS RESTO' : `DIJUAL Rp${Math.round(def.cost / 1e6)}jt · Lv ${def.minLevel} · klik`,
          bg: sideSt === 'building' ? '#231A16' : '#F0A81C', fg: sideSt === 'building' ? '#F0A81C' : '#231A16',
          size: '10px', depth: LABEL_FRONT,
        })
      }
    }
  }
  // broken branch buildings (buyable -> renovate -> cabang resto)
  let openCount = 0
  for (const p of BRANCH_PLOTS) {
    const status = branchStatus(branches, p.id)
    if (status === 'open') openCount += 1
    slab(g, p.x0 - 0.35, p.y0 - 0.35, p.x1 + 0.35, p.y1 + 0.6, 1.05, night ? 0x6e675a : 0xbfb096)
    if (buildingInBounds(bounds, { ...p, wall: 0, roof: 0 })) drawBranchPlot(g, p, status, night)
    labels.push(...branchLabels(p, status, openCount))
  }
  // gang alleys flanking the resto: paved cut + selokan drain + steps,
  // low detail only so the gaps read as clear separation, not clutter
  for (const [gx, gw] of [[0.69, 0.62], [8.3, 2.5]] as const) {
    slab(g, gx, 0.9, gx + gw, 5.05, 1.12, night ? 0x6e675a : 0xa89a82)
    slab(g, gx + gw - 0.18, 0.9, gx + gw - 0.04, 5.05, 1.2, night ? 0x27312c : 0x44544a, 0.9)
    for (let gy = 1.5; gy < 5; gy += 1.5) {
      slab(g, gx + 0.04, gy, gx + Math.min(0.42, gw - 0.2), gy + 0.34, 2.4, night ? 0x7a7264 : 0xbfb096)
    }
  }
  // yellow genset/kontainer box, shrunk and tucked against KOS PUTRA's
  // front-east corner (was 9.5..12.1 bridging the resto-to-kos gap)
  if (sideStatus(sidePlots, 'kosPutra') !== 'open') box(g, 12.2, 4.55, 13.65, 5.1, 0, 28, 0xe5a823)
  // Indonesian street props (baked with the city)
  const props: { x: number; y: number; draw: () => void }[] = []
  const prop = (gx: number, gy: number, draw: () => void) => props.push({ x: px(gx, gy), y: py(gx, gy), draw })
  prop(-22.1, 15.2, () => gapura(g, -25.3, -18.9, 15.2))
  prop(17.5, 29.2, () => gapura(g, 14.3, 20.7, 29.2))
  prop(-16.5, 13.6, () => tugu(g, -16.5, 13.6))
  prop(-5, 13.55, () => warungTenda(g, -5, 12.55, 0xa8261d))
  prop(28, 13.55, () => warungTenda(g, 28, 12.55, 0x2e7a6a))
  prop(-30, 28.4, () => warungTenda(g, -30, 27.15, 0xe5a823))
  prop(6, 28.4, () => warungTenda(g, 6, 27.15, 0xa8261d))
  prop(38, 28.4, () => warungTenda(g, 38, 27.15, 0x4f7a35))
  prop(-13.5, 5.6, () => gerobak(g, -13.5, 5.15, 0xe5a823))
  prop(24.5, 5.6, () => gerobak(g, 24.5, 5.15, 0xa8261d))
  prop(-2, 28.1, () => gerobak(g, -2, 27.3, 0x2e7a6a))
  prop(44, 13.6, () => gerobak(g, 44, 13.1, 0xe5a823))
  prop(-16.8, 27.7, () => becak(g, -16.8, 27.7))
  prop(11.8, 27.7, () => becak(g, 11.8, 27.7))
  prop(-27.8, 13.7, () => becak(g, -27.8, 13.7))
  prop(-18.2, 4.9, () => posRonda(g, -18.2, 3.6))
  prop(33.8, 28.5, () => posRonda(g, 33.8, 27.2))
  prop(-12.5, 38.9, () => posRonda(g, -12.5, 37.8))
  prop(-16, 19.9, () => warungTenda(g, -16, 18.55, 0x2e7a6a))
  prop(10, 19.9, () => gerobak(g, 10, 18.9, 0xa8261d))
  prop(48, 19.9, () => warungTenda(g, 48, 18.55, 0xe5a823))
  prop(-38, 28.4, () => gerobak(g, -38, 27.3, 0xa8261d))
  prop(20, 28.4, () => warungTenda(g, 20, 27.15, 0x2e7a6a))
  prop(-8, 5.3, () => spanduk(g, -10.5, -5.5, 5.3, 0xa8261d))
  prop(2, 19.2, () => spanduk(g, -0.5, 4.5, 19.2, 0xe5a823))
  prop(-30, 13.5, () => spanduk(g, -32.5, -27.5, 13.5, 0x2e7a6a))
  prop(27, 5.3, () => spanduk(g, 24.5, 29.5, 5.3, 0x0e7c6b))
  prop(-22.1, -16.6, () => spanduk(g, -24.5, -19.7, -16.6, 0xe5a823))
  // ojek pangkalan: parked bikes row + sign pole near resto corner
  prop(-3.4, 13.8, () => {
    for (let i = 0; i < 3; i++) bike(g, -5.9 + i * 1.65, 13.85, 1, [0x3d4450, 0x9e4a3a, 0x2e6a62][i] ?? 0x3d4450, night, true)
    const x = px(-1.6, 13.7); const y = py(-1.6, 13.7)
    g.lineStyle(3, 0x6a5238); g.lineBetween(x, y, x, y - 78)
    g.fillStyle(0x0e7c6b); g.fillRoundedRect(x - 26, y - 104, 52, 28, 5)
    g.fillStyle(0xf6ebd3); g.fillRect(x - 18, y - 96, 36, 6); g.fillRect(x - 12, y - 86, 24, 5)
  })
  props.sort((a, b) => a.y - b.y)
  // Margin was 340 world units: a 320-unit chunk drew props from up to
  // a chunk away, so every chunk re-emitted its neighbours' trees and
  // the cost barely fell when chunks got smaller. Prop art is at most
  // ~120 units tall, so a small margin covers what can actually reach
  // into this chunk.
  for (const p of props) if (inBounds(bounds, p.x, p.y, 140)) p.draw()
  // trees: tropical mix, avoid roads/river/buildings/resto
  const treeSpots: [number, number, number][] = []
  for (let i = 0; i < 900; i++) {
    const gx = -52 + rand() * 130; const gy = -46 + rand() * 116
    if (H_ROADS.some((r) => gy > r.a0 - 2.1 && gy < r.a1 + 2.1)) continue
    if (V_ROADS.some((r) => gx > r.a0 - 2.1 && gx < r.a1 + 2.1)) continue
    if (gx > -0.3 && gx < 10.3 && gy > 0 && gy < 6.2) continue // resto + gang alleys
    if (gy > 17.8 && gy < 28.8) continue
    if (BUILDINGS.some((b) => gx > b.x0 - 0.7 && gx < b.x1 + 0.7 && gy > b.y0 - 0.7 && gy < b.y1 + 0.7)) continue
    if (BRANCH_PLOTS.some((b) => gx > b.x0 - 0.8 && gx < b.x1 + 0.8 && gy > b.y0 - 0.8 && gy < b.y1 + 0.9)) continue
    if (gx > -11 && gx < -3 && gy > 14.6 && gy < 18.4) continue
    if (gx > 36.2 && gx < 44.3 && gy > -4.8 && gy < -1.2) continue
    treeSpots.push([gx, gy, rand()])
  }
  // promenade palms in a row
  for (let gx = -51; gx < 77; gx += 3.4) {
    if (nearJunction(gx, V_ROADS, 1.6)) continue
    treeSpots.push([gx, 27.35, 0.1])
    treeSpots.push([gx + 1.7, 19.35, 0.2])
  }
  treeSpots.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]))
  for (const [gx, gy, kind] of treeSpots) {
    if (!inBounds(bounds, px(gx, gy), py(gx, gy), 130)) continue
    const lod = detail ? 1 : 0
    if (kind < 0.34) palm(g, gx, gy, 0.9 + kind, 1, lod)
    else if (kind < 0.52) banana(g, gx, gy, 0.95, 1, lod)
    else tree(g, gx, gy, 0.85 + kind * 0.45, lod)
  }
  // flanking street trees on the sidewalk in front of the gang mouths,
  // clear of the resto platform/roof corners (were 1.3,5.1 / 8.85,4.85,
  // canopies overlapping both neighbours and the resto)
  tree(g, 0.9, 6.1, 0.85); tree(g, 9.7, 6.15, 0.85)
  // Street lamps along every road. Heads are collected and drawn
  // after the dawn/night overlay below: the old single r62 circle at
  // 15% alpha, darkened by the night overlay, read as huge grey
  // smoke bubbles over roofs and roads. A small warm gradient
  // (r30/21/13, alpha 0.05/0.07/0.10) reads as light instead.
  const lampHeads: [number, number][] = []
  const lamp = (gx: number, gy: number) => {
    if (!inBounds(bounds, px(gx, gy), py(gx, gy), 120)) return
    const x = px(gx, gy); const y = py(gx, gy)
    g.fillStyle(0x3a3f4a); g.fillRect(x - 2, y - 92, 4, 92)
    lampHeads.push([x, y - 96])
  }
  for (const r of H_ROADS) for (let gx = -51; gx <= 77; gx += 4.2) {
    if (nearJunction(gx, V_ROADS, 0.4)) continue
    lamp(gx, r.a0 - 0.4); lamp(gx + 2.1, r.a1 + 0.4)
  }
  for (const r of V_ROADS) for (let gy = -45; gy <= 69; gy += 4.8) {
    if (nearJunction(gy, H_ROADS, 0.4)) continue
    lamp(r.a0 - 0.4, gy)
  }
  for (let gx = -51; gx <= 77; gx += 4.6) {
    if (nearJunction(gx, V_ROADS, 0.4)) continue
    lamp(gx, 27.25)
    lamp(gx + 2.3, 19.45)
  }
  // power poles + kabel semrawut (messy sagging cables, Indonesian street)
  const cableRun = (points: [number, number][]) => {
    let prev: [number, number] | null = null
    for (const [gx, gy] of points) {
      const x = px(gx, gy); const y = py(gx, gy)
      // Poles are ~132 units tall plus cables sagging between them;
      // 420 pulled in poles from two chunks away.
      if (inBounds(bounds, x, y, 170)) {
        const lean = Math.sin(gx * 12.9898 + gy * 78.233) * 7 // poles lean, never perfectly vertical
        g.lineStyle(6, 0x6a5238); g.lineBetween(x, y, x + lean, y - 132)
        g.fillStyle(0x6a5238); g.fillRect(x + lean - 26, y - 128, 52, 5); g.fillRect(x + lean - 20, y - 116, 40, 4)
        g.fillStyle(0x4a5058); g.fillRect(x + lean + 8, y - 112, 15, 20) // trafo box
        // cable tangle ball at the crossarm
        g.lineStyle(1.6, 0x231a16, 0.6)
        for (let i = 0; i < 3; i++) g.strokeEllipse(x + lean + (i - 1) * 9, y - 121 + (i % 2) * 5, 17, 9)
      }
      if (prev && inBounds(bounds, (prev[0] + x) / 2, (prev[1] + y) / 2, 460)) {
        for (const [off, sag, alpha] of [[-26, 17, 0.55], [0, 23, 0.45], [26, 15, 0.55], [-14, 29, 0.35], [13, 34, 0.3], [-20, 11, 0.4]] as const) {
          g.lineStyle(1.8, 0x231a16, alpha)
          g.beginPath()
          for (let sIdx = 0; sIdx <= 8; sIdx++) {
            const t = sIdx / 8
            const cx = prev[0] + off + (x + off - (prev[0] + off)) * t
            const cy = prev[1] - 126 + (y - 126 - (prev[1] - 126)) * t + Math.sin(t * Math.PI) * sag
            if (sIdx === 0) g.moveTo(cx, cy); else g.lineTo(cx, cy)
          }
          g.strokePath()
        }
      }
      prev = [x, y]
    }
  }
  const mainPoles: [number, number][] = []
  for (let gx = -51; gx <= 77; gx += 5) if (!nearJunction(gx, V_ROADS, -0.5)) mainPoles.push([gx, 5.35])
  cableRun(mainPoles)
  const westPoles: [number, number][] = []
  for (let gy = -29; gy <= 51; gy += 5.4) if (!nearJunction(gy, H_ROADS, -0.5)) westPoles.push([-18.2, gy])
  cableRun(westPoles)
  const southPoles: [number, number][] = []
  for (let gx = -33; gx <= 56; gx += 5.6) if (!nearJunction(gx, V_ROADS, -0.5)) southPoles.push([gx, 38.9])
  cableRun(southPoles)
  const riverPoles: [number, number][] = []
  for (let gx = -51; gx <= 77; gx += 5.2) if (!nearJunction(gx, V_ROADS, -0.5)) riverPoles.push([gx, 19.05])
  cableRun(riverPoles)
  const crossPoles: [number, number][] = []
  for (let gy = -29; gy <= 51; gy += 5.4) if (!nearJunction(gy, H_ROADS, -0.5) && !(gy > 17 && gy < 29)) crossPoles.push([13.9, gy])
  cableRun(crossPoles)
  // parked vehicles (main bays from traffic.ts + ring-road bays)
  for (const parked of PARKED_CARS) {
    if (!inBounds(bounds, px(parked.gx, parked.gy), py(parked.gx, parked.gy), 180)) continue
    car(g, parked.gx, parked.gy, parked.dir, parked.color, night)
  }
  const ringParked: { gx: number; gy: number; color: number; dir: 1 | -1 }[] = [
    { gx: -30, gy: -22.45, color: 0xc9ced4, dir: 1 }, { gx: -8, gy: -22.45, color: 0x94586a, dir: 1 },
    { gx: 30, gy: -18.15, color: 0x4a6a82, dir: -1 }, { gx: 46, gy: -22.45, color: 0x6a7a4a, dir: 1 },
    { gx: -12, gy: 40.55, color: 0xb89a4a, dir: 1 }, { gx: 34, gy: 44.85, color: 0x4a7a72, dir: -1 },
    { gx: 48, gy: 40.55, color: 0x9e4a3a, dir: 1 },
  ]
  for (const parked of ringParked) {
    if (!inBounds(bounds, px(parked.gx, parked.gy), py(parked.gx, parked.gy), 180)) continue
    car(g, parked.gx, parked.gy, parked.dir, parked.color, night)
  }
  // City-wide zoom: disorder clutter is sub-pixel, skip its bake cost.
  if (detail) drawDisorder(g, night, bounds)
  // warm hazy grade like the reference photos (terracotta roofs, golden light)
  if (phase === 'day') { g.fillStyle(0xf6b86a, 0.055); g.fillRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h) }
  if (phase === 'dawn') { g.fillStyle(0xf6a85a, 0.16); g.fillRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h) }
  if (night) { g.fillStyle(0x141c3a, 0.16); g.fillRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h) }
  for (const [x, y] of lampHeads) {
    if (night) {
      g.fillStyle(0xffb85a, 0.05); g.fillCircle(x, y, 30)
      g.fillStyle(0xffc46b, 0.07); g.fillCircle(x, y, 21)
      g.fillStyle(0xffd98a, 0.1); g.fillCircle(x, y, 13)
      g.fillStyle(0xffe9b0)
    } else g.fillStyle(0xd8cfc0)
    g.fillCircle(x, y, 6.5)
  }
  labels.push(
    { x: px(21.6, 13.9), y: py(21.6, 13.9, 10), text: 'PEREMPATAN', bg: '#231A16', fg: '#F6EBD3', size: '13px', depth: LABEL_FRONT },
    { x: px(-18.2, 13.9), y: py(-18.2, 13.9, 10), text: 'PEREMPATAN BARAT', bg: '#231A16', fg: '#F6EBD3', size: '12px', depth: LABEL_FRONT },
    { x: px(-8, 9.65), y: py(-8, 9.65, 8), text: 'JALAN RAYA', bg: '#3d434b', size: '12px', depth: LABEL_FRONT },
    { x: px(28, 9.65), y: py(28, 9.65, 8), text: 'JALAN RAYA', bg: '#3d434b', size: '12px', depth: LABEL_FRONT },
    { x: px(48, 9.65), y: py(48, 9.65, 8), text: 'JALAN RAYA', bg: '#3d434b', size: '12px', depth: LABEL_FRONT },
    { x: px(-22.1, -10), y: py(-22.1, -10, 8), text: 'JALAN MERDEKA', bg: '#3d434b', size: '12px', depth: LABEL_FRONT },
    { x: px(2, -20.3), y: py(2, -20.3, 8), text: 'JALAN UTARA', bg: '#3d434b', size: '12px', depth: LABEL_FRONT },
    { x: px(6, 42.7), y: py(6, 42.7, 8), text: 'JALAN SELATAN', bg: '#3d434b', size: '12px', depth: LABEL_FRONT },
    { x: px(-8, 21.2), y: py(-8, 21.2, 8), text: 'JALAN TEPI SUNGAI', bg: '#3d434b', size: '12px', depth: LABEL_FRONT },
    { x: px(42, 21.2), y: py(42, 21.2, 8), text: 'JALAN TEPI SUNGAI', bg: '#3d434b', size: '12px', depth: LABEL_FRONT },
    { x: px(-5.2, 17.6), y: py(-5.2, 17.6, 92), text: 'PASAR RAYA', bg: '#4F7A35', size: '14px', depth: LABEL_FRONT },
    { x: px(30, 35.9), y: py(30, 35.9, 86), text: 'PASAR SEBERANG', bg: '#4F7A35', size: '13px', depth: LABEL_FRONT },
    { x: px(-17, 24.9), y: py(-17, 24.9, 6), text: 'TEPI SUNGAI', bg: '#2E7AB8', size: '13px', depth: LABEL_FRONT },
    { x: px(33.5, 24.9), y: py(33.5, 24.9, 6), text: 'TEPI SUNGAI', bg: '#2E7AB8', size: '13px', depth: LABEL_FRONT },
    { x: px(17.5, 24.9), y: py(17.5, 24.9, 54), text: 'JEMBATAN', bg: '#B85C2E', size: '12px', depth: LABEL_FRONT },
    { x: px(-22.1, 24.9), y: py(-22.1, 24.9, 54), text: 'JEMBATAN BARAT', bg: '#B85C2E', size: '12px', depth: LABEL_FRONT },
    // Taman labels sit on their slabs at ground depth so the rows south
    // of them occlude correctly. (No LAPANGAN labels: both lapangan
    // slabs are occluded by the building row south of them, so every
    // label spot landed on a roof or facade — verified in screenshots.)
    { x: px(23.2, -3.9), y: py(23.2, -3.9, 6), text: 'TAMAN BLOK B', bg: '#4F7A35', size: '11px', depth: LABEL_BEHIND },
    { x: px(-28.85, -3), y: py(-28.85, -3, 6), text: 'TAMAN BLOK D', bg: '#4F7A35', size: '11px', depth: LABEL_BEHIND },
    { x: px(-13, 11.6), y: py(-13, 11.6, 6), text: 'BLOK A', bg: '#B85C2E', size: '13px', depth: LABEL_FRONT },
    { x: px(25.5, 11.6), y: py(25.5, 11.6, 6), text: 'BLOK B', bg: '#B85C2E', size: '13px', depth: LABEL_FRONT },
    { x: px(39, 11.6), y: py(39, 11.6, 6), text: 'BLOK C', bg: '#B85C2E', size: '13px', depth: LABEL_FRONT },
    { x: px(-26, 11.6), y: py(-26, 11.6, 6), text: 'BLOK D', bg: '#B85C2E', size: '13px', depth: LABEL_FRONT },
    // KAMPUNG SEBERANG on the pavement south of the kampung row (was on a roof);
    // PERUMAHAN on the south-road asphalt north of the perumahan row (was on a roof)
    { x: px(-2, 38.9), y: py(-2, 38.9, 8), text: 'KAMPUNG SEBERANG', bg: '#5d7a4a', size: '12px', depth: LABEL_FRONT },
    { x: px(-8, 43.8), y: py(-8, 43.8, 6), text: 'PERUMAHAN', bg: '#5d7a4a', size: '12px', depth: LABEL_FRONT },
    { x: px(-47, 11.6), y: py(-47, 11.6, 6), text: 'KAMPUNG BARAT', bg: '#5d7a4a', size: '12px', depth: LABEL_FRONT },
    { x: px(69, 11.6), y: py(69, 11.6, 6), text: 'KAWASAN GUDANG', bg: '#6a5a42', size: '12px', depth: LABEL_FRONT },
    { x: px(66.4, -6.7), y: py(66.4, -6.7, 6), text: 'TAMAN KOTA', bg: '#4F7A35', size: '11px', depth: LABEL_BEHIND },
    { x: px(8, -36.8), y: py(8, -36.8, 6), text: 'JALAN KOLEKTOR UTARA', bg: '#3d434b', size: '11px', depth: LABEL_FRONT },
    { x: px(-8, 61.3), y: py(-8, 61.3, 6), text: 'PERUMAHAN SELATAN', bg: '#5d7a4a', size: '12px', depth: LABEL_FRONT },
    { x: px(-3.1, 13.2), y: py(-3.1, 13.2, 118), text: 'OJEK PANGKALAN', bg: '#0E7C6B', size: '11px', depth: LABEL_FRONT },
  )
  return labels
}

/**
 * Foreground occluders, baked in chunks above street life. Two layers:
 * 'mid' buildings stand in front of north/west ring traffic; 'front'
 * buildings (south row, east column, kampung) stand in front of
 * main/cross/south traffic. Tint matches the baked dawn/night overlay.
 */
export function drawForegroundOccluders(
  g: Phaser.GameObjects.Graphics, phase: 'day' | 'dawn' | 'night',
  which: 'mid' | 'front' | 'east' = 'front', bounds?: Bounds, branches?: BranchStatusMap,
  sidePlots?: SidePlotStatusMap,
): void {
  const night = phase === 'night'
  const tint = night ? 0.84 : phase === 'dawn' ? 0.9 : 1
  const items: { depth: number; draw: () => void }[] = []
  BUILDINGS.forEach((b) => {
    if (which === 'east' ? !isEastNeighbour(b)
      : which === 'front' ? !isFrontBuilding(b) : !isMidBuilding(b)) return
    if (!buildingInBounds(bounds, b)) return
    const sideId = sidePlotOf(b)
    const sideSt = sideId ? sideStatus(sidePlots, sideId) : null
    if (sideSt === 'open') return // terrace lives in the city layer
    items.push({ depth: b.x0 + b.y0, draw: () => {
      drawBuilding(g, b, night, tint)
      if (sideSt === 'building') drawScaffold(g, b, night)
    } })
  })
  for (const p of BRANCH_PLOTS) {
    if (which === 'east') continue
    if (which === 'front' ? !isFrontPlot(p) : isFrontPlot(p)) continue
    if (!buildingInBounds(bounds, { ...p, wall: 0, roof: 0 })) continue
    const status = branchStatus(branches, p.id)
    items.push({ depth: p.x0 + p.y0, draw: () => drawBranchPlot(g, p, status, night, tint) })
  }
  if (which === 'front') {
    if (inBounds(bounds, px(-6.5, 16.5), py(-6.5, 16.5), 420)) {
      items.push({ depth: -7.2 + 15.2, draw: () => drawPasar(g, -10.2, 15.2, 4, tint) })
    }
    if (inBounds(bounds, px(30, 35.5), py(30, 35.5), 420)) {
      items.push({ depth: 27.5 + 34.2, draw: () => drawPasar(g, 27.5, 34.2, 3, tint) })
    }
    for (const k of KAVLING) {
      if (k.y0 < 14.6) continue
      const signGx = k.signGx ?? (k.x0 + k.x1) / 2
      if (!inBounds(bounds, px(signGx, k.y1), py(signGx, k.y1), 220)) continue
      items.push({ depth: k.x0 + k.y0, draw: () => drawKavlingSign(g, k, tint) })
    }
  }
  items.sort((a, b) => a.depth - b.depth)
  for (const item of items) item.draw()
}

export const BUILDING_COUNT = BUILDINGS.length
