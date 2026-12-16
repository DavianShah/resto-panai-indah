import Phaser from 'phaser'
import { box, poly, px, py, shade, slab } from './iso'

/**
 * Detailed isometric buildings: 2D drawing, strong 3D read.
 * Light comes from the north-west: roof top lightest, south face mid,
 * east face darkest — same shading law for every building. Detail
 * (fine low-alpha speckle, brick courses, tile rows, window
 * frames/curtains/AC/balconies, shopfront goods, roof clutter) is
 * softened from the old chunky 8-bit blocks so facades read as
 * textured, not flat vector boxes and not pixel-art sprites.
 * Deterministic per building (seeded by footprint) so the baked city
 * texture and the foreground-occluder texture match pixel for pixel.
 */
export interface BSpec {
  x0: number; y0: number; x1: number; y1: number; h: number; wall: number; roof: number
  kind?: 'hip' | 'flat' | 'shop' | 'gonjong' | 'dome' | 'ruko' | 'musholla'
  label?: string; labelBg?: string; labelDx?: number; labelDy?: number
}

type G = Phaser.GameObjects.Graphics
type Face = 's' | 'e'

function seedRand(b: BSpec): () => number {
  let s = (Math.round((b.x0 + 40) * 131 + (b.y0 + 40) * 197 + b.h * 17) * 2654435761) >>> 0
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
}

/** Screen point on a facade: u = gx on south face, gy on east face. */
function pt(b: BSpec, face: Face, u: number, z: number): [number, number] {
  return face === 's' ? [px(u, b.y1), py(u, b.y1, z)] : [px(b.x1, u), py(b.x1, u, z)]
}
function quad(g: G, b: BSpec, face: Face, u0: number, u1: number, z0: number, z1: number, color: number, alpha = 1): void {
  poly(g, [pt(b, face, u0, z1), pt(b, face, u1, z1), pt(b, face, u1, z0), pt(b, face, u0, z0)], color, alpha)
}
function faceLine(g: G, b: BSpec, face: Face, u0: number, z0: number, u1: number, z1: number, color: number, alpha = 1, w = 1.6): void {
  const [ax, ay] = pt(b, face, u0, z0); const [bx, by] = pt(b, face, u1, z1)
  g.lineStyle(w, color, alpha); g.lineBetween(ax, ay, bx, by)
}
const lerp = (a: number, c: number, t: number) => a + (c - a) * t
function lerpPt(a: [number, number], c: [number, number], t: number): [number, number] {
  return [lerp(a[0], c[0], t), lerp(a[1], c[1], t)]
}

/** Pixel speckle texture on one facade (concrete/brick noise). */
function speckle(g: G, b: BSpec, face: Face, rand: () => number, tint: number, zTop: number): void {
  const u0 = face === 's' ? b.x0 : b.y0
  const u1 = face === 's' ? b.x1 : b.y1
  const area = (u1 - u0) * zTop
  const n = Math.min(220, Math.round(area * 0.38))
  const base = face === 's' ? 0.78 : 0.62
  for (let i = 0; i < n; i++) {
    const u = u0 + 0.06 + rand() * (u1 - u0 - 0.12)
    const z = 4 + rand() * (zTop - 8)
    const [x, y] = pt(b, face, u, z)
    const f = base * (rand() > 0.5 ? 1.045 : 0.96)
    g.fillStyle(shade(b.wall, f * tint), 0.34)
    g.fillRect(x, y, rand() > 0.6 ? 2 : 1.5, 1.4)
  }
  // brick courses + panel seams
  for (let z = 12; z < zTop - 4; z += 11) {
    faceLine(g, b, face, u0 + 0.03, z, u1 - 0.03, z, shade(b.wall, base * 0.9 * tint), 0.22, 1)
  }
  for (let u = u0 + 0.85; u < u1 - 0.2; u += 0.85) {
    faceLine(g, b, face, u, 4, u, zTop - 4, shade(b.wall, base * 0.92 * tint), 0.18, 1)
  }
  // weather stains near the base
  for (let i = 0; i < 7; i++) {
    const u = u0 + rand() * (u1 - u0 - 0.3)
    quad(g, b, face, u, u + 0.16 + rand() * 0.2, 2, 10 + rand() * 26, shade(b.wall, base * 0.76 * tint), 0.22)
  }
}

interface WinOpts { balcony: boolean; laundry: boolean; ac: boolean; arch: boolean }
function windowUnit(g: G, b: BSpec, face: Face, u: number, z0: number, night: boolean,
  rand: () => number, tint: number, o: WinOpts): void {
  const w = 0.44; const hh = 27
  const z1 = z0 + hh
  const frame = shade(0xf2ead6, (face === 's' ? 0.92 : 0.74) * tint)
  quad(g, b, face, u - 0.045, u + w + 0.045, z0 - 3, z1 + 3, frame)
  const lit = night && rand() > 0.42
  const glass = lit ? [0xffd98a, 0xffc46b, 0xfff0c0][Math.floor(rand() * 3)] ?? 0xffd98a
    : night ? 0x2c3e55 : face === 's' ? 0x9fc6d4 : 0x7fa8ba
  quad(g, b, face, u, u + w, z0, z1, shade(glass, tint))
  if (o.arch) {
    const [ax, ay] = pt(b, face, u + w / 2, z1)
    g.fillStyle(shade(glass, tint)); g.fillEllipse(ax, ay, 15, 13)
    g.lineStyle(2.4, frame); g.strokeEllipse(ax, ay, 17, 15)
  }
  if (!lit && !night) { // diagonal glass reflection
    poly(g, [pt(b, face, u + 0.05, z1 - 2), pt(b, face, u + 0.2, z1 - 2),
      pt(b, face, u + 0.1, z0 + 6), pt(b, face, u + 0.02, z0 + 6)], shade(0xeaf6fa, tint), 0.75)
  }
  if (rand() > 0.45) { // curtain, one side
    const cw = 0.13 + rand() * 0.08
    const col = [0xc96a5a, 0x7a9e7e, 0xd8b46a, 0x8a7ab8][Math.floor(rand() * 4)] ?? 0xc96a5a
    const cu = rand() > 0.5 ? u : u + w - cw
    quad(g, b, face, cu, cu + cw, z0 + 1, z1 - 1, shade(col, (lit ? 1 : 0.8) * tint), lit ? 0.9 : 0.75)
    for (let i = 1; i < 4; i++) faceLine(g, b, face, cu + (cw / 4) * i, z0 + 1, cu + (cw / 4) * i, z1 - 1, shade(col, 0.7 * tint), 0.6, 1.1)
  }
  faceLine(g, b, face, u + w / 2, z0, u + w / 2, z1, frame, 0.9, 1.8)
  faceLine(g, b, face, u, z0 + hh / 2, u + w, z0 + hh / 2, frame, 0.7, 1.4)
  quad(g, b, face, u - 0.07, u + w + 0.07, z0 - 6, z0 - 3, shade(0xd8cdb2, (face === 's' ? 0.9 : 0.72) * tint)) // sill
  if (o.ac) { // outdoor AC unit under the window
    const au = u + w - 0.05
    quad(g, b, face, au, au + 0.34, z0 - 24, z0 - 8, shade(0xe4e0d2, (face === 's' ? 0.95 : 0.78) * tint))
    for (let i = 0; i < 3; i++) faceLine(g, b, face, au + 0.04, z0 - 12 - i * 4, au + 0.3, z0 - 12 - i * 4, shade(0x9aa0a4, tint), 0.8, 1.3)
    const [fx, fy] = pt(b, face, au + 0.17, z0 - 16)
    g.lineStyle(1.4, shade(0x7a8086, tint), 0.8); g.strokeCircle(fx, fy, 5)
  }
  if (o.balcony && face === 's') {
    slab(g, u - 0.14, b.y1, u + w + 0.14, b.y1 + 0.34, z0 - 7, shade(0xcfc4ae, tint))
    poly(g, [[px(u - 0.14, b.y1 + 0.34), py(u - 0.14, b.y1 + 0.34, z0 - 7)], [px(u + w + 0.14, b.y1 + 0.34), py(u + w + 0.14, b.y1 + 0.34, z0 - 7)],
      [px(u + w + 0.14, b.y1 + 0.34), py(u + w + 0.14, b.y1 + 0.34, z0 + 12)], [px(u - 0.14, b.y1 + 0.34), py(u - 0.14, b.y1 + 0.34, z0 + 12)]],
      shade(0x8a9298, tint), 0.35)
    for (let i = 0; i <= 6; i++) {
      const ru = u - 0.14 + ((w + 0.28) / 6) * i
      g.lineStyle(1.6, shade(0x5a646c, tint))
      g.lineBetween(px(ru, b.y1 + 0.34), py(ru, b.y1 + 0.34, z0 - 7), px(ru, b.y1 + 0.34), py(ru, b.y1 + 0.34, z0 + 12))
    }
    g.lineStyle(2.2, shade(0x6a747c, tint))
    g.lineBetween(px(u - 0.14, b.y1 + 0.34), py(u - 0.14, b.y1 + 0.34, z0 + 12), px(u + w + 0.14, b.y1 + 0.34), py(u + w + 0.14, b.y1 + 0.34, z0 + 12))
    if (o.laundry) { // jemuran on the railing
      const cols = [0xe0483a, 0xf2c14e, 0x4a90c2, 0xf6ebd3, 0x7ab86a]
      for (let i = 0; i < 3; i++) {
        const lx = px(u - 0.05 + i * 0.2, b.y1 + 0.36); const ly = py(u - 0.05 + i * 0.2, b.y1 + 0.36, z0 + 12)
        g.fillStyle(shade(cols[Math.floor(rand() * cols.length)] ?? 0xe0483a, tint))
        g.fillRoundedRect(lx, ly, 10, 12 + rand() * 5, 2.5)
        g.fillStyle(shade(0x231a16, tint), 0.14); g.fillRoundedRect(lx, ly + 10, 10, 3, 1.5)
      }
    }
    // potted plant on the balcony
    const [gx2, gy2] = [px(u + w + 0.02, b.y1 + 0.2), py(u + w + 0.02, b.y1 + 0.2, z0 - 7)]
    g.fillStyle(shade(0xb85c2e, tint)); g.fillRoundedRect(gx2 - 4, gy2 - 7, 8, 7, 2)
    g.fillStyle(shade(0x4f7a35, tint)); g.fillEllipse(gx2, gy2 - 11, 13, 9)
    g.fillStyle(shade(0x6fa04a, tint)); g.fillEllipse(gx2 - 1, gy2 - 15, 9, 6.5)
  }
}

