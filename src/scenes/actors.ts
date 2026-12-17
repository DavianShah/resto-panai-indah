import Phaser from 'phaser'
import { px, py, shade } from './iso'

/**
 * Scale system (world px, tile = 64x32):
 * person 52 tall (door ~64, table top 36, etalase glass top 96)
 * motorbike 1.48 tiles long, 0.44 wide, body 28 tall, wheel r7.5,
 * rider helmet centre z52 — clearly smaller than the car (compact
 * hatchback 1.96 tiles long, 0.84 tile wide, 44 tall, lane margin).
 * Palette is desaturated toward city colours so movers blend in.
 */
export interface PersonOpts {
  skin?: number; hair?: number; bob?: number; scale?: number; seated?: boolean
  hijab?: number | undefined; peci?: boolean; cap?: number | undefined; apron?: boolean
  pants?: number; walk?: number; facing?: 1 | -1; light?: number
}
export const SKINS = [0xc98a5a, 0xb87a4e, 0xa86a42, 0xd69a68]
export const SHIRTS = [0x8a6a8e, 0x4a7a72, 0xb0704a, 0x6a7a4a, 0x94586a, 0x4a6a82, 0xb89a4a, 0x7a7a72]
export const PANTS = [0x3d4450, 0x4a4038, 0x2e3a4a, 0x5a5248, 0x37424a]

function fp(g: Phaser.GameObjects.Graphics, pts: [number, number][]): void {
  g.beginPath(); g.moveTo(pts[0]?.[0] ?? 0, pts[0]?.[1] ?? 0)
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]?.[0] ?? 0, pts[i]?.[1] ?? 0)
  g.closePath(); g.fillPath()
}
function limb(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number,
  x2: number, y2: number, w: number, color: number): void {
  g.lineStyle(w, color); g.lineBetween(x0, y0, x1, y1); g.lineBetween(x1, y1, x2, y2)
}

