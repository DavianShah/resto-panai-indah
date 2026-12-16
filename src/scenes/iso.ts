import Phaser from 'phaser'

/** Isometric projection helpers. gx = east (right-down), gy = south (left-down). */
export const ISO = { ox: 480, oy: 64, tw: 64, th: 32 }
export function px(gx: number, gy: number): number { return ISO.ox + (gx - gy) * (ISO.tw / 2) }
export function py(gx: number, gy: number, z = 0): number { return ISO.oy + (gx + gy) * (ISO.th / 2) - z }

export function shade(color: number, f: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 255) * f))
  const g = Math.min(255, Math.round(((color >> 8) & 255) * f))
  const b = Math.min(255, Math.round((color & 255) * f))
  return (r << 16) | (g << 8) | b
}

export function poly(g: Phaser.GameObjects.Graphics, pts: [number, number][], color: number, alpha = 1): void {
  g.fillStyle(color, alpha)
  g.beginPath()
  const first = pts[0] ?? [0, 0]
  g.moveTo(first[0], first[1])
  for (let i = 1; i < pts.length; i++) { const pt = pts[i] ?? [0, 0]; g.lineTo(pt[0], pt[1]) }
  g.closePath()
  g.fillPath()
}

/** Flat diamond tile / slab top between grid corners. */
export function slab(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, z: number, color: number, alpha = 1): void {
  poly(g, [[px(x0, y0), py(x0, y0, z)], [px(x1, y0), py(x1, y0, z)], [px(x1, y1), py(x1, y1, z)], [px(x0, y1), py(x0, y1, z)]], color, alpha)
}

/** Iso box: top + south face (gy=y1) + east face (gx=x1). */
export function box(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, color: number): void {
  poly(g, [[px(x0, y1), py(x0, y1, z1)], [px(x1, y1), py(x1, y1, z1)], [px(x1, y1), py(x1, y1, z0)], [px(x0, y1), py(x0, y1, z0)]], shade(color, 0.78))
  poly(g, [[px(x1, y0), py(x1, y0, z1)], [px(x1, y1), py(x1, y1, z1)], [px(x1, y1), py(x1, y1, z0)], [px(x1, y0), py(x1, y0, z0)]], shade(color, 0.62))
  slab(g, x0, y0, x1, y1, z1, color)
}

/** Wall along gx at fixed gy (north wall, faces south). */
export function wallX(g: Phaser.GameObjects.Graphics, x0: number, x1: number, gy: number, z0: number, z1: number, color: number): void {
  poly(g, [[px(x0, gy), py(x0, gy, z1)], [px(x1, gy), py(x1, gy, z1)], [px(x1, gy), py(x1, gy, z0)], [px(x0, gy), py(x0, gy, z0)]], color)
}
/** Wall along gy at fixed gx (west wall, faces east). */
export function wallY(g: Phaser.GameObjects.Graphics, y0: number, y1: number, gx: number, z0: number, z1: number, color: number): void {
  poly(g, [[px(gx, y0), py(gx, y0, z1)], [px(gx, y1), py(gx, y1, z1)], [px(gx, y1), py(gx, y1, z0)], [px(gx, y0), py(gx, y0, z0)]], color)
}

export function tree(g: Phaser.GameObjects.Graphics, gx: number, gy: number, s = 1): void {
  const x = px(gx, gy); const y = py(gx, gy)
  g.fillStyle(0x231a16, 0.18); g.fillEllipse(x, y + 2, 30 * s, 10 * s)
  g.fillStyle(0x6a4526); g.fillRect(x - 3 * s, y - 26 * s, 6 * s, 26 * s)
  g.fillStyle(0x8a6238); g.fillRect(x - 3 * s, y - 26 * s, 2.4 * s, 26 * s)
  // pixel-cluster canopy: deterministic blocks, lit top-left, dark bottom-right
  let seed = Math.round((gx + 40) * 131 + (gy + 40) * 197) * 2654435761 >>> 0
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2; const r = Math.sqrt(rnd())
    const bx = x + Math.cos(a) * r * 21 * s; const by = y - 42 * s + Math.sin(a) * r * 17 * s
    const lit = (bx - x) / s + (by - (y - 42 * s)) / s < -4
    g.fillStyle(lit ? 0x77b356 : rnd() > 0.5 ? 0x4f8a3e : 0x3a6e30)
    g.fillRect(bx, by, 6 * s, 6 * s)
  }
  g.fillStyle(0x8fc46a); g.fillRect(x - 12 * s, y - 56 * s, 7 * s, 7 * s); g.fillRect(x - 4 * s, y - 60 * s, 6 * s, 6 * s)
}