function windowsAll(g: G, b: BSpec, night: boolean, rand: () => number, tint: number): void {
  const label = b.label ?? ''
  const balconyKind = /KOS|HOTEL|APARTEMEN/.test(label) || b.kind === 'ruko' || (b.kind === 'flat' && b.h >= 150)
  const floors = Math.max(1, Math.floor(b.h / 46))
  for (let f = 0; f < floors; f++) {
    const z1 = b.h - 16 - f * 46
    const z0 = z1 - 27
    if (z0 < 12) break
    if ((b.kind === 'shop' || b.kind === 'ruko') && z0 < 92) continue // shopfront owns the ground floor
    const groundHouse = b.kind !== 'shop' && b.kind !== 'ruko' && b.kind !== 'flat' && z0 < 50
    for (const face of ['s', 'e'] as Face[]) {
      const span = face === 's' ? b.x1 - b.x0 : b.y1 - b.y0
      const u0 = face === 's' ? b.x0 : b.y0
      const cols = Math.max(1, Math.floor(span / 0.85))
      for (let i = 0; i < cols; i++) {
        const u = u0 + (span * (i + 0.5)) / cols - 0.22
        if (groundHouse && face === 's' && i === Math.floor(cols / 2)) continue // door slot
        windowUnit(g, b, face, u, z0, night, rand, tint, {
          balcony: balconyKind && f < floors - 0 && z0 > 50 && rand() > 0.35,
          laundry: rand() > 0.5, ac: rand() > 0.55, arch: b.kind === 'dome',
        })
      }
    }
  }
}

/** Cornice, floor bands, plinth, corner highlight, base AO. */
function facadeTrim(g: G, b: BSpec, tint: number): void {
  for (const face of ['s', 'e'] as Face[]) {
    const u0 = face === 's' ? b.x0 : b.y0
    const u1 = face === 's' ? b.x1 : b.y1
    const f = face === 's' ? 0.86 : 0.7
    quad(g, b, face, u0, u1, b.h - 9, b.h, shade(b.wall, f * 1.12 * tint)) // cornice
    quad(g, b, face, u0, u1, b.h - 12, b.h - 9, shade(b.wall, f * 0.8 * tint))
    for (let z = 46; z < b.h - 20; z += 46) quad(g, b, face, u0, u1, z, z + 4, shade(b.wall, f * 1.08 * tint), 0.8)
    quad(g, b, face, u0, u1, 0, 10, shade(b.wall, f * 0.62 * tint)) // plinth
    quad(g, b, face, u0, u1, 10, 13, shade(b.wall, f * 0.78 * tint))
    quad(g, b, face, u0, u1, 0, 22, 0x141a12, 0.16) // AO at base
  }
  // sunlit corner edge + roofline highlight
  faceLine(g, b, 's', b.x1, 0, b.x1, b.h, shade(b.wall, 1.18 * tint), 0.85, 2.4)
  faceLine(g, b, 's', b.x0, b.h, b.x1, b.h, shade(b.wall, 1.22 * tint), 0.9, 2.2)
  faceLine(g, b, 'e', b.y0, b.h, b.y1, b.h, shade(b.wall, 1.05 * tint), 0.8, 2.2)
}

function doorPorch(g: G, b: BSpec, rand: () => number, tint: number): void {
  const cx = (b.x0 + b.x1) / 2
  quad(g, b, 's', cx - 0.3, cx + 0.3, 0, 56, shade(0xf2ead6, 0.9 * tint))
  quad(g, b, 's', cx - 0.24, cx + 0.24, 0, 52, shade([0x6a4a2e, 0x2e5f5a, 0x8a3b2e][Math.floor(rand() * 3)] ?? 0x6a4a2e, tint))
  faceLine(g, b, 's', cx, 2, cx, 50, shade(0x2a1c10, tint), 0.7, 1.8)
  quad(g, b, 's', cx - 0.18, cx - 0.04, 34, 46, shade(0x9fc6d4, tint))
  quad(g, b, 's', cx + 0.04, cx + 0.18, 34, 46, shade(0x9fc6d4, tint))
  const [hx, hy] = pt(b, 's', cx + 0.14, 26)
  g.fillStyle(shade(0xf0c14e, tint)); g.fillCircle(hx, hy, 2.6)
  slab(g, cx - 0.55, b.y1, cx + 0.55, b.y1 + 0.5, 4, shade(0xcfc4ae, tint)) // porch step
  slab(g, cx - 0.48, b.y1 - 0.02, cx + 0.48, b.y1 + 0.5, 61, shade(b.roof, 0.92 * tint)) // porch roof
  slab(g, cx - 0.48, b.y1 + 0.5, cx + 0.48, b.y1 + 0.56, 57, shade(b.roof, 0.7 * tint))
  for (const pxu of [cx - 0.4, cx + 0.4]) {
    g.lineStyle(3.4, shade(0x8a6a42, tint))
    g.lineBetween(px(pxu, b.y1 + 0.44), py(pxu, b.y1 + 0.44, 4), px(pxu, b.y1 + 0.44), py(pxu, b.y1 + 0.44, 59))
  }
  // fence + garden in front
  const fy = b.y1 + 0.85
  for (let u = b.x0 + 0.1; u <= b.x1 - 0.05; u += 0.34) {
    if (Math.abs(u - cx) < 0.42) continue
    if (rand() > 0.9) continue // missing picket, kampung fence
    const lean = (rand() - 0.5) * 5
    const fh = 13 + rand() * 9 // uneven picket heights
    g.lineStyle(3, shade(rand() > 0.3 ? 0xd8cdb2 : 0x9a8a72, 0.85 * tint))
    g.lineBetween(px(u, fy), py(u, fy, 0), px(u, fy) + lean, py(u, fy, fh))
  }
  g.lineStyle(2.4, shade(0xe2d8c2, 0.88 * tint))
  g.lineBetween(px(b.x0 + 0.05, fy), py(b.x0 + 0.05, fy, 13), px(cx - 0.45, fy), py(cx - 0.45, fy, 13))
  g.lineBetween(px(cx + 0.45, fy), py(cx + 0.45, fy, 13), px(b.x1 - 0.05, fy), py(b.x1 - 0.05, fy, 13))
  slab(g, cx - 0.34, b.y1 + 0.4, cx + 0.34, fy + 0.15, 1.2, shade(0xd8cdb2, tint))
  for (let i = 0; i < 6; i++) {
    const gx = b.x0 + 0.35 + rand() * (b.x1 - b.x0 - 0.7)
    if (Math.abs(gx - cx) < 0.55) continue
    bush(g, gx, b.y1 + 0.55, rand, tint)
  }
}

