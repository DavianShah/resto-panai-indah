import Phaser from 'phaser'
import { box, poly, px, py, shade, slab, tree } from './iso'
import { drawGonjongRoof } from './building-art'
import type { BranchId } from '../data/balance'

type G = Phaser.GameObjects.Graphics
export type BranchStatus = 'broken' | 'building' | 'open'
export interface BranchPlot {
  id: BranchId; x0: number; y0: number; x1: number; y1: number; h: number
}

/**
 * The 5 dilapidated buildings scattered in the city that the player can
 * buy and renovate into branch restos (Tanaka's request). Plots reuse
 * former DIJUAL kavling land so nothing overlaps roads/buildings.
 * Broken: cracked faded walls, partly collapsed genteng roof with seng
 * + tarpaulin patches, boarded windows, overgrowth, rubble, DIJUAL sign.
 * Building: scaffolding + tarp + material piles.
 * Open: cream walls, glass shopfront, mini gonjong roof, red sign board,
 * awning, outdoor tables — a little sibling of the main resto.
 */
// Spread a few blocks apart across distant districts, never clustered:
// kampung barat (pasar), tepi sungai, kampung seberang, blok C, blok D.
export const BRANCH_PLOTS: BranchPlot[] = [
  { id: 'pasar', x0: -33, y0: 14.6, x1: -29.5, y1: 18, h: 104 },
  { id: 'tepi-sungai', x0: -10.5, y0: 14.6, x1: -7.6, y1: 18, h: 96 },
  { id: 'seberang', x0: 8, y0: 33.6, x1: 12, y1: 37.6, h: 92 },
  { id: 'blok-b', x0: 44.3, y0: 14.6, x1: 47.8, y1: 18, h: 108 },
  { id: 'blok-d', x0: 64, y0: 47.6, x1: 68, y1: 51.6, h: 100 },
]

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
}
/** Point on south face (u=gx) or east face (u=gy). */
function pt(p: BranchPlot, face: 's' | 'e', u: number, z: number): [number, number] {
  return face === 's' ? [px(u, p.y1), py(u, p.y1, z)] : [px(p.x1, u), py(p.x1, u, z)]
}
function quad(g: G, p: BranchPlot, face: 's' | 'e', u0: number, u1: number, z0: number, z1: number, color: number, alpha = 1): void {
  poly(g, [pt(p, face, u0, z1), pt(p, face, u1, z1), pt(p, face, u1, z0), pt(p, face, u0, z0)], color, alpha)
}

function signBoard(g: G, p: BranchPlot, tint: number, board: number, border: number): { sx: number; sy: number } {
  const cx = (p.x0 + p.x1) / 2
  const sx = px(cx, p.y1 + 0.35); const sy = py(cx, p.y1 + 0.35)
  g.fillStyle(shade(0x6a4a2e, tint))
  g.fillRect(sx - 44, sy - 54, 6, 54); g.fillRect(sx + 38, sy - 54, 6, 54)
  g.fillStyle(shade(board, tint)); g.fillRoundedRect(sx - 64, sy - 118, 128, 64, 6)
  g.lineStyle(3, shade(border, tint)); g.strokeRoundedRect(sx - 64, sy - 118, 128, 64, 6)
  return { sx, sy }
}

