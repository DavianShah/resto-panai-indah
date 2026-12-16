import Phaser from 'phaser'

type G = Phaser.GameObjects.Graphics

/**
 * Distant skyscraper skyline backdrop (reference photos: kampung roofs
 * in front, apartment towers + glass skyscrapers hazed behind).
 *
 * Perf: this used to re-tessellate ~1000 window rects into a Graphics
 * object every frame. Now the skyline is baked ONCE per phase/resize
 * into a single repeating tile texture (one 1040-design-px period) and
 * shown as a TileSprite; per frame the scene only nudges
 * tilePositionX for parallax and the sprite's y for the zoom lift.
 */
interface Tower { x: number; w: number; h: number; tone: number; spire?: boolean }
const TOWERS: Tower[] = [
  { x: -60, w: 54, h: 150, tone: 0x9fb4c4 }, { x: 6, w: 38, h: 210, tone: 0x8aa4ba },
  { x: 58, w: 64, h: 128, tone: 0xaebfcc }, { x: 138, w: 34, h: 262, tone: 0x7a9ab8, spire: true },
  { x: 186, w: 58, h: 168, tone: 0xa4b8c8 }, { x: 258, w: 42, h: 226, tone: 0x8aa8c0 },
  { x: 314, w: 70, h: 142, tone: 0xb4c4d0 }, { x: 398, w: 36, h: 292, tone: 0x6a94b8, spire: true },
  { x: 448, w: 60, h: 178, tone: 0xaebfcc }, { x: 522, w: 44, h: 238, tone: 0x84a4bc },
  { x: 580, w: 66, h: 136, tone: 0xb8c8d4 }, { x: 660, w: 38, h: 272, tone: 0x749cbc, spire: true },
  { x: 712, w: 58, h: 164, tone: 0xa4b8c8 }, { x: 784, w: 46, h: 218, tone: 0x8caabc },
  { x: 844, w: 68, h: 148, tone: 0xb0c0cc }, { x: 926, w: 40, h: 246, tone: 0x7e9eb8 },
  { x: 980, w: 58, h: 172, tone: 0xa8bcc8 },
]
/** Design-space period the tower pattern repeats on. */
const PERIOD = 1040

export interface SkylineLayout {
  /** CSS px per design px for the skyline art. */
  scale: number
  /** Tile period in CSS px. */
  period: number
  /** Horizon (tower base) in CSS px from the top of the viewport. */
  horizon: number
  /** Transparent headroom above the horizon in the tile, CSS px, so
   *  the per-frame lift never exposes the tile's top edge. */
  pad: number
}

export function skylineLayout(cssW: number, cssH: number): SkylineLayout {
  // Same fit the old 960x600 letterbox produced on desktop, floored on
  // portrait phones so towers stay a backdrop, not the whole screen.
  const scale = Phaser.Math.Clamp(Math.min(cssW / 960, cssH / 600), 0.5, 1.7)
  return {
    scale,
    period: PERIOD * scale,
    horizon: cssH * (214 / 600),
    pad: 64 * scale,
  }
}

/**
 * Draw one seamless skyline period into `g`, in texture pixels.
 * `bakeScale` is texture px per CSS px (the hazy backdrop bakes below
 * full DPR on purpose; linear filtering softens it further).
 * Tile height must be (layout.horizon + layout.pad + 6) * bakeScale.
 */
export function drawSkylineTile(
  g: G, phase: 'day' | 'dawn' | 'night', layout: SkylineLayout, bakeScale: number,
): void {
  const night = phase === 'night'
  const dawn = phase === 'dawn'
  const k = layout.scale * bakeScale // design px -> texture px
  const base = (layout.horizon + layout.pad) * bakeScale
  const haze = night ? 0x2a3358 : dawn ? 0xf2c49a : 0xdde4cc
  for (const pass of [0, 1]) {
    for (const t of TOWERS) {
      // Wrap copies so towers crossing the tile seam stay seamless.
      for (const wrap of [-PERIOD, 0, PERIOD]) {
        const dx = t.x + wrap + (pass ? 26 : 0)
        if (dx + t.w < 0 || dx > PERIOD) continue
        const x = dx * k
        const w = t.w * k
        const h = t.h * 1.45 * (pass ? 0.72 : 1) * k
        const tone = pass ? 0xb8c8d4 : t.tone
        const alpha = pass ? 0.45 : night ? 0.9 : 0.8
        g.fillStyle(night ? 0x2c3a5c : pass ? tone : 0x5f82a2, alpha)
        g.fillRect(x, base - h, w, h)
        // setback crown + spire
        g.fillRect(x + w * 0.22, base - h - 12 * k, w * 0.56, 12 * k)
        if (t.spire) {
          g.fillTriangle(x + w * 0.3, base - h - 12 * k, x + w * 0.7, base - h - 12 * k, x + w * 0.52, base - h - 52 * k)
          g.fillStyle(night ? 0xff6a5a : 0xe0483a, 0.95)
          g.fillCircle(x + w * 0.52, base - h - 54 * k, 2.4 * k)
        }
        if (!pass) {
          // window grid: pale glass by day, warm lit windows at night
          let seed = Math.round(t.x * 131 + t.h * 17) >>> 0
          const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
          const cols = Math.max(3, Math.floor(t.w / 11))
          const rows = Math.floor((t.h * 1.45) / 17)
          for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
            const lit = rnd()
            if (night) {
              if (lit < 0.42) continue
              g.fillStyle(lit > 0.86 ? 0xffe9b0 : 0xffc46b, 0.5 + lit * 0.45)
            } else {
              if (lit < 0.55) continue
              g.fillStyle(0xeaf4fa, 0.35)
            }
            g.fillRect(x + (5 + c * 11) * k, base - h + (9 + r * 17) * k, 6 * k, 9 * k)
          }
        }
      }
    }
  }
  // haze band melting the towers into the horizon
  g.fillGradientStyle(haze, haze, haze, haze, 0, 0, night ? 0.45 : 0.5, night ? 0.45 : 0.5)
  g.fillRect(0, base - 74 * k, layout.period * bakeScale, 74 * k)
  g.fillStyle(haze, night ? 0.4 : 0.55)
  g.fillRect(0, base - 4 * k, layout.period * bakeScale, 5 * k)
}