function bush(g: G, gx: number, gy: number, rand: () => number, tint: number): void {
  const x = px(gx, gy); const y = py(gx, gy)
  g.fillStyle(0x141a12, 0.2); g.fillEllipse(x, y + 2, 26, 8)
  g.fillStyle(shade(0x33592a, tint)); g.fillEllipse(x, y - 9, 27, 15)
  for (let i = 0; i < 9; i++) {
    g.fillStyle(shade([0x3f7a35, 0x4f8a3e, 0x6fa04a, 0x2e5f2a][Math.floor(rand() * 4)] ?? 0x4f8a3e, tint), 0.95)
    const w = 8 + (i % 3) * 2.2
    g.fillEllipse(x - 10 + rand() * 20, y - 6 - rand() * 12, w, w * 0.72)
  }
  for (let i = 0; i < 3; i++) {
    g.fillStyle(shade([0xe0483a, 0xf2c14e, 0xf28ab0][Math.floor(rand() * 3)] ?? 0xe0483a, tint))
    g.fillCircle(x - 9 + rand() * 18, y - 15 + rand() * 10, 1.9)
  }
}

function crate(g: G, gx: number, gy: number, s: number, color: number, tint: number): void {
  box(g, gx, gy, gx + s, gy + s * 0.8, 0, s * 34, shade(color, tint))
  g.lineStyle(1.8, shade(color, 0.62 * tint), 0.85)
  g.lineBetween(px(gx, gy + s * 0.8), py(gx, gy + s * 0.8, 2), px(gx + s, gy + s * 0.8), py(gx + s, gy + s * 0.8, s * 34 - 2))
  g.lineBetween(px(gx, gy + s * 0.8), py(gx, gy + s * 0.8, s * 34 - 2), px(gx + s, gy + s * 0.8), py(gx + s, gy + s * 0.8, 2))
}

function shopfront(g: G, b: BSpec, night: boolean, rand: () => number, tint: number): void {
  // glass storefront with interior shelves + goods
  quad(g, b, 's', b.x0 + 0.16, b.x1 - 0.16, 4, 58, shade(night ? 0x6a4a26 : 0x39525a, tint))
  for (let r = 0; r < 3; r++) {
    const z = 16 + r * 15
    faceLine(g, b, 's', b.x0 + 0.24, z, b.x1 - 0.24, z, shade(0xd8cdb2, tint), 0.75, 2)
    for (let u = b.x0 + 0.3; u < b.x1 - 0.35; u += 0.17) {
      if (rand() > 0.82) continue
      const [x, y] = pt(b, 's', u, z + 9)
      g.fillStyle(shade([0xe0483a, 0xf2c14e, 0x4a90c2, 0x7ab86a, 0xf2762e, 0xf6ebd3][Math.floor(rand() * 6)] ?? 0xe0483a, tint), night ? 0.92 : 0.75)
      g.fillRoundedRect(x, y, 3.6, 6.5, 1.2)
    }
  }
  const panes = Math.max(3, Math.floor((b.x1 - b.x0) / 0.62))
  for (let i = 0; i <= panes; i++) {
    const u = b.x0 + 0.16 + ((b.x1 - b.x0 - 0.32) / panes) * i
    faceLine(g, b, 's', u, 4, u, 58, shade(0xe8e2d2, 0.9 * tint), 0.95, 3)
  }
  faceLine(g, b, 's', b.x0 + 0.16, 58, b.x1 - 0.16, 58, shade(0xe8e2d2, 0.9 * tint), 0.95, 3)
  if (!night) { // glass shine
    poly(g, [pt(b, 's', b.x0 + 0.5, 56), pt(b, 's', b.x0 + 0.95, 56), pt(b, 's', b.x0 + 0.6, 8), pt(b, 's', b.x0 + 0.3, 8)], 0xeaf6fa, 0.22)
  }
  // sign board with lettering blocks (+ night glow)
  if (night) quad(g, b, 's', b.x0 + 0.08, b.x1 - 0.08, 58, 90, 0xffc46b, 0.22)
  quad(g, b, 's', b.x0 + 0.14, b.x1 - 0.14, 62, 86, shade(b.roof, 1.08 * tint))
  quad(g, b, 's', b.x0 + 0.14, b.x1 - 0.14, 83, 86, shade(0xf6ebd3, tint))
  quad(g, b, 's', b.x0 + 0.14, b.x1 - 0.14, 62, 65, shade(0xf6ebd3, tint))
  let lu = b.x0 + 0.42
  while (lu < b.x1 - 0.55) {
    const lw = 0.09 + rand() * 0.12
    quad(g, b, 's', lu, lu + lw, 69, 79, shade(night ? 0xffe9a8 : 0xf6ebd3, tint))
    lu += lw + 0.09 + rand() * 0.1
  }
  // striped awning, scalloped edge, poles, shadow beneath
  const cols = Math.max(4, Math.floor((b.x1 - b.x0) / 0.42))
  for (let i = 0; i < cols; i++) {
    const gx = b.x0 + 0.1 + i * ((b.x1 - b.x0 - 0.2) / cols)
    const gw = (b.x1 - b.x0 - 0.2) / cols
    poly(g, [[px(gx, b.y1), py(gx, b.y1, 60)], [px(gx + gw, b.y1), py(gx + gw, b.y1, 60)],
      [px(gx + gw, b.y1 + 0.62), py(gx + gw, b.y1 + 0.62, 44)], [px(gx, b.y1 + 0.62), py(gx, b.y1 + 0.62, 44)]],
      shade(i % 2 ? 0xf6ebd3 : b.roof, (i % 2 ? 0.96 : 1.02) * tint))
    const ex = px(gx + gw / 2, b.y1 + 0.62); const ey = py(gx + gw / 2, b.y1 + 0.62, 44)
    g.fillStyle(shade(i % 2 ? 0xf6ebd3 : b.roof, 0.9 * tint)); g.fillCircle(ex, ey, 6.5)
  }
  slab(g, b.x0 + 0.1, b.y1 + 0.05, b.x1 - 0.1, b.y1 + 0.7, 1.1, 0x141a12, 0.16)
  for (const u of [b.x0 + 0.22, b.x1 - 0.22]) {
    g.lineStyle(3, shade(0x6a747c, tint))
    g.lineBetween(px(u, b.y1 + 0.58), py(u, b.y1 + 0.58, 0), px(u, b.y1 + 0.58), py(u, b.y1 + 0.58, 44))
  }
  shopProps(g, b, rand, tint)
}