export function person(g: Phaser.GameObjects.Graphics, gx: number, gy: number, shirt: number,
  opts: PersonOpts = {}): void {
  const s = opts.scale ?? 1
  const f = opts.facing ?? 1
  const L = opts.light ?? 1
  const c = (col: number) => shade(col, L)
  const x = px(gx, gy); const y = py(gx, gy)
  const skin = opts.skin ?? SKINS[Math.abs(Math.round(gx * 7 + gy * 3)) % SKINS.length] ?? 0xc98a5a
  const pants = opts.pants ?? PANTS[Math.abs(Math.round(gx * 5 + gy)) % PANTS.length] ?? 0x3d4450
  const walk = opts.walk
  const swing = walk !== undefined ? Math.sin(walk) : 0
  const bob = (opts.bob ?? 0) + (walk !== undefined ? Math.abs(Math.cos(walk)) * 1.6 * s : 0)
  g.fillStyle(0x1c2430, 0.26); g.fillEllipse(x + 2 * s, y + 2, 24 * s, 8 * s)
  const hipY = y - (opts.seated ? 17 : 24) * s + bob
  const shoulderY = hipY - 17 * s
  if (opts.seated) {
    limb(g, x - 3 * s, hipY, x + 7 * s * f, hipY + 3 * s, x + 7 * s * f, y - 1, 5.5 * s, c(pants))
    limb(g, x + 3 * s, hipY, x + 10 * s * f, hipY + 4 * s, x + 10 * s * f, y - 1, 5.5 * s, c(shade(pants, 0.85)))
    g.fillStyle(c(0x2a2a30)); g.fillEllipse(x + 9 * s * f, y, 8 * s, 4 * s)
  } else {
    for (const side of [-1, 1] as const) {
      const ph = swing * side
      const footX = x + (ph * 8 + side * 2) * s
      const footY = y - Math.max(0, Math.cos(walk ?? 0) * side) * (walk !== undefined ? 3.5 : 0) * s
      limb(g, x + side * 3.5 * s, hipY, x + (ph * 4 + side * 3) * s, (hipY + footY) / 2, footX, footY - 1,
        6 * s, c(side < 0 ? shade(pants, 0.85) : pants))
      g.fillStyle(c(0x2a2a30)); g.fillEllipse(footX + 2 * s * f, footY, 8 * s, 3.6 * s)
    }
  }
  // far arm, torso (slight taper + shaded side), near arm
  const armSwing = opts.seated ? 0.25 : -swing * 0.8
  limb(g, x - 6 * s, shoulderY + 3 * s, x + (-8 + armSwing * 5) * s, shoulderY + 11 * s,
    x + (-7 + armSwing * 8) * s, shoulderY + 19 * s, 4.6 * s, c(shade(shirt, 0.8)))
  g.fillStyle(c(shirt))
  fp(g, [
    [x - 7.5 * s, shoulderY], [x + 7.5 * s, shoulderY],
    [x + 6.5 * s, hipY + 3 * s], [x - 6.5 * s, hipY + 3 * s],
  ])
  g.fillStyle(c(shade(shirt, 0.82)))
  fp(g, [
    [x + 2 * s, shoulderY], [x + 7.5 * s, shoulderY],
    [x + 6.5 * s, hipY + 3 * s], [x + 2 * s, hipY + 3 * s],
  ])
  if (opts.apron) {
    g.fillStyle(c(0xe8e0cc))
    fp(g, [
      [x - 5 * s, shoulderY + 5 * s], [x + 5 * s, shoulderY + 5 * s],
      [x + 5.5 * s, hipY + 3 * s], [x - 5.5 * s, hipY + 3 * s],
    ])
  }
  limb(g, x + 6 * s, shoulderY + 3 * s, x + (8 - armSwing * 5) * s, shoulderY + 11 * s,
    x + (7 - armSwing * 8) * s, opts.seated ? shoulderY + 15 * s : shoulderY + 19 * s, 4.6 * s, c(shirt))
  g.fillStyle(c(skin)); g.fillCircle(x + (7 - armSwing * 8) * s, shoulderY + (opts.seated ? 15 : 19) * s, 2.6 * s)
  // head + hair / hijab / peci / cap
  const headY = shoulderY - 8 * s
  if (opts.hijab !== undefined) {
    g.fillStyle(c(opts.hijab))
    g.fillEllipse(x, headY + 3 * s, 19 * s, 24 * s)
    g.fillStyle(c(skin)); g.fillEllipse(x + 1.5 * s * f, headY, 11.5 * s, 13 * s)
    g.fillStyle(c(shade(opts.hijab, 0.85))); g.fillEllipse(x, headY - 5.5 * s, 15 * s, 9 * s)
  } else {
    g.fillStyle(c(skin)); g.fillCircle(x, headY, 7.6 * s)
    g.fillStyle(c(opts.hair ?? 0x2a2118))
    g.fillEllipse(x - 0.5 * s, headY - 3.6 * s, 15.4 * s, 9.5 * s)
    if (opts.peci) { g.fillStyle(c(0x23272e)); g.fillRoundedRect(x - 6.5 * s, headY - 11 * s, 13 * s, 7 * s, 2 * s) }
    if (opts.cap !== undefined) {
      g.fillStyle(c(opts.cap)); g.fillEllipse(x, headY - 5 * s, 16 * s, 9 * s)
      g.fillEllipse(x + 8 * s * f, headY - 3.4 * s, 10 * s, 3.6 * s)
    }
  }
  g.fillStyle(0x241c14, 0.85); g.fillCircle(x + 3.4 * s * f, headY + 0.5 * s, 1.05 * s)
}


/**
 * Vehicles in true isometric projection. Local frame: u = tiles along
 * travel direction (forward +), v = tiles across (+ toward camera-near
 * side), z = px height. Axis 'x': main road along gx, screen slope
 * (+32,+16)/tile. Axis 'y': cross road along gy, slope (-32,+16)/tile.
 * Every point goes through px/py, so the body axis is exactly parallel
 * to the road — no sideways "drifting" look.
 */