function brokenRoof(g: G, p: BranchPlot, rand: () => number, tint: number): void {
  const cy = (p.y0 + p.y1) / 2
  const ridgeZ = p.h + 30
  const roof = 0x8a5a42
  const eaveS: [[number, number], [number, number]] = [
    [px(p.x0 - 0.15, p.y1 + 0.15), py(p.x0 - 0.15, p.y1 + 0.15, p.h)],
    [px(p.x1 + 0.15, p.y1 + 0.15), py(p.x1 + 0.15, p.y1 + 0.15, p.h)],
  ]
  const ridge: [[number, number], [number, number]] = [
    [px(p.x0 + 0.4, cy), py(p.x0 + 0.4, cy, ridgeZ)],
    [px(p.x1 - 0.4, cy), py(p.x1 - 0.4, cy, ridgeZ - 14)], // sagging ridge
  ]
  const eaveN: [[number, number], [number, number]] = [
    [px(p.x0 - 0.15, p.y0 - 0.15), py(p.x0 - 0.15, p.y0 - 0.15, p.h)],
    [px(p.x1 + 0.15, p.y0 - 0.15), py(p.x1 + 0.15, p.y0 - 0.15, p.h)],
  ]
  poly(g, [eaveN[0], eaveN[1], ridge[1], ridge[0]], shade(roof, 1.02 * tint))
  poly(g, [[px(p.x1 + 0.15, p.y0 - 0.15), py(p.x1 + 0.15, p.y0 - 0.15, p.h)], eaveS[1], ridge[1]], shade(roof, 0.6 * tint))
  poly(g, [eaveS[0], eaveS[1], ridge[1], ridge[0]], shade(roof, 0.84 * tint))
  // tile rows, some missing
  for (let r = 1; r < 6; r++) {
    const t = r / 6
    g.lineStyle(1.6, shade(roof, 0.66 * tint), 0.7)
    g.lineBetween(
      eaveS[0][0] + (ridge[0][0] - eaveS[0][0]) * t, eaveS[0][1] + (ridge[0][1] - eaveS[0][1]) * t,
      eaveS[1][0] + (ridge[1][0] - eaveS[1][0]) * t, eaveS[1][1] + (ridge[1][1] - eaveS[1][1]) * t,
    )
  }
  // collapsed hole: dark opening with broken rafters
  const hx = px(p.x0 + (p.x1 - p.x0) * 0.62, cy + 0.55); const hy = py(p.x0 + (p.x1 - p.x0) * 0.62, cy + 0.55, p.h + 12)
  poly(g, [[hx - 34, hy + 6], [hx + 6, hy - 16], [hx + 40, hy - 2], [hx - 2, hy + 20]], shade(0x241a12, tint))
  g.lineStyle(3, shade(0x6a4a2e, tint))
  for (let i = -2; i <= 2; i++) g.lineBetween(hx + i * 13 - 8, hy + 12, hx + i * 13 + 10, hy - 12)
  // seng (corrugated) patch + blue tarpaulin patch
  const sx = px(p.x0 + (p.x1 - p.x0) * 0.24, cy + 0.7); const sy = py(p.x0 + (p.x1 - p.x0) * 0.24, cy + 0.7, p.h + 8)
  poly(g, [[sx - 30, sy + 8], [sx + 2, sy - 10], [sx + 34, sy + 2], [sx + 2, sy + 20]], shade(0x9aa4ac, tint))
  g.lineStyle(1.4, shade(0x6e7a82, tint), 0.8)
  for (let i = -3; i <= 3; i++) g.lineBetween(sx + i * 9 - 4, sy + 14, sx + i * 9 + 4, sy - 6)
  const tx = px(p.x0 + (p.x1 - p.x0) * 0.86, cy + 0.9); const ty = py(p.x0 + (p.x1 - p.x0) * 0.86, cy + 0.9, p.h + 2)
  poly(g, [[tx - 26, ty + 10], [tx + 4, ty - 8], [tx + 30, ty + 4], [tx, ty + 22]], shade(0x2e6ab8, tint), 0.92)
  // scattered missing tiles / debris on roof
  for (let i = 0; i < 22; i++) {
    const gx = p.x0 + rand() * (p.x1 - p.x0); const gy = cy + rand() * (p.y1 - cy)
    g.fillStyle(shade(rand() > 0.5 ? 0x6e4a34 : 0xa8765a, tint), 0.8)
    g.fillRect(px(gx, gy), py(gx, gy, p.h + 6 + rand() * 16), 4, 3)
  }
}