function shopProps(g: G, b: BSpec, rand: () => number, tint: number): void {
  const label = b.label ?? ''
  const fy = b.y1 + 0.78
  if (label.includes('BENGKEL')) {
    for (let i = 0; i < 3; i++) {
      const x = px(b.x0 + 0.45, fy); const y = py(b.x0 + 0.45, fy, i * 13)
      g.fillStyle(shade(0x2c2f33, tint)); g.fillCircle(x, y - 9, 11)
      g.fillStyle(shade(0x9aa0a4, tint)); g.fillCircle(x, y - 9, 5)
    }
    crate(g, b.x1 - 0.75, fy - 0.2, 0.5, 0x8a6a42, tint)
  } else if (label.includes('BANGUNAN')) {
    for (let i = 0; i < 3; i++) {
      const x = px(b.x0 + 0.4 + (i % 2) * 0.42, fy); const y = py(b.x0 + 0.4 + (i % 2) * 0.42, fy, Math.floor(i / 2) * 12)
      g.fillStyle(shade(0xb8b2a4, tint)); g.fillRoundedRect(x - 13, y - 13, 26, 13, 5)
      g.fillStyle(shade(0x4a90c2, tint)); g.fillRect(x - 13, y - 9, 26, 4)
    }
    for (let i = 0; i < 3; i++) box(g, b.x1 - 0.85, fy - 0.15 + i * 0.13, b.x1 - 0.15, fy - 0.05 + i * 0.13, i * 5, i * 5 + 5, shade(0xc9a86a, tint))
  } else if (label.includes('MINIMARKET')) {
    crate(g, b.x0 + 0.25, fy - 0.2, 0.48, 0x4a90c2, tint)
    crate(g, b.x0 + 0.8, fy - 0.2, 0.48, 0xe0483a, tint)
    for (let i = 0; i < 5; i++) { // promo bunting
      const u = b.x0 + 0.4 + i * ((b.x1 - b.x0 - 0.8) / 4)
      const x = px(u, b.y1 + 0.66); const y = py(u, b.y1 + 0.66, 42)
      g.fillStyle(shade([0xe0483a, 0xf2c14e, 0x4a90c2][i % 3] ?? 0xe0483a, tint))
      g.fillTriangle(x - 7, y, x + 7, y, x, y + 13)
    }
  } else if (label.includes('WARTEG')) {
    for (let i = 0; i < 3; i++) {
      const x = px(b.x0 + 0.5 + i * 0.55, fy); const y = py(b.x0 + 0.5 + i * 0.55, fy)
      g.fillStyle(shade(0x4a90c2, tint)); g.fillRect(x - 8, y - 15, 16, 6)
      g.fillStyle(shade(0x3a6a8a, tint)); g.fillRect(x - 6, y - 9, 3, 9); g.fillRect(x + 3, y - 9, 3, 9)
    }
    crate(g, b.x1 - 0.7, fy - 0.2, 0.45, 0x7ab86a, tint)
  } else {
    crate(g, b.x0 + 0.3, fy - 0.2, 0.46, 0xb08954, tint)
    if (rand() > 0.4) crate(g, b.x1 - 0.75, fy - 0.2, 0.46, 0x9e7a4a, tint)
    bush(g, b.x1 - 0.3, fy + 0.15, rand, tint)
  }
}

function hipRoof(g: G, b: BSpec, rand: () => number, tint: number): void {
  const cy = (b.y0 + b.y1) / 2
  const rx0 = b.x0 + 0.42; const rx1 = b.x1 - 0.42
  // genteng clay-tile roof; pitch varies per house like the kampung
  // reference photos (some steep terracotta, some shallow/asbestos)
  const ridgeZ = b.h + 26 + rand() * 26
  const eaveS: [[number, number], [number, number]] = [[px(b.x0 - 0.2, b.y1 + 0.2), py(b.x0 - 0.2, b.y1 + 0.2, b.h)], [px(b.x1 + 0.2, b.y1 + 0.2), py(b.x1 + 0.2, b.y1 + 0.2, b.h)]]
  const ridge: [[number, number], [number, number]] = [[px(rx0, cy), py(rx0, cy, ridgeZ)], [px(rx1, cy), py(rx1, cy, ridgeZ)]]
  const eaveN: [[number, number], [number, number]] = [[px(b.x0 - 0.2, b.y0 - 0.2), py(b.x0 - 0.2, b.y0 - 0.2, b.h)], [px(b.x1 + 0.2, b.y0 - 0.2), py(b.x1 + 0.2, b.y0 - 0.2, b.h)]]
  const eaveE: [number, number] = [px(b.x1 + 0.2, b.y0 - 0.2), py(b.x1 + 0.2, b.y0 - 0.2, b.h)]
  poly(g, [eaveN[0], eaveN[1], ridge[1], ridge[0]], shade(b.roof, 1.08 * tint))
  poly(g, [eaveE, eaveS[1], ridge[1]], shade(b.roof, 0.66 * tint))
  poly(g, [eaveS[0], eaveS[1], ridge[1], ridge[0]], shade(b.roof, 0.9 * tint))
  // tile rows + seams on the south slope
  for (let r = 1; r < 6; r++) {
    const t = r / 6
    const a = lerpPt(eaveS[0], ridge[0], t); const c = lerpPt(eaveS[1], ridge[1], t)
    g.lineStyle(1.3, shade(b.roof, 0.76 * tint), 0.55); g.lineBetween(a[0], a[1], c[0], c[1])
    const a2 = lerpPt(eaveN[0], ridge[0], t); const c2 = lerpPt(eaveN[1], ridge[1], t)
    g.lineStyle(1.2, shade(b.roof, 0.9 * tint), 0.45); g.lineBetween(a2[0], a2[1], c2[0], c2[1])
  }
  for (let sIdx = 0; sIdx <= 14; sIdx++) {
    const t = sIdx / 14
    const a = lerpPt(eaveS[0], eaveS[1], t); const c = lerpPt(ridge[0], ridge[1], t)
    g.lineStyle(1, shade(b.roof, 0.82 * tint), 0.35); g.lineBetween(a[0], a[1], c[0], c[1])
  }
  for (let i = 0; i < 20; i++) { // fine roof speckle
    const t = rand(); const sIdx = rand()
    const p = lerpPt(lerpPt(eaveS[0], eaveS[1], sIdx), lerpPt(ridge[0], ridge[1], sIdx), t)
    g.fillStyle(shade(b.roof, (rand() > 0.5 ? 1.04 : 0.88) * tint), 0.38); g.fillRect(p[0], p[1], 2, 1.4)
  }
  // seng (corrugated metal) or tarpaulin patch on some roofs — very kampung
  const patchRoll = rand()
  if (patchRoll > 0.62) {
    const t0 = 0.15 + rand() * 0.45; const s0 = 0.15 + rand() * 0.5
    const corner = (tt: number, ss: number): [number, number] =>
      lerpPt(lerpPt(eaveS[0], eaveS[1], ss), lerpPt(ridge[0], ridge[1], ss), tt)
    const patchColor = patchRoll > 0.86 ? 0x2e6ab8 : 0x9aa4ac
    poly(g, [corner(t0, s0), corner(t0, s0 + 0.3), corner(t0 + 0.42, s0 + 0.3), corner(t0 + 0.42, s0)],
      shade(patchColor, 0.92 * tint), 0.95)
    if (patchColor === 0x9aa4ac) {
      g.lineStyle(1.3, shade(0x6e7a82, tint), 0.75)
      for (let i = 1; i < 6; i++) {
        const a = corner(t0, s0 + i * 0.05); const c = corner(t0 + 0.42, s0 + i * 0.05)
        g.lineBetween(a[0], a[1], c[0], c[1])
      }
    }
  }
  // toren / antenna / jemuran on some hip roofs
  if (rand() > 0.55) {
    const tx = px(b.x0 + 0.55, b.y0 + 0.55); const ty = py(b.x0 + 0.55, b.y0 + 0.55, b.h + 10)
    g.lineStyle(2.6, shade(0x6a747c, tint))
    g.lineBetween(tx - 10, ty, tx - 8, ty - 16); g.lineBetween(tx + 10, ty, tx + 8, ty - 16)
    g.fillStyle(shade(0x3a7ab8, tint)); g.fillRect(tx - 13, ty - 38, 26, 22)
    g.fillStyle(shade(0x5a9ad8, tint)); g.fillEllipse(tx, ty - 38, 26, 9)
  } else if (rand() > 0.5) {
    const ax = px(b.x1 - 0.45, b.y0 + 0.45); const ay = py(b.x1 - 0.45, b.y0 + 0.45, b.h + 12)
    g.lineStyle(2, shade(0x4a5058, tint)); g.lineBetween(ax, ay, ax, ay - 44)
    for (let i = 0; i < 3; i++) g.lineBetween(ax - 10 + i * 3, ay - 37 + i * 8, ax + 10 - i * 3, ay - 37 + i * 8)
  }
  g.lineStyle(4, shade(b.roof, 1.16 * tint)); g.lineBetween(ridge[0][0], ridge[0][1], ridge[1][0], ridge[1][1])
  g.lineStyle(3, shade(b.roof, 0.6 * tint)); g.lineBetween(eaveS[0][0], eaveS[0][1] + 2, eaveS[1][0], eaveS[1][1] + 2)
  g.fillStyle(shade(b.roof, 1.2 * tint)); g.fillCircle(ridge[0][0], ridge[0][1], 3.4); g.fillCircle(ridge[1][0], ridge[1][1], 3.4)
}

