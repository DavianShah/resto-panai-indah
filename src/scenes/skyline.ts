import Phaser from 'phaser'

type G = Phaser.GameObjects.Graphics

/**
 * Distant skyscraper skyline backdrop (reference photos: kampung roofs
 * in front, apartment towers + glass skyscrapers hazed behind). Drawn
 * screen-space on the sky layer with slow parallax against camera
 * scroll, so it reads far away. Warm haze by day/dawn; lit windows
 * and a blue-glass tower glow at dusk/night.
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
const W = 960
const HORIZON = 214

export function drawSkyline(
  g: G, phase: 'day' | 'dawn' | 'night', scrollX: number, scrollY: number, zoom: number,
): void {
  const night = phase === 'night'
  const dawn = phase === 'dawn'
  // parallax: skyline drifts slowly against the camera; rises a little
  // when zoomed out / panned north so it stays behind the city.
  const off = -((scrollX * 0.06) % 1040)
  const lift = Math.max(-46, Math.min(30, (0.8 - zoom) * 90 - scrollY * 0.012))
  const base = HORIZON + lift
  const haze = night ? 0x2a3358 : dawn ? 0xf2c49a : 0xdde4cc
  for (const pass of [0, 1]) {
    for (const t of TOWERS) {
      for (const wrap of [-1040, 0, 1040]) {
        const x = t.x + off + wrap + (pass ? 26 : 0)
        if (x + t.w < -80 || x > W + 80) continue
        const h = t.h * 1.45 * (pass ? 0.72 : 1)
        const tone = pass ? 0xb8c8d4 : t.tone
        const alpha = pass ? 0.45 : night ? 0.9 : 0.8
        g.fillStyle(night ? 0x2c3a5c : pass ? tone : 0x5f82a2, alpha)
        g.fillRect(x, base - h, t.w, h)
        // setback crown + spire
        g.fillRect(x + t.w * 0.22, base - h - 12, t.w * 0.56, 12)
        if (t.spire) {
          g.fillTriangle(x + t.w * 0.3, base - h - 12, x + t.w * 0.7, base - h - 12, x + t.w * 0.52, base - h - 52)
          g.fillStyle(night ? 0xff6a5a : 0xe0483a, 0.95)
          g.fillCircle(x + t.w * 0.52, base - h - 54, 2.4)
        }
        if (!pass) {
          // window grid: pale glass by day, warm lit windows at night
          let seed = Math.round(t.x * 131 + t.h * 17) >>> 0
          const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
          const cols = Math.max(3, Math.floor(t.w / 11))
          const rows = Math.floor(h / 17)
          for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
            const lit = rnd()
            if (night) {
              if (lit < 0.42) continue
              g.fillStyle(lit > 0.86 ? 0xffe9b0 : 0xffc46b, 0.5 + lit * 0.45)
            } else {
              if (lit < 0.55) continue
              g.fillStyle(0xeaf4fa, 0.35)
            }
            g.fillRect(x + 5 + c * 11, base - h + 9 + r * 17, 6, 9)
          }
        }
      }
    }
  }
  // haze band melting the towers into the horizon
  g.fillGradientStyle(haze, haze, haze, haze, 0, 0, night ? 0.45 : 0.5, night ? 0.45 : 0.5)
  g.fillRect(0, base - 74, W, 74)
  g.fillStyle(haze, night ? 0.4 : 0.55)
  g.fillRect(0, base - 4, W, 5)
}