function brokenBuilding(g: G, p: BranchPlot, night: boolean, tint: number): void {
  const rand = rng(Math.round((p.x0 + 40) * 331 + (p.y0 + 40) * 197))
  const wall = 0xd8c8a8
  slab(g, p.x0 - 0.3, p.y0 - 0.3, p.x1 + 0.3, p.y1 + 0.45, 1.2, shade(0x9a8a6a, tint))
  box(g, p.x0, p.y0, p.x1, p.y1, 0, p.h, shade(wall, tint))
  // faded stains + cracks
  for (const face of ['s', 'e'] as const) {
    const u0 = face === 's' ? p.x0 : p.y0; const u1 = face === 's' ? p.x1 : p.y1
    for (let i = 0; i < 12; i++) {
      const u = u0 + rand() * (u1 - u0 - 0.3)
      quad(g, p, face, u, u + 0.14 + rand() * 0.3, 2, 14 + rand() * (p.h - 24), shade(0x8a7a5c, tint), 0.34)
    }
    for (let i = 0; i < 5; i++) {
      let u = u0 + 0.3 + rand() * (u1 - u0 - 0.6); let z = p.h - 6 - rand() * 24
      g.lineStyle(1.7, shade(0x4a3d2c, tint), 0.85)
      g.beginPath()
      let [x, y] = pt(p, face, u, z); g.moveTo(x, y)
      for (let sIdx = 0; sIdx < 5; sIdx++) {
        u += (rand() - 0.5) * 0.22; z -= 9 + rand() * 13
        ;[x, y] = pt(p, face, u, Math.max(4, z)); g.lineTo(x, y)
      }
      g.strokePath()
    }
    // boarded / broken windows
    const cols = Math.max(2, Math.floor((u1 - u0) / 0.95))
    for (let cIdx = 0; cIdx < cols; cIdx++) {
      const u = u0 + 0.32 + cIdx * ((u1 - u0 - 0.9) / Math.max(1, cols - 1 || 1))
      for (const z0 of [p.h - 42, 26]) {
        if (z0 < 18) continue
        quad(g, p, face, u, u + 0.46, z0, z0 + 28, shade(0x2c2620, tint))
        quad(g, p, face, u - 0.04, u + 0.5, z0 + 28, z0 + 32, shade(0xb8a888, tint))
        if (rand() > 0.42) { // papan kayu menyilang
          const [ax, ay] = pt(p, face, u - 0.04, z0 + 30); const [bx, by] = pt(p, face, u + 0.5, z0 - 2)
          const [cx2, cy2] = pt(p, face, u - 0.04, z0 - 2); const [dx, dy] = pt(p, face, u + 0.5, z0 + 30)
          g.lineStyle(5, shade(0x8a6a42, tint)); g.lineBetween(ax, ay, bx, by); g.lineBetween(cx2, cy2, dx, dy)
        } else { // pecahan kaca
          const [ax, ay] = pt(p, face, u + 0.06, z0 + 24)
          poly(g, [[ax, ay], [ax + 13, ay - 3], [ax + 4, ay + 12]], shade(0x7a94a4, tint), 0.85)
        }
      }
    }
  }
  // dark doorway, door hanging off
  const dcx = (p.x0 + p.x1) / 2
  quad(g, p, 's', dcx - 0.3, dcx + 0.3, 0, 52, shade(0x1e1712, tint))
  const [dx, dy] = pt(p, 's', dcx + 0.3, 50)
  poly(g, [[dx, dy], [dx + 24, dy + 12], [dx + 22, dy + 58], [dx, dy + 50]], shade(0x6e5236, tint))
  brokenRoof(g, p, rand, tint)
  // overgrowth: vines + bushes + grass tufts + rubble
  for (let i = 0; i < 16; i++) {
    const u = p.x0 + rand() * (p.x1 - p.x0)
    const [x, y] = pt(p, 's', u, 6 + rand() * 30)
    g.fillStyle(shade(rand() > 0.5 ? 0x4f7a35 : 0x5da244, tint), 0.9)
    g.fillRect(x, y, 6, 6); g.fillRect(x + 5, y - 5, 5, 5)
  }
  for (let i = 0; i < 10; i++) {
    const gx = p.x0 - 0.25 + rand() * (p.x1 - p.x0 + 0.5); const gy = p.y1 + 0.15 + rand() * 0.4
    g.fillStyle(shade(0x5da244, tint)); g.fillRect(px(gx, gy), py(gx, gy, 5 + rand() * 8), 3, 7)
    if (rand() > 0.55) {
      g.fillStyle(shade(0xa89a84, tint))
      g.fillRect(px(gx, gy), py(gx, gy, 3), 8 + rand() * 8, 5)
    }
  }
  tree(g, p.x1 + 0.45, p.y1 + 0.2, 0.9)
  void night
}