function flatRoof(g: G, b: BSpec, rand: () => number, tint: number): void {
  const cx = (b.x0 + b.x1) / 2; const cy = (b.y0 + b.y1) / 2
  slab(g, b.x0 - 0.14, b.y0 - 0.14, b.x1 + 0.14, b.y1 + 0.14, b.h + 8, shade(b.roof, tint))
  for (let i = 0; i < 44; i++) { // fine roof surface texture
    const gx = b.x0 + rand() * (b.x1 - b.x0); const gy = b.y0 + rand() * (b.y1 - b.y0)
    g.fillStyle(shade(b.roof, (rand() > 0.5 ? 1.06 : 0.92) * tint), 0.4)
    g.fillRect(px(gx, gy), py(gx, gy, b.h + 8), 2, 1.4)
  }
  // parapet walls with cap highlight
  box(g, b.x0 - 0.14, b.y1 - 0.02, b.x1 + 0.14, b.y1 + 0.14, b.h + 8, b.h + 24, shade(b.wall, tint))
  box(g, b.x1 - 0.02, b.y0 - 0.14, b.x1 + 0.14, b.y1 + 0.14, b.h + 8, b.h + 24, shade(b.wall, tint))
  box(g, b.x0 - 0.14, b.y0 - 0.14, b.x1 + 0.14, b.y0 + 0.02, b.h + 8, b.h + 24, shade(b.wall, tint))
  box(g, b.x0 - 0.14, b.y0 - 0.14, b.x0 + 0.02, b.y1 + 0.14, b.h + 8, b.h + 24, shade(b.wall, tint))
  // stair bulkhead with door + vent
  box(g, cx - 0.55, cy - 0.45, cx + 0.55, cy + 0.45, b.h + 8, b.h + 42, shade(b.wall, 0.96 * tint))
  slab(g, cx - 0.62, cy - 0.52, cx + 0.62, cy + 0.52, b.h + 46, shade(b.roof, 0.9 * tint))
  quad(g, { ...b, y1: cy + 0.45 }, 's', cx - 0.16, cx + 0.16, b.h + 10, b.h + 36, shade(0x5a646c, tint))
  // water tank (toren) on legs
  const tx = px(b.x0 + 0.62, b.y0 + 0.62); const ty = py(b.x0 + 0.62, b.y0 + 0.62, b.h + 8)
  g.lineStyle(3, shade(0x6a747c, tint))
  g.lineBetween(tx - 13, ty, tx - 10, ty - 20); g.lineBetween(tx + 13, ty, tx + 10, ty - 20)
  g.fillStyle(shade(0x3a7ab8, tint)); g.fillRect(tx - 16, ty - 46, 32, 27)
  g.fillStyle(shade(0x5a9ad8, tint)); g.fillEllipse(tx, ty - 46, 32, 11)
  g.fillStyle(shade(0x2e5f8a, tint)); g.fillRect(tx - 16, ty - 34, 32, 4); g.fillRect(tx - 16, ty - 25, 32, 3)
  // roof AC units with fan grilles
  for (const [ax, ay] of [[b.x1 - 0.75, b.y0 + 0.55], [b.x1 - 0.75, b.y1 - 0.85]] as const) {
    box(g, ax, ay, ax + 0.52, ay + 0.42, b.h + 8, b.h + 30, shade(0xd8d2c4, tint))
    const fx = px(ax + 0.26, ay + 0.21); const fy = py(ax + 0.26, ay + 0.21, b.h + 30)
    g.lineStyle(1.6, shade(0x8a9298, tint)); g.strokeEllipse(fx, fy, 17, 9)
    g.lineBetween(fx - 8, fy, fx + 8, fy); g.lineBetween(fx, fy - 4, fx, fy + 4)
  }
  // solar panel grid
  const sx0 = b.x0 + 0.35; const sy0 = b.y1 - 1.05
  poly(g, [[px(sx0, sy0), py(sx0, sy0, b.h + 14)], [px(sx0 + 1.1, sy0), py(sx0 + 1.1, sy0, b.h + 14)],
    [px(sx0 + 1.1, sy0 + 0.7), py(sx0 + 1.1, sy0 + 0.7, b.h + 20)], [px(sx0, sy0 + 0.7), py(sx0, sy0 + 0.7, b.h + 20)]], shade(0x24466e, tint))
  for (let i = 1; i < 4; i++) {
    g.lineStyle(1.3, shade(0x6ab8e8, tint), 0.8)
    g.lineBetween(px(sx0 + i * 0.275, sy0), py(sx0 + i * 0.275, sy0, b.h + 14), px(sx0 + i * 0.275, sy0 + 0.7), py(sx0 + i * 0.275, sy0 + 0.7, b.h + 20))
  }
  // antenna
  const anx = px(b.x1 - 0.4, b.y0 + 0.4); const any = py(b.x1 - 0.4, b.y0 + 0.4, b.h + 8)
  g.lineStyle(2.2, shade(0x4a5058, tint)); g.lineBetween(anx, any, anx, any - 52)
  for (let i = 0; i < 3; i++) g.lineBetween(anx - 11 + i * 3, any - 44 + i * 9, anx + 11 - i * 3, any - 44 + i * 9)
  g.fillStyle(shade(0xe0483a, tint)); g.fillCircle(anx, any - 54, 3)
}

/**
 * Gonjong roof (Rumah Gadang): ONE continuous roof silhouette, not
 * triangles on a slab. The profile along the ridge (gx) is a series of
 * tall slender horns — concave curves sweeping up to sharp points,
 * centre tallest, stepping down symmetrically, end horns raised again
 * (reference silhouette). The profile is extruded in depth (gy): back
 * face darkest, top surface lightest, south face mid-dark ijuk, gold
 * trim along the front crest, thatch strokes for texture, plus a lower layered eave tier in front.
 */
const GONJONG_HEIGHTS: Record<number, number[]> = {
  3: [0.82, 1, 0.82],
  5: [0.86, 0.7, 1, 0.7, 0.86],
  7: [0.88, 0.7, 0.82, 1, 0.82, 0.7, 0.88],
}

interface GonjongOpts {
  peaks?: number
  /** 0..1 valley height as a fraction of the lower neighbouring peak. */
  valley?: number
  tint?: number
  /** Lower layered eave tier in front (default true). */
  tier?: boolean
  /** Gold crest trim + finials (default true; off for the eave tier). */
  trim?: boolean
}

/** Sampled crest profile: [gx, z] points from eave end to eave end. */
function gonjongProfile(
  x0: number, x1: number, baseZ: number, peakH: number, peaks: number, valley: number,
): [number, number][] {
  const heights = GONJONG_HEIGHTS[peaks] ?? GONJONG_HEIGHTS[5] ?? [1]
  const w = x1 - x0
  const peakX = heights.map((_, i) => x0 + (w * (i + 0.5)) / peaks)
  // control points: eave end (swept up), peak, valley, peak, ..., eave end
  const ctrl: [number, number][] = [[x0, baseZ + peakH * 0.5]]
  heights.forEach((hgt, i) => {
    ctrl.push([peakX[i] ?? x0, baseZ + peakH * hgt])
    if (i < heights.length - 1) {
      const next = heights[i + 1] ?? hgt
      ctrl.push([((peakX[i] ?? x0) + (peakX[i + 1] ?? x1)) / 2,
        baseZ + peakH * Math.min(hgt, next) * valley])
    }
  })
  ctrl.push([x1, baseZ + peakH * 0.5])
  const pts: [number, number][] = []
  for (let i = 0; i < ctrl.length - 1; i++) {
    const [ax, az] = ctrl[i] ?? [x0, baseZ]
    const [bx, bz] = ctrl[i + 1] ?? [x1, baseZ]
    const rising = bz > az
    const steps = 12
    for (let sIdx = i === 0 ? 0 : 1; sIdx <= steps; sIdx++) {
      const t = sIdx / steps
      // concave horn sweep: gentle at the valley, steepening to the tip
      const f = rising ? Math.pow(t, 2.15) : 1 - Math.pow(1 - t, 2.15)
      pts.push([ax + (bx - ax) * t, az + (bz - az) * f])
    }
  }
  return pts
}