type Axis = 'x' | 'y'
type Pt = [number, number, number]
function frame(gx: number, gy: number, dir: 1 | -1, axis: Axis) {
  return (u: number, v: number, z: number): [number, number] => {
    const a = axis === 'x' ? gx + dir * u : gx + v
    const b = axis === 'x' ? gy + v : gy + dir * u
    return [px(a, b), py(a, b, z)]
  }
}
function polyP(g: Phaser.GameObjects.Graphics, P: ReturnType<typeof frame>, pts: Pt[],
  color: number, alpha = 1): void {
  g.fillStyle(color, alpha)
  g.beginPath()
  pts.forEach(([u, v, z], i) => { const [x, y] = P(u, v, z); if (i === 0) g.moveTo(x, y); else g.lineTo(x, y) })
  g.closePath(); g.fillPath()
}
function lineP(g: Phaser.GameObjects.Graphics, P: ReturnType<typeof frame>, a: Pt, b: Pt,
  w: number, color: number, alpha = 1): void {
  const [x0, y0] = P(...a); const [x1, y1] = P(...b)
  g.lineStyle(w, color, alpha); g.lineBetween(x0, y0, x1, y1)
}
/** Wheel in the vertical plane of travel: ellipse stretched along axis. */
function wheelIso(g: Phaser.GameObjects.Graphics, P: ReturnType<typeof frame>, u: number,
  v: number, r: number, rot: number, L: number): void {
  const ru = r / 35.8 // px radius -> tiles along axis (1 tile = 35.8 screen px)
  const disc = (scale: number, color: number): void => {
    const pts: Pt[] = []
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      pts.push([u + Math.cos(a) * ru * scale, v, r + Math.sin(a) * r * scale])
    }
    polyP(g, P, pts, color)
  }
  disc(1, shade(0x22262c, L))
  disc(0.62, shade(0x9aa2ac, L))
  for (let i = 0; i < 3; i++) {
    const a = rot + (i * Math.PI) / 3
    lineP(g, P, [u - Math.cos(a) * ru * 0.58, v, r - Math.sin(a) * r * 0.58],
      [u + Math.cos(a) * ru * 0.58, v, r + Math.sin(a) * r * 0.58], Math.max(1.4, r * 0.16), shade(0x6a727c, L))
  }
  disc(0.2, shade(0xd8dce0, L))
}
/** Extruded side profile: far face, top strips, visible end, near face. */
function extrude(g: Phaser.GameObjects.Graphics, P: ReturnType<typeof frame>, profile: [number, number][],
  halfW: number, dir: 1 | -1, colors: { near: number; top: number; far: number; end: number }): void {
  polyP(g, P, profile.map(([u, z]) => [u, -halfW, z] as Pt), colors.far)
  // top strips between consecutive profile points above the sill
  for (let i = 0; i < profile.length - 1; i++) {
    const [u0, z0] = profile[i] ?? [0, 0]; const [u1, z1] = profile[i + 1] ?? [0, 0]
    if (Math.min(z0, z1) < 18) continue
    polyP(g, P, [[u0, -halfW, z0], [u1, -halfW, z1], [u1, halfW, z1], [u0, halfW, z0]], colors.top)
  }
  // end face pointing toward camera (+grid axis): u = dir * extreme
  const us = profile.map(([u]) => u)
  const endU = dir === 1 ? Math.max(...us) : Math.min(...us)
  const endZs = profile.filter(([u]) => Math.abs(u - endU) < 0.35).map(([, z]) => z)
  const zTop = Math.max(...endZs); const zBot = Math.min(...endZs)
  polyP(g, P, [[endU, -halfW, zTop], [endU, halfW, zTop], [endU, halfW, zBot], [endU, -halfW, zBot]], colors.end)
  polyP(g, P, profile.map(([u, z]) => [u, halfW, z] as Pt), colors.near)
}