function buildingSite(g: G, p: BranchPlot, tint: number): void {
  brokenBuilding(g, p, false, tint * 1.04)
  // scaffolding on the south face + green safety net tarp
  const rand = rng(777)
  for (let gx = p.x0 + 0.2; gx <= p.x1; gx += 0.85) {
    const x = px(gx, p.y1 + 0.28); const y = py(gx, p.y1 + 0.28)
    g.lineStyle(3, shade(0x8a9298, tint)); g.lineBetween(x, y, x, y - p.h - 26)
  }
  for (const z of [34, 68, p.h + 8]) {
    g.lineStyle(2.6, shade(0x8a9298, tint))
    g.lineBetween(px(p.x0 + 0.1, p.y1 + 0.28), py(p.x0 + 0.1, p.y1 + 0.28, z),
      px(p.x1, p.y1 + 0.28), py(p.x1, p.y1 + 0.28, z))
  }
  quad(g, p, 's', p.x0 + 0.15, p.x0 + (p.x1 - p.x0) * 0.55, p.h - 34, p.h + 16, shade(0x2e7a5a, tint), 0.55)
  // material piles: cement sacks, bricks, planks
  for (let i = 0; i < 6; i++) {
    const gx = p.x0 + 0.3 + rand() * (p.x1 - p.x0 - 0.6); const gy = p.y1 + 0.55
    box(g, gx, gy, gx + 0.42, gy + 0.3, 0, 13 + (i % 3) * 8, shade(i % 2 ? 0xb8b2a4 : 0xa8542e, tint))
  }
  void rand
}