export function drawGonjongRoof(
  g: G, x0: number, x1: number, yBack: number, yFront: number,
  baseZ: number, peakH: number, roof: number, opts: GonjongOpts = {},
): void {
  const peaks = opts.peaks ?? 5
  const valley = opts.valley ?? 0.8
  const tint = opts.tint ?? 1
  const profile = gonjongProfile(x0, x1, baseZ, peakH, peaks, valley)
  const front = profile.map(([gx, z]): [number, number] => [px(gx, yFront), py(gx, yFront, z)])
  const back = profile.map(([gx, z]): [number, number] => [px(gx, yBack), py(gx, yBack, z)])
  const frontBase: [number, number][] = [[px(x1, yFront), py(x1, yFront, baseZ)], [px(x0, yFront), py(x0, yFront, baseZ)]]
  const backBase: [number, number][] = [[px(x1, yBack), py(x1, yBack, baseZ)], [px(x0, yBack), py(x0, yBack, baseZ)]]
  // back face (darkest), then the top surface strip between crests
  poly(g, [...back, ...backBase], shade(roof, 0.52 * tint))
  poly(g, [...back, ...[...front].reverse()], shade(roof, 1.18 * tint))
  // east end cap between front/back at the right eave
  const fEnd = front[front.length - 1] ?? [0, 0]; const bEnd = back[back.length - 1] ?? [0, 0]
  poly(g, [fEnd, bEnd, backBase[0] ?? [0, 0], frontBase[0] ?? [0, 0]], shade(roof, 0.62 * tint))
  // south face: the silhouette itself, mid-dark ijuk
  poly(g, [...front, ...frontBase], shade(roof, 0.88 * tint))
  // thatch strokes running down the south face
  g.lineStyle(1.2, shade(roof, 0.7 * tint), 0.4)
  for (let i = 1; i < front.length - 1; i += 2) {
    const [x, y] = front[i] ?? [0, 0]
    const drop = Math.min(44, (profile[i]?.[1] ?? baseZ) - baseZ - 6)
    if (drop > 8) g.lineBetween(x, y + 3, x - 3, y + 3 + drop)
  }
  // crest edge lines + gold finials capping the horn tips. Finials sit
  // on the BACK crest: that is the silhouette the eye reads as the horn
  // tips, while the front crest projects down-right across the roof face,
  // so finials there looked like gold marks floating mid-roof.
  if (opts.trim !== false) {
  g.lineStyle(1.8, shade(0x2a1a10, tint), 0.9)
  g.beginPath()
  front.forEach(([x, y], i) => { if (i === 0) g.moveTo(x, y); else g.lineTo(x, y) })
  g.strokePath()
  g.beginPath()
  back.forEach(([x, y], i) => { if (i === 0) g.moveTo(x, y); else g.lineTo(x, y) })
  g.strokePath()
  const heights = GONJONG_HEIGHTS[peaks] ?? [1]
  heights.forEach((hgt, i) => {
    const gx = x0 + ((x1 - x0) * (i + 0.5)) / peaks
    const x = px(gx, yBack); const y = py(gx, yBack, baseZ + peakH * hgt)
    // Sized to read at default zoom (the old 2.2px stem + r3.2 ball
    // shrank to a ~5px speck): tapered gold spike rooted in the horn
    // tip, a collar, then the ball — a finial silhouette, not a blob.
    poly(g, [[x - 3.6, y + 3], [x + 3.6, y + 3], [x, y - 11]], shade(0xd98a10, tint))
    g.fillStyle(shade(0xf0a81c, tint)); g.fillEllipse(x, y - 8, 10, 4)
    g.fillCircle(x, y - 15.5, 4.8)
    g.fillStyle(shade(0xffd76a, tint), 0.9); g.fillCircle(x - 1.6, y - 17.2, 1.4)
  })
  }
  // lower layered eave tier, shallower horns, in front and below
  if (opts.tier !== false) {
    drawGonjongRoof(g, x0 - 0.14, x1 + 0.14, yFront - 0.34, yFront + 0.24,
      baseZ - peakH * 0.16, peakH * 0.36, shade(roof, 0.94), { peaks, valley: 0.85, tint, tier: false, trim: false })
  }
}

function gonjongRoof(g: G, b: BSpec, rand: () => number, tint: number): void {
  slab(g, b.x0 - 0.22, b.y0 - 0.22, b.x1 + 0.22, b.y1 + 0.22, b.h + 6, shade(b.roof, 0.7 * tint))
  // songket diamond band under the eaves
  for (const face of ['s', 'e'] as Face[]) {
    const u0 = face === 's' ? b.x0 : b.y0; const u1 = face === 's' ? b.x1 : b.y1
    quad(g, b, face, u0, u1, b.h - 22, b.h - 4, shade(0x7a1a12, (face === 's' ? 0.95 : 0.78) * tint))
    for (let u = u0 + 0.28; u < u1 - 0.15; u += 0.42) {
      const [x, y] = pt(b, face, u, b.h - 13)
      poly(g, [[x, y - 6], [x + 6, y], [x, y + 6], [x - 6, y]], shade(0xf0a81c, tint))
      g.fillStyle(shade(0xf6ebd3, tint)); g.fillCircle(x, y, 1.7)
    }
  }
  // stilt posts + shadowed undercroft (rumah gadang sits on tiang)
  quad(g, b, 's', b.x0, b.x1, 0, 30, 0x1c130c, 0.34)
  for (let gx = b.x0 + 0.25; gx < b.x1; gx += 0.62) {
    const x = px(gx, b.y1 + 0.1); const y = py(gx, b.y1 + 0.1)
    g.fillStyle(shade(0x4a3220, tint)); g.fillRect(x - 3.5, y - 30, 7, 30)
    g.fillStyle(shade(0x6a4a2e, tint)); g.fillRect(x - 3.5, y - 30, 2.6, 30)
  }
  g.lineStyle(5, shade(0x5a3d24, tint))
  g.lineBetween(px(b.x0 + 0.1, b.y1 + 0.1), py(b.x0 + 0.1, b.y1 + 0.1, 30),
    px(b.x1 - 0.1, b.y1 + 0.1), py(b.x1 - 0.1, b.y1 + 0.1, 30))
  drawGonjongRoof(g, b.x0 - 0.28, b.x1 + 0.28, b.y1 - 2.05, b.y1 + 0.2,
    b.h + 4, Math.min(118, b.h * 0.88), b.roof, { peaks: 5, tint })
  void rand
}