export function bike(g: Phaser.GameObjects.Graphics, gx: number, gy: number, dir: 1 | -1,
  color: number, night: boolean, parked = false, t = 0, axis: Axis = 'x'): void {
  const P = frame(gx, gy, dir, axis)
  const L = night ? 0.74 : 1
  const c = (col: number) => shade(col, L)
  const bob = parked ? 0 : Math.sin(t * 22 + gx) * 0.5
  const rot = parked ? 0.6 : t * 9
  // Compact matic proportions (Tanaka: bike read bigger than the car):
  // 1.48 tiles long x 0.44 wide, body top z28 (leg shield), seat z26,
  // bars z32.5, mirror z40.5, rider helmet centre z52 like a standing
  // person — vs car 1.96 long x 0.84 wide x 44 tall.
  polyP(g, P, [[-0.74, -0.16, 0], [0.74, -0.16, 0], [0.74, 0.22, 0], [-0.74, 0.22, 0]], 0x1c2430, 0.3)
  if (night && !parked) {
    polyP(g, P, [[0.68, -0.07, 2], [2.4, -0.42, 0], [2.4, 0.42, 0], [0.68, 0.13, 2]], 0xffe9b0, 0.18)
  }
  wheelIso(g, P, -0.53, 0, 7.5, rot, L)
  wheelIso(g, P, 0.53, 0, 7.5, rot, L)
  const B = (pts: [number, number][], v: number, col: number) =>
    polyP(g, P, pts.map(([u, z]) => [u, v, z + bob] as Pt), col)
  // rear cowl (far then near plane) + leg shield, seat top, floorboard, exhaust
  B([[-0.68, 21], [-0.18, 22], [-0.09, 12], [-0.52, 11]], -0.06, c(shade(color, 0.72)))
  B([[-0.68, 21], [-0.18, 22], [-0.09, 12], [-0.52, 11]], 0.07, c(shade(color, 0.9)))
  B([[0.36, 28], [0.58, 22], [0.48, 9], [0.25, 11], [0.28, 22]], 0.07, c(color))
  polyP(g, P, [[-0.62, -0.11, 25.5 + bob], [0.06, -0.11, 26.5 + bob], [0.06, 0.11, 26.5 + bob], [-0.62, 0.11, 25.5 + bob]], c(0x2a2e34))
  polyP(g, P, [[-0.25, -0.12, 11.5 + bob], [0.3, -0.12, 11.5 + bob], [0.3, 0.12, 11.5 + bob], [-0.25, 0.12, 11.5 + bob]], c(0x3a4048))
  lineP(g, P, [-0.1, 0.13, 8 + bob], [-0.6, 0.13, 6.5 + bob], 3.2, c(0xb8bec6))
  lineP(g, P, [0.48, 0.04, 11 + bob], [0.41, 0.04, 31 + bob], 2.6, c(0x3a4048))
  lineP(g, P, [0.41, -0.16, 32.5 + bob], [0.41, 0.18, 32.5 + bob], 2.4, c(0x2a2e34))
  lineP(g, P, [0.41, 0.07, 32.5 + bob], [0.35, 0.15, 39 + bob], 1.8, c(0x2a2e34))
  const [mx, my] = P(0.34, 0.16, 40.5 + bob)
  g.fillStyle(c(0xc8d4dc)); g.fillEllipse(mx, my, 7, 4.5)
  const [hx, hy] = P(0.57, 0.06, 24 + bob)
  g.fillStyle(night && !parked ? 0xfff2c0 : c(0xf2e8c8)); g.fillEllipse(hx, hy, 6, 7.5)
  if (night && !parked) { const [tx, ty] = P(-0.69, 0.07, 19 + bob); g.fillStyle(0xff5a4a, 0.85); g.fillCircle(tx, ty, 2.2) }
  if (parked) { lineP(g, P, [-0.07, 0.04, 9], [-0.2, 0.25, 0], 2.2, c(0x3a4048)); return }
  // rider seated along the axis: hip on the seat, knee forward, foot on
  // the floorboard, leaning torso, arm reaching down to the grip
  const shirt = SHIRTS[Math.abs(Math.round(gx * 3 + gy)) % SHIRTS.length] ?? 0x4a6a82
  const limbP = (a: Pt, b: Pt, d: Pt, w: number, col: number) => { lineP(g, P, a, b, w, col); lineP(g, P, b, d, w, col) }
  limbP([-0.3, 0.1, 28 + bob], [0.01, 0.15, 22 + bob], [-0.01, 0.16, 12 + bob], 5, c(0x37424a))
  polyP(g, P, [[-0.37, 0.12, 29 + bob], [-0.1, 0.12, 44 + bob], [0.1, 0.12, 42 + bob], [-0.06, 0.12, 28 + bob]], c(shirt))
  polyP(g, P, [[-0.1, -0.1, 44 + bob], [0.1, -0.1, 42 + bob], [0.1, 0.12, 42 + bob], [-0.1, 0.12, 44 + bob]], c(shade(shirt, 0.85)))
  limbP([0.04, 0.14, 40 + bob], [0.24, 0.18, 36 + bob], [0.4, 0.18, 32.5 + bob], 4, c(shirt))
  const [gx2, gy2] = P(0.4, 0.18, 32.5 + bob)
  g.fillStyle(c(0xc98a5a)); g.fillCircle(gx2, gy2, 2.2)
  const [headX, headY] = P(0.01, 0.01, 52 + bob)
  const [fwdX, fwdY] = P(0.24, 0.01, 52 + bob)
  const fl = Math.hypot(fwdX - headX, fwdY - headY) || 1
  const fx = (fwdX - headX) / fl; const fy = (fwdY - headY) / fl
  g.fillStyle(c(color)); g.fillCircle(headX, headY, 7)
  g.fillStyle(c(shade(color, 0.8))); g.fillEllipse(headX, headY + 4, 14, 5.5)
  g.fillStyle(0x2a343e, 0.9); g.fillEllipse(headX + fx * 4, headY + fy * 4, 7, 4.5)
}

