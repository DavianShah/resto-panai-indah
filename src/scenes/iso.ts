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

export function tree(g: Phaser.GameObjects.Graphics, gx: number, gy: number, s = 1, lod = 1): void {
  const x = px(gx, gy); const y = py(gx, gy)
  if (lod === 0) {
    // Low-detail tier (city-wide zoom): the 38 leaf blobs are well under
    // one screen pixel there, so they cost ~50 draw commands each to
    // render nothing. Shadow, trunk and two canopy masses read the same.
    g.fillStyle(0x231a16, 0.18); g.fillEllipse(x, y + 2, 30 * s, 10 * s)
    poly(g, [[x - 3.2 * s, y], [x + 3.2 * s, y], [x + 1.8 * s, y - 27 * s], [x - 1.8 * s, y - 27 * s]], 0x6a4526)
    g.fillStyle(0x3f7034); g.fillEllipse(x - 1 * s, y - 42 * s, 44 * s, 32 * s)
    g.fillStyle(0x5da244); g.fillEllipse(x - 6 * s, y - 48 * s, 26 * s, 17 * s)
    return
  }
  g.fillStyle(0x231a16, 0.18); g.fillEllipse(x, y + 2, 30 * s, 10 * s)
  // tapered trunk + two branch strokes into the canopy
  poly(g, [[x - 3.2 * s, y], [x + 3.2 * s, y], [x + 1.8 * s, y - 27 * s], [x - 1.8 * s, y - 27 * s]], 0x6a4526)
  poly(g, [[x - 3.2 * s, y], [x - 0.8 * s, y], [x - 0.6 * s, y - 27 * s], [x - 1.8 * s, y - 27 * s]], 0x8a6238)
  g.lineStyle(2.6 * s, 0x6a4526)
  g.lineBetween(x, y - 24 * s, x - 11 * s, y - 38 * s)
  g.lineBetween(x, y - 25 * s, x + 10 * s, y - 40 * s)
  // clustered-ellipse canopy (softened from 6px pixel blocks): dark base
  // mass, then deterministic blobs graded lit top-left -> dark bottom-right
  let seed = Math.round((gx + 40) * 131 + (gy + 40) * 197) * 2654435761 >>> 0
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
  const cy = y - 42 * s
  g.fillStyle(0x33592a); g.fillEllipse(x + 2 * s, cy + 3 * s, 46 * s, 34 * s)
  g.fillStyle(0x3f7034); g.fillEllipse(x - 2 * s, cy, 42 * s, 31 * s)
  for (let i = 0; i < 38; i++) {
    const a = rnd() * Math.PI * 2; const r = Math.sqrt(rnd())
    const bx = x + Math.cos(a) * r * 19 * s; const by = cy + Math.sin(a) * r * 15 * s
    const litScore = ((bx - x) + (by - cy)) / s // negative = top-left, lit
    const tone = litScore < -13 ? 0x7ab85c : litScore < -4 ? 0x5da244
      : litScore < 6 ? (rnd() > 0.5 ? 0x4f8a3e : 0x457a36) : 0x38652e
    const w = (9 + (i % 4) * 1.7) * s
    g.fillStyle(tone, 0.94); g.fillEllipse(bx, by, w, w * 0.74)
  }
  g.fillStyle(0x8fc46a, 0.9)
  g.fillEllipse(x - 10 * s, cy - 13 * s, 13 * s, 8 * s)
  g.fillEllipse(x - 1 * s, cy - 16 * s, 11 * s, 7 * s)
}