function domeRoof(g: G, b: BSpec, night: boolean, tint: number): void {
  const cx = (b.x0 + b.x1) / 2; const cy = (b.y0 + b.y1) / 2
  const ds = Math.min(1, (b.x1 - b.x0) / 4.2) // musholla dome scales down
  slab(g, b.x0 - 0.16, b.y0 - 0.16, b.x1 + 0.16, b.y1 + 0.16, b.h + 6, shade(b.roof, 0.82 * tint))
  const x = px(cx, cy); const y = py(cx, cy, b.h + 6)
  g.fillStyle(shade(0xf2ecd8, tint)); g.fillEllipse(x, y - 6 * ds, 138 * ds, 40 * ds) // drum
  for (let i = -3; i <= 3; i++) {
    g.fillStyle(shade(night ? 0xffd98a : 0x8fb8c8, tint))
    g.fillRect(x + i * 18 * ds - 4, y - 16 * ds, 8, 13 * ds)
  }
  g.fillStyle(shade(b.roof, 0.8 * tint)); g.fillEllipse(x, y - 14 * ds, 152 * ds, 92 * ds)
  g.fillStyle(shade(b.roof, tint)); g.fillEllipse(x - 8 * ds, y - 22 * ds, 138 * ds, 84 * ds)
  g.fillStyle(shade(b.roof, 1.22 * tint)); g.fillEllipse(x - 26 * ds, y - 40 * ds, 74 * ds, 46 * ds)
  for (let i = -3; i <= 3; i++) { // dome ribs
    g.lineStyle(1.8, shade(b.roof, 0.66 * tint), 0.65)
    g.beginPath()
    for (let sIdx = 0; sIdx <= 8; sIdx++) {
      const t = sIdx / 8
      const rx = x + i * 20 * ds * (1 - t * 0.92)
      const ry = y - 16 * ds - Math.sin(t * Math.PI * 0.52) * 52 * ds
      if (sIdx === 0) g.moveTo(rx, ry); else g.lineTo(rx, ry)
    }
    g.strokePath()
  }
  g.fillStyle(shade(0xf0a81c, tint)); g.fillCircle(x - 6 * ds, y - 76 * ds, 8 * ds)
  g.fillStyle(shade(night ? 0x1d2748 : 0xa8d4e8, tint)); g.fillCircle(x - 2 * ds, y - 79 * ds, 7 * ds)
  g.fillStyle(shade(0xf0a81c, tint)); g.fillRect(x - 8 * ds, y - 96 * ds, 3.4, 14 * ds)
  // minaret with balcony + striped cone
  const mx = px(b.x1 + 0.55, b.y1 - 0.4); const my = py(b.x1 + 0.55, b.y1 - 0.4)
  g.fillStyle(0x141a12, 0.18); g.fillEllipse(mx, my + 3, 40, 11)
  g.fillStyle(shade(0xe6dcc2, tint)); g.fillRect(mx - 12, my - 232, 24, 232)
  g.fillStyle(shade(0xf8f2de, tint)); g.fillRect(mx - 12, my - 232, 9, 232)
  for (let z = 30; z < 220; z += 34) { g.fillStyle(shade(0xcabfa2, tint)); g.fillRect(mx - 12, my - z, 24, 3) }
  g.fillStyle(shade(night ? 0xffd98a : 0x8fb8c8, tint)); g.fillRect(mx - 5, my - 196, 10, 18); g.fillRect(mx - 5, my - 128, 10, 18)
  g.fillStyle(shade(b.roof, 0.85 * tint)); g.fillEllipse(mx, my - 226, 46, 15)
  g.fillStyle(shade(0xf2ecd8, tint)); g.fillEllipse(mx, my - 232, 42, 13)
  for (let i = -3; i <= 3; i++) { g.lineStyle(1.6, shade(0x9aa0a4, tint)); g.lineBetween(mx + i * 6, my - 232, mx + i * 6, my - 246) }
  g.fillStyle(shade(b.roof, tint)); g.fillTriangle(mx - 19, my - 244, mx + 19, my - 244, mx, my - 288)
  g.fillStyle(shade(b.roof, 1.2 * tint)); g.fillTriangle(mx - 19, my - 244, mx, my - 244, mx, my - 288)
  g.fillStyle(shade(0xf0a81c, tint)); g.fillCircle(mx, my - 292, 4.6)
  g.fillStyle(shade(0x3a3f4a, tint)); g.fillRect(mx - 20, my - 222, 8, 11); g.fillRect(mx + 12, my - 222, 8, 11) // speakers
}

function landmarkProps(g: G, b: BSpec, rand: () => number, tint: number): void {
  const label = b.label ?? ''
  const fy = b.y1 + 0.7
  if (label.includes('SD NEGERI') || label.includes('KANTOR')) {
    const x = px(b.x0 + 0.5, fy); const y = py(b.x0 + 0.5, fy)
    g.lineStyle(3.4, shade(0x9aa0a4, tint)); g.lineBetween(x, y, x, y - 118)
    g.fillStyle(shade(0xd83a2e, tint)); g.fillRect(x, y - 118, 34, 11)
    g.fillStyle(shade(0xf8f8f4, tint)); g.fillRect(x, y - 107, 34, 11)
    bush(g, b.x1 - 0.4, fy, rand, tint)
  }
  if (label.includes('PUSKESMAS')) {
    const [x, y] = pt(b, 's', (b.x0 + b.x1) / 2, b.h - 24)
    g.fillStyle(shade(0xf8f8f4, tint)); g.fillRect(x - 15, y - 15, 30, 30)
    g.fillStyle(shade(0x2e9a5a, tint)); g.fillRect(x - 4, y - 11, 8, 22); g.fillRect(x - 11, y - 4, 22, 8)
  }
  if (label.includes('HOTEL')) {
    const x = px(b.x1 + 0.35, b.y1 - 0.3); const y = py(b.x1 + 0.35, b.y1 - 0.3)
    g.lineStyle(3.4, shade(0x6a747c, tint)); g.lineBetween(x, y, x, y - 96)
    g.fillStyle(shade(0x7a4f9e, tint)); g.fillRoundedRect(x - 17, y - 132, 34, 38, 5)
    g.fillStyle(shade(0xf0c14e, tint)); g.fillRect(x - 10, y - 124, 20, 5); g.fillRect(x - 10, y - 114, 20, 5); g.fillRect(x - 6, y - 104, 12, 5)
  }
}

/** Ruko/kos signboard band across the top of the facade (papan nama),
 *  lettering blocks, glowing at night — the classic Indonesian
 *  shophouse look. Plus a vertical spanduk banner on one corner. */
function signBand(g: G, b: BSpec, night: boolean, rand: () => number, tint: number): void {
  const bandCol = [0xa8261d, 0x0e7c6b, 0x2e5f7a, 0xe5a823, 0x7a4f9e][Math.floor(rand() * 5)] ?? 0xa8261d
  if (night) quad(g, b, 's', b.x0 + 0.04, b.x1 - 0.04, b.h - 42, b.h - 6, 0xffc46b, 0.2)
  quad(g, b, 's', b.x0 + 0.1, b.x1 - 0.1, b.h - 38, b.h - 10, shade(bandCol, tint))
  quad(g, b, 's', b.x0 + 0.1, b.x1 - 0.1, b.h - 13, b.h - 10, shade(0xf6ebd3, tint))
  let lu = b.x0 + 0.45
  while (lu < b.x1 - 0.6) {
    const lw = 0.1 + rand() * 0.13
    quad(g, b, 's', lu, lu + lw, b.h - 32, b.h - 18, shade(night ? 0xffe9a8 : 0xf6ebd3, tint))
    lu += lw + 0.1 + rand() * 0.1
  }
  // vertical spanduk banner hanging at the corner
  if (rand() > 0.35) {
    const bx = px(b.x1 - 0.18, b.y1 + 0.12); const by = py(b.x1 - 0.18, b.y1 + 0.12, b.h - 44)
    g.fillStyle(shade(bandCol, 0.92 * tint)); g.fillRect(bx - 9, by, 18, 74)
    g.fillStyle(shade(0xf6ebd3, tint))
    for (let i = 0; i < 4; i++) g.fillRect(bx - 5, by + 8 + i * 16, 10, 7)
    g.fillStyle(shade(0x231a16, tint), 0.25); g.fillRect(bx + 5, by, 4, 74)
  }
}

/**
 * Disorder pass: the lived-in Indonesian look. Faded paint patches,
 * moss/stain streaks from the roofline, exposed brick, graffiti
 * scribbles near the base, facade cable droops, jemuran lines and a
 * seng lean-to extension. Deterministic per building. Landmarks
 * (dome/gonjong) stay clean; the resto is drawn elsewhere and stays
 * tidy so it contrasts with the messy surroundings.
 */