export function car(g: Phaser.GameObjects.Graphics, gx: number, gy: number, dir: 1 | -1,
  color: number, night: boolean, t = 0, axis: Axis = 'x'): void {
  const P = frame(gx, gy, dir, axis)
  const L = night ? 0.74 : 1
  const c = (col: number) => shade(col, L)
  const bob = Math.sin(t * 18 + gx * 2 + gy) * 0.5
  // Compact hatchback proportions (TheoTown-like): 1.96 tiles long,
  // 0.84 tile wide, 44 tall — short body, stubby taller cabin, so it
  // reads small and sits in its lane with margin, not stretched flat.
  polyP(g, P, [[-1.04, -0.46, 0], [1.04, -0.46, 0], [1.04, 0.52, 0], [-1.04, 0.52, 0]], 0x1c2430, 0.3)
  if (night) polyP(g, P, [[0.98, -0.34, 2], [3.2, -0.7, 0], [3.2, 0.7, 0], [0.98, 0.38, 2]], 0xffe9b0, 0.16)
  wheelIso(g, P, -0.62, -0.37, 10.5, t * 7, L)
  wheelIso(g, P, 0.62, -0.37, 10.5, t * 7, L)
  const body: [number, number][] = [
    [-0.98, 10 + bob], [-0.96, 24 + bob], [-0.64, 28 + bob], [0.56, 28 + bob],
    [0.92, 22 + bob], [0.98, 13 + bob], [0.89, 9 + bob], [-0.89, 9 + bob],
  ]
  extrude(g, P, body, 0.42, dir, {
    near: c(color), top: c(shade(color, 1.08)), far: c(shade(color, 0.66)), end: c(shade(color, 0.84)),
  })
  const cabin: [number, number][] = [
    [-0.58, 28 + bob], [-0.34, 44 + bob], [0.3, 44 + bob], [0.58, 28 + bob],
  ]
  extrude(g, P, cabin, 0.36, dir, {
    near: c(shade(color, 0.94)), top: c(shade(color, 1.1)), far: c(shade(color, 0.62)), end: c(night ? 0x5a7a92 : 0xa8c8d8),
  })
  // glass on near side + reflection stripe
  const glass = c(night ? 0x5a7a92 : 0xa8c8d8)
  polyP(g, P, [[-0.46, 0.37, 30 + bob], [-0.3, 0.37, 42 + bob], [-0.03, 0.37, 42 + bob], [-0.03, 0.37, 30 + bob]], glass)
  polyP(g, P, [[0.03, 0.37, 30 + bob], [0.03, 0.37, 42 + bob], [0.27, 0.37, 42 + bob], [0.46, 0.37, 30 + bob]], glass)
  polyP(g, P, [[-0.37, 0.38, 42 + bob], [-0.25, 0.38, 42 + bob], [-0.39, 0.38, 30 + bob], [-0.48, 0.38, 30 + bob]], 0xffffff, night ? 0.05 : 0.22)
  // door line, side stripe, handle on near face
  lineP(g, P, [0, 0.43, 28 + bob], [0, 0.43, 11 + bob], 1.6, c(shade(color, 0.72)))
  lineP(g, P, [-0.86, 0.43, 19 + bob], [0.9, 0.43, 19 + bob], 1.6, c(shade(color, 0.78)))
  lineP(g, P, [0.09, 0.44, 25 + bob], [0.26, 0.44, 25 + bob], 3, c(shade(color, 0.65)))
  wheelIso(g, P, -0.62, 0.42, 10.5, t * 7, L)
  wheelIso(g, P, 0.62, 0.42, 10.5, t * 7, L)
  // lights on the visible end + near corners, plate
  const endU = dir === 1 ? 0.98 : -0.98
  const front = dir === 1
  const [lx, ly] = P(endU, 0.25, 19 + bob)
  g.fillStyle(front ? (night ? 0xfff2c0 : c(0xf2e8c8)) : (night ? 0xff5a4a : c(0xb83a32)))
  g.fillEllipse(lx, ly, 7, 6)
  const [lx2, ly2] = P(endU, -0.25, 19 + bob)
  g.fillEllipse(lx2, ly2, 7, 6)
  const [pxx, pyy] = P(endU, 0, 11 + bob)
  g.fillStyle(c(0xe8e8e8)); g.fillRect(pxx - 5, pyy - 3, 10, 6)
}

/** Vehicle on the cross road: same iso car, length along gy. */
export function isoVehicle(g: Phaser.GameObjects.Graphics, gx: number, gy: number, dir: 1 | -1,
  color: number, night: boolean, t = 0): void {
  car(g, gx, gy, dir, color, night, t, 'y')
}