function openBranch(g: G, p: BranchPlot, night: boolean, tint: number): void {
  const rand = rng(Math.round((p.x0 + 40) * 331 + (p.y0 + 40) * 197))
  const wall = 0xf6e8cc
  slab(g, p.x0 - 0.3, p.y0 - 0.3, p.x1 + 0.3, p.y1 + 0.5, 1.2, shade(0xd8cfc0, tint))
  box(g, p.x0, p.y0, p.x1, p.y1, 0, p.h, shade(wall, tint))
  // glass shopfront with warm interior + etalase plates
  const dcx = (p.x0 + p.x1) / 2
  const gw = Math.min(1.5, (p.x1 - p.x0) / 2 - 0.25)
  quad(g, p, 's', dcx - gw, dcx + gw, 6, 58, shade(night ? 0xffc46b : 0x9fd4e0, tint))
  quad(g, p, 's', dcx - gw, dcx + gw, 6, 20, shade(0x8a5a34, tint))
  for (let i = 0; i < 7; i++) {
    const [x, y] = pt(p, 's', dcx - gw + 0.18 + i * (gw * 2 - 0.36) / 6, 40)
    g.fillStyle(shade([0xa8261d, 0xe5a823, 0x4f7a35][i % 3] ?? 0xa8261d, tint))
    g.fillEllipse(x, y, 15, 7)
  }
  g.lineStyle(3, shade(0x5a4632, tint))
  for (let i = 0; i <= 3; i++) {
    const [ax, ay] = pt(p, 's', dcx - gw + (gw * 2 * i) / 3, 58)
    const [bx, by] = pt(p, 's', dcx - gw + (gw * 2 * i) / 3, 6)
    g.lineBetween(ax, ay, bx, by)
  }
  // windows upstairs, lit at night
  for (const face of ['s', 'e'] as const) {
    const u0 = face === 's' ? p.x0 : p.y0; const u1 = face === 's' ? p.x1 : p.y1
    const cols = Math.max(2, Math.floor((u1 - u0) / 0.95))
    for (let cIdx = 0; cIdx < cols; cIdx++) {
      const u = u0 + 0.32 + cIdx * ((u1 - u0 - 0.9) / Math.max(1, cols - 1 || 1))
      quad(g, p, face, u - 0.04, u + 0.5, p.h - 44, p.h - 12, shade(0xf2ead6, tint))
      quad(g, p, face, u, u + 0.46, p.h - 42, p.h - 14,
        shade(night && rand() > 0.3 ? 0xffd98a : 0x7ab8cc, tint))
    }
  }
  // striped awning over the shopfront
  for (let i = 0; i < 8; i++) {
    const u0 = dcx - gw - 0.15 + ((gw * 2 + 0.3) * i) / 8
    const u1 = dcx - gw - 0.15 + ((gw * 2 + 0.3) * (i + 1)) / 8
    poly(g, [
      [px(u0, p.y1 + 0.02), py(u0, p.y1 + 0.02, 64)],
      [px(u1, p.y1 + 0.02), py(u1, p.y1 + 0.02, 64)],
      [px(u1, p.y1 + 0.62), py(u1, p.y1 + 0.62, 50)],
      [px(u0, p.y1 + 0.62), py(u0, p.y1 + 0.62, 50)],
    ], shade(i % 2 ? 0xf6ebd3 : 0xa8261d, tint))
  }
  // red sign board under the roof + mini gonjong on top
  quad(g, p, 's', dcx - gw - 0.1, dcx + gw + 0.1, 68, 86, shade(0xa8261d, tint))
  quad(g, p, 's', dcx - gw - 0.1, dcx + gw + 0.1, 86, 89, shade(0xf0a81c, tint))
  slab(g, p.x0 - 0.18, p.y0 - 0.18, p.x1 + 0.18, p.y1 + 0.18, p.h + 6, shade(0x4a3226, 0.75 * tint))
  drawGonjongRoof(g, p.x0 - 0.22, p.x1 + 0.22, p.y1 - Math.min(1.9, p.y1 - p.y0 - 0.4), p.y1 + 0.16,
    p.h + 8, Math.min(84, p.h * 0.72), 0x4a3226, { peaks: 3, tint })
  // outdoor tables + umbrella + potted plants (mini queue spot)
  for (const gx of [dcx - gw - 0.55, dcx + gw + 0.55]) {
    if (gx < p.x0 - 0.4 || gx > p.x1 + 0.4) continue
    const x = px(gx, p.y1 + 0.75); const y = py(gx, p.y1 + 0.75)
    g.fillStyle(0x231a16, 0.16); g.fillEllipse(x, y + 3, 34, 10)
    g.fillStyle(shade(0xf2ead6, tint)); g.fillEllipse(x, y - 16, 30, 12)
    g.lineStyle(3, shade(0x6a5238, tint)); g.lineBetween(x, y - 16, x, y)
    poly(g, [[x - 24, y - 34], [x + 24, y - 34], [x, y - 52]], shade(0xe5a823, tint))
  }
  if (night) {
    const x = px(dcx, p.y1 + 0.5); const y = py(dcx, p.y1 + 0.5, 44)
    g.fillStyle(0xffc46b, 0.1); g.fillCircle(x, y, 46)
    g.fillStyle(0xffd98a, 0.12); g.fillCircle(x, y, 28)
  }
}

/** Draw one branch plot in its current state; returns sign anchor for labels. */
export function drawBranchPlot(
  g: G, p: BranchPlot, status: BranchStatus, night: boolean, tint = 1,
): { sx: number; sy: number } {
  if (status === 'open') {
    openBranch(g, p, night, tint)
    const cx = (p.x0 + p.x1) / 2
    return { sx: px(cx, p.y1), sy: py(cx, p.y1, p.h + 96) }
  }
  if (status === 'building') {
    buildingSite(g, p, tint)
    return signBoard(g, p, tint, 0x231a16, 0xf0a81c)
  }
  brokenBuilding(g, p, night, tint)
  return signBoard(g, p, tint, 0xf0a81c, 0x231a16)
}