function grime(g: G, b: BSpec, rand: () => number, tint: number): void {
  if (b.kind === 'dome' || b.kind === 'musholla' || b.kind === 'gonjong') return
  const tall = b.h >= 200
  for (const face of ['s', 'e'] as Face[]) {
    const u0 = face === 's' ? b.x0 : b.y0
    const u1 = face === 's' ? b.x1 : b.y1
    const base = face === 's' ? 0.78 : 0.62
    // faded / repainted paint patches, slightly off-hue rectangles
    const patches = tall ? 2 : 3
    for (let i = 0; i < patches; i++) {
      if (rand() > 0.72) continue
      const u = u0 + rand() * Math.max(0.2, u1 - u0 - 0.9)
      const z = 14 + rand() * Math.max(10, b.h - 60)
      const col = [0xe8dcc0, 0xd8c8a8, 0xcfe0d8, 0xe8d0c0][Math.floor(rand() * 4)] ?? 0xe8dcc0
      quad(g, b, face, u, u + 0.5 + rand() * 0.7, z, z + 22 + rand() * 40, shade(col, base * tint), 0.32)
    }
    // moss + rain stain streaks bleeding down from the roofline / sills
    const streaks = tall ? 5 : 8
    for (let i = 0; i < streaks; i++) {
      const u = u0 + 0.08 + rand() * Math.max(0.1, u1 - u0 - 0.24)
      const zTop = rand() > 0.45 ? b.h - 6 : 30 + rand() * Math.max(8, b.h - 60)
      const len = 18 + rand() * 52
      const mossy = rand() > 0.55
      quad(g, b, face, u, u + 0.07 + rand() * 0.1, Math.max(2, zTop - len), zTop,
        shade(mossy ? 0x4a6a3e : 0x5a5044, base * tint), mossy ? 0.3 : 0.24)
    }
    // exposed brick where plaster fell off (low on the wall)
    if (!tall && rand() > 0.45) {
      const u = u0 + 0.15 + rand() * Math.max(0.15, u1 - u0 - 0.85)
      const z = 6 + rand() * 26
      quad(g, b, face, u, u + 0.55, z, z + 20, shade(0x9e5a42, base * tint), 0.85)
      for (let r = 1; r < 4; r++) {
        faceLine(g, b, face, u, z + r * 5, u + 0.55, z + r * 5, shade(0xd8c8b0, base * tint), 0.6, 1.3)
      }
      for (let cIdx = 0; cIdx < 3; cIdx++) {
        faceLine(g, b, face, u + 0.14 + cIdx * 0.15, z, u + 0.14 + cIdx * 0.15, z + 20, shade(0xd8c8b0, base * tint), 0.45, 1.2)
      }
    }
    // graffiti / coretan scribbles near the base
    if (!tall && face === 's' && rand() > 0.4) {
      const col = [0x2e6ab8, 0xd83a2e, 0x2a2a2a, 0x7a4f9e][Math.floor(rand() * 4)] ?? 0x2a2a2a
      let u = u0 + 0.25 + rand() * Math.max(0.1, u1 - u0 - 1.2)
      let z = 12 + rand() * 16
      g.lineStyle(2.2, shade(col, tint), 0.62)
      g.beginPath()
      const [sx, sy] = pt(b, face, u, z); g.moveTo(sx, sy)
      for (let i = 0; i < 7; i++) {
        u += 0.09 + rand() * 0.1; z += (rand() - 0.5) * 15
        z = Math.max(5, Math.min(38, z))
        const [x, y] = pt(b, face, u, z); g.lineTo(x, y)
      }
      g.strokePath()
    }
    // drooping service cable across the facade
    if (rand() > 0.42) {
      const z = b.h - 18 - rand() * 26
      g.lineStyle(1.7, shade(0x231a16, tint), 0.55)
      g.beginPath()
      for (let i = 0; i <= 8; i++) {
        const t = i / 8
        const [x, y] = pt(b, face, u0 + (u1 - u0) * t, z - Math.sin(t * Math.PI) * (7 + rand() * 4))
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y)
      }
      g.strokePath()
    }
  }
  // jemuran line strung across the south facade (houses + ruko)
  if (b.h <= 190 && rand() > 0.42) {
    const z = Math.min(b.h - 22, 74 + rand() * 30)
    const u0 = b.x0 + 0.25; const u1 = b.x1 - 0.25
    g.lineStyle(1.6, shade(0x4a4238, tint), 0.8)
    g.beginPath()
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      const [x, y] = pt(b, 's', u0 + (u1 - u0) * t, z - Math.sin(t * Math.PI) * 6)
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y)
    }
    g.strokePath()
    const cols = [0xe0483a, 0xf2c14e, 0x4a90c2, 0xf6ebd3, 0x7ab86a, 0xf28ab0]
    const n = 3 + Math.floor(rand() * 3)
    for (let i = 0; i < n; i++) {
      const t = 0.14 + (0.72 * i) / Math.max(1, n - 1) + (rand() - 0.5) * 0.05
      const [x, y] = pt(b, 's', u0 + (u1 - u0) * t, z - Math.sin(t * Math.PI) * 6)
      g.fillStyle(shade(cols[Math.floor(rand() * cols.length)] ?? 0xe0483a, tint), 0.92)
      g.fillRoundedRect(x - 5.5, y, 11, 13 + rand() * 8, 2.5)
      g.fillStyle(shade(0x231a16, tint), 0.13); g.fillRoundedRect(x - 5.5, y + 11, 11, 3, 1.5)
    }
  }
  // seng lean-to extension against the south face: sloped corrugated
  // roof on crooked posts, crates + karung underneath
  if (b.h <= 170 && b.kind !== 'shop' && rand() > 0.5) {
    const w = Math.min(1.5, (b.x1 - b.x0) * 0.55)
    const lx = rand() > 0.5 ? b.x0 + 0.12 : b.x1 - w - 0.12
    const roofCol = rand() > 0.3 ? 0x9aa4ac : 0x2e6ab8
    slab(g, lx - 0.05, b.y1 + 0.02, lx + w + 0.05, b.y1 + 0.72, 1.1, 0x141a12, 0.18)
    poly(g, [[px(lx, b.y1), py(lx, b.y1, 56)], [px(lx + w, b.y1), py(lx + w, b.y1, 56)],
      [px(lx + w, b.y1 + 0.68), py(lx + w, b.y1 + 0.68, 42)], [px(lx, b.y1 + 0.68), py(lx, b.y1 + 0.68, 42)]],
      shade(roofCol, 0.95 * tint))
    g.lineStyle(1.3, shade(roofCol, 0.68 * tint), 0.8)
    for (let i = 1; i < 7; i++) {
      const u = lx + (w / 7) * i
      g.lineBetween(px(u, b.y1), py(u, b.y1, 56), px(u, b.y1 + 0.68), py(u, b.y1 + 0.68, 42))
    }
    for (const u of [lx + 0.08, lx + w - 0.08]) {
      g.lineStyle(3, shade(0x6a5238, tint))
      g.lineBetween(px(u, b.y1 + 0.62), py(u, b.y1 + 0.62, 0), px(u, b.y1 + 0.62) + (rand() - 0.5) * 4, py(u, b.y1 + 0.62, 43))
    }
    crate(g, lx + 0.12, b.y1 + 0.3, 0.42, 0xb08954, tint)
    if (rand() > 0.45) crate(g, lx + w - 0.55, b.y1 + 0.34, 0.4, 0x7ab86a, tint)
    const [kx, ky] = [px(lx + w / 2, b.y1 + 0.5), py(lx + w / 2, b.y1 + 0.5)]
    g.fillStyle(shade(0xd8c8a8, tint)); g.fillEllipse(kx, ky - 8, 20, 15) // karung sack
    g.fillStyle(shade(0xb8a888, tint)); g.fillEllipse(kx, ky - 14, 12, 7)
  }
}

export function drawBuilding(g: G, b: BSpec, night: boolean, tint = 1): void {
  const rand = seedRand(b)
  // contact shadow / AO footprint
  slab(g, b.x0 - 0.18, b.y0 - 0.05, b.x1 + 0.34, b.y1 + 0.4, 0.9, 0x16240f, 0.2)
  box(g, b.x0, b.y0, b.x1, b.y1, 0, b.h, shade(b.wall, tint))
  speckle(g, b, 's', rand, tint, b.h)
  speckle(g, b, 'e', rand, tint, b.h)
  facadeTrim(g, b, tint)
  windowsAll(g, b, night, rand, tint)
  if (b.kind === 'shop' || b.kind === 'ruko') shopfront(g, b, night, rand, tint)
  else if (b.kind !== 'flat' && b.kind !== 'dome' && b.kind !== 'musholla' && b.h <= 150) doorPorch(g, b, rand, tint)
  if (b.kind === 'ruko' || (b.kind === 'flat' && b.h >= 150)) signBand(g, b, night, rand, tint)
  grime(g, b, rand, tint)
  landmarkProps(g, b, rand, tint)
  if (b.kind === 'flat' || b.kind === 'ruko') flatRoof(g, b, rand, tint)
  else if (b.kind === 'dome' || b.kind === 'musholla') domeRoof(g, b, night, tint)
  else if (b.kind === 'gonjong') gonjongRoof(g, b, rand, tint)
  else hipRoof(g, b, rand, tint)
}
