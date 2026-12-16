import Phaser from 'phaser'
import { TYCOON, type DishId } from '../data/balance'
import { useGameStore } from '../store/game-store'
import type { TycoonState } from '../core/tycoon'
type GameState = TycoonState
type Phase = 'belanja' | 'masak' | 'jualan' | 'tutup' | 'malam'
type MinigameScore = 4 | 12 | 20
import { ISO, box, poly, px, py, shade, slab, wallX, wallY } from './iso'
import { bike, car, person, SHIRTS } from './actors'
import { createTraffic, stepTraffic, vehiclePos, PARKED_BIKES } from './traffic'
import type { TrafficState } from './traffic'
import { drawCity, drawForegroundOccluders, WORLD, type Bounds, type BranchStatusMap } from './city'
import { drawSkyline } from './skyline'
import { BRANCH_PLOTS } from './branch-art'
import { drawGonjongRoof } from './building-art'

const W = 960
const H = 600
const MENU_COLORS: Record<string, number> = Object.fromEntries(
  Object.entries(TYCOON.menu.dishes).map(([id, d]) => [id, d.color]),
)

/**
 * Isometric diorama (reference: kost-tycoon cutaway). Resto is an open-front
 * cutaway building on a street; all logic stays in core/store.
 */
export class WarungScene extends Phaser.Scene {
  private gfx: Phaser.GameObjects.Graphics | null = null
  private farGfx: Phaser.GameObjects.Graphics | null = null
  private skyGfx: Phaser.GameObjects.Graphics | null = null
  private miniGfx: Phaser.GameObjects.Graphics | null = null
  /** Baked static-city chunks (1024px): the expanded world is far wider
   *  than mobile MAX_TEXTURE_SIZE, so city/mid/front occluders bake in
   *  chunks around the camera and dispose when far away. */
  private chunks = new Map<string, Phaser.GameObjects.Image>()
  private chunkPhase = ''
  private chunkBranchSig = ''
  private cityLabelTexts: Phaser.GameObjects.Text[] = []
  private dragStart: { x: number; y: number; scrollX: number; scrollY: number; time: number } | null = null
  dragged = false
  private pinchDist = 0
  private labels: Phaser.GameObjects.Container | null = null
  private zones: Phaser.GameObjects.Zone[] = []
  private labelSig = ''
  private marker: Phaser.GameObjects.Rectangle | null = null
  private miniTexts: Phaser.GameObjects.Text[] = []
  private markerDir = 1
  private markerX = 300
  private minigameStartedAt = 0
  private minigameDone = false
  private activeMinigame: string | null = null
  private lastSold = 0
  private traffic: TrafficState = createTraffic()
  private onSpace = (e: KeyboardEvent) => { if (e.code === 'Space') this.stopMinigame() }

  constructor() { super('warung') }

  create(): void {
    this.skyGfx = this.add.graphics().setScrollFactor(0).setDepth(0)
    // Layer order: city chunks 1, far traffic (north/west roads) 2,
    // mid occluders 2.5, resto + near traffic 3, front occluders 3.5.
    this.farGfx = this.add.graphics().setDepth(2)
    this.gfx = this.add.graphics().setDepth(3)
    this.labels = this.add.container(0, 0).setDepth(5)
    this.miniGfx = this.add.graphics().setScrollFactor(0).setDepth(10)
    const cam = this.cameras.main
    cam.setBounds(WORLD.x, WORLD.y, WORLD.w, WORLD.h)
    this.recenter()
    this.input.addPointer(2)
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragStart = { x: p.x, y: p.y, scrollX: cam.scrollX, scrollY: cam.scrollY, time: performance.now() }
      this.dragged = false
      if (p.getDuration() < 300 && (this as unknown as { lastTap?: number }).lastTap &&
        performance.now() - ((this as unknown as { lastTap?: number }).lastTap ?? 0) < 350) this.recenter()
      ;(this as unknown as { lastTap?: number }).lastTap = performance.now()
    })
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const p1 = this.input.pointer1; const p2 = this.input.pointer2
      if (p1.isDown && p2.isDown) {
        const d = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y)
        if (this.pinchDist > 0) this.zoomBy(d / this.pinchDist, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2)
        this.pinchDist = d; this.dragged = true; return
      }
      if (!p.isDown || !this.dragStart) return
      const dx = p.x - this.dragStart.x; const dy = p.y - this.dragStart.y
      if (Math.hypot(dx, dy) > 7) this.dragged = true
      if (this.dragged) {
        cam.scrollX = this.dragStart.scrollX - dx / cam.zoom
        cam.scrollY = this.dragStart.scrollY - dy / cam.zoom
      }
    })
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      this.pinchDist = 0
      if (this.dragged || performance.now() - (this.dragStart?.time ?? 0) > 400) return
      const wp = cam.getWorldPoint(p.x, p.y)
      // inverse iso: gx/gy from world point (ground plane approx, sign area included)
      const gx = ((wp.x - ISO.ox) / (ISO.tw / 2) + (wp.y - ISO.oy) / (ISO.th / 2)) / 2
      const gy = ((wp.y - ISO.oy) / (ISO.th / 2) - (wp.x - ISO.ox) / (ISO.tw / 2)) / 2
      const hit = BRANCH_PLOTS.some((b) => gx > b.x0 - 0.6 && gx < b.x1 + 0.6 && gy > b.y0 - 2.6 && gy < b.y1 + 1.1)
      if (hit) useGameStore.getState().setPanel('map')
    })
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      this.zoomBy(dy < 0 ? 1.13 : 0.885, p.x, p.y)
    })
    const onCam = (e: Event) => {
      const action = (e as CustomEvent<string>).detail
      if (action === 'in') this.zoomBy(1.3, W / 2, H / 2)
      else if (action === 'out') this.zoomBy(0.77, W / 2, H / 2)
      else if (action === 'resto') this.recenter()
      else if (action === 'city') {
        cam.setZoom(Math.min(W / WORLD.w, H / WORLD.h) * 0.99)
        cam.centerOn(WORLD.x + WORLD.w / 2, WORLD.y + WORLD.h / 2 + 40)
      } else if (action.startsWith('goto:')) {
        const [, gx, gy, zoom] = action.split(':').map(Number)
        if (gx !== undefined && gy !== undefined) {
          cam.setZoom(Phaser.Math.Clamp(zoom ?? 0.8, 0.09, 2.3))
          cam.centerOn(px(gx, gy), py(gx, gy))
        }
      }
    }
    window.addEventListener('resto-cam', onCam)
    const offCam = () => window.removeEventListener('resto-cam', onCam)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offCam)
    this.events.once(Phaser.Scenes.Events.DESTROY, offCam)
    window.addEventListener('keydown', this.onSpace)
    const cleanup = () => window.removeEventListener('keydown', this.onSpace)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup)
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup)
  }

  private recenter(): void {
    const cam = this.cameras?.main
    if (!cam) return
    // Hero framing: resto footprint centre is world (544, 192), sign board
    // on the gonjong face at (552, 40), gonjong peak y=-59. Centring on (536, 150) at zoom 0.8 puts
    // the footprint in the middle of the area below the HUD/tips pills and
    // above the bottom nav, with the peak and sign fully clear of the HUD.
    cam.setZoom(0.8)
    cam.centerOn(536, 150)
  }
  private zoomBy(factor: number, sx: number, sy: number): void {
    const cam = this.cameras?.main
    if (!cam) return
    const before = cam.getWorldPoint(sx, sy)
    cam.setZoom(Phaser.Math.Clamp(cam.zoom * factor, 0.09, 2.3))
    const after = cam.getWorldPoint(sx, sy)
    cam.scrollX += before.x - after.x
    cam.scrollY += before.y - after.y
  }

  update(time: number, delta: number): void {
    const store = useGameStore.getState()
    if (store.minigameMenu && this.marker && !this.minigameDone) {
      if (performance.now() - this.minigameStartedAt > 5000) {
        this.minigameDone = true
        store.finishMinigame(4)
      } else {
        const difficulty = TYCOON.menu.dishes[store.minigameMenu as DishId]?.difficulty ?? 2
        this.markerX += this.markerDir * (0.42 + difficulty * 0.09) * (delta / 1000) * 480
        if (this.markerX > 780) { this.markerX = 780; this.markerDir = -1 }
        if (this.markerX < 300) { this.markerX = 300; this.markerDir = 1 }
        this.marker.x = this.markerX
      }
    }
    const sold = store.game?.soldTotal ?? 0
    if (sold > this.lastSold && store.game) {
      // Small pill over the etalase counter front. This spot (world
      // ~451,176, rising 14) clears the ANTRE sign (x<=400) and stays
      // well below the gonjong sign board (y23-57).
      // Consecutive sales spawn
      // at the same spot so a fading pill aligns behind the next one
      // instead of double-printing offset text.
      const txt = this.add.text(px(4.6, 5.5), py(4.6, 5.5, 50), '+ porsi terjual!', {
        fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: '13px', fontStyle: 'bold', color: '#0e5a52',
        backgroundColor: '#ffc93c', padding: { x: 8, y: 3 },
      }).setOrigin(0.5).setDepth(20)
      this.tweens.add({ targets: txt, y: txt.y - 14, alpha: 0, duration: 1100, ease: 'Cubic.easeOut',
        onComplete: () => txt.destroy() })
    }
    this.lastSold = sold
    stepTraffic(this.traffic, delta / 1000)
    this.draw(time / 1000, store.game, store.minigameMenu !== null)
    this.syncLabels(store.game, store.minigameMenu)
  }

  private stopMinigame(): void {
    const store = useGameStore.getState()
    if (!store.minigameMenu || !this.marker || this.minigameDone) return
    this.minigameDone = true
    const pos = (this.markerX - 300) / 480
    const dist = Math.abs(pos - 0.5)
    const score: MinigameScore = dist <= 0.06 ? 20 : dist <= 0.18 ? 12 : 4
    store.finishMinigame(score)
  }

  private phaseOf(game: GameState | null): Phase {
    if (!game) return 'jualan'
    const m = game.minute
    if (m < 360) return 'malam'
    if (m < 600) return 'belanja'
    if (m < 1260) return 'jualan'
    return 'malam'
  }

  private draw(t: number, game: GameState | null, minigame: boolean): void {
    const g = this.gfx
    const sky = this.skyGfx
    if (!g || !sky || !this.farGfx) return
    g.clear(); sky.clear(); this.farGfx.clear()
    const phase = this.phaseOf(game)
    const night = phase === 'malam' || phase === 'tutup'
    const dawn = phase === 'belanja'
    // sky top stays 0xa8d4e8 (mosque crescent cutout reuses it); the
    // horizon end is warm haze so the ground apron fades into it.
    // ScrollFactor-0 still scales with camera zoom, so size the sky
    // rect by 1/zoom or it shrinks to screen centre at full-city zoom
    // and flat canvas background shows in the corners (even at night).
    const cam = this.cameras.main
    sky.fillGradientStyle(night ? 0x1d2748 : dawn ? 0xf6c98a : 0xa8d4e8, night ? 0x1d2748 : dawn ? 0xf6c98a : 0xa8d4e8,
      night ? 0x33406e : dawn ? 0xf2d9ae : 0xe3e8ce, night ? 0x33406e : dawn ? 0xf2d9ae : 0xe3e8ce, 1)
    sky.fillRect(W / 2 - W / 2 / cam.zoom, H / 2 - H / 2 / cam.zoom, W / cam.zoom, H / cam.zoom)
    // distant skyscraper skyline with haze, parallax behind the kampung
    drawSkyline(sky, night ? 'night' : dawn ? 'dawn' : 'day', cam.scrollX, cam.scrollY, cam.zoom)
    if (night) {
      sky.fillStyle(0xf6ebd3)
      for (let i = 0; i < 40; i++) sky.fillCircle((i * 173) % W, (i * 57) % 150, 1.6)
      sky.fillCircle(855, 62, 22); sky.fillStyle(0x33406e); sky.fillCircle(866, 54, 19)
    } else {
      sky.fillStyle(0xf7d154); sky.fillCircle(dawn ? 120 : 855, dawn ? 120 : 66, 30)
      sky.fillStyle(0xffdf6b, 0.5); sky.fillCircle(dawn ? 120 : 855, dawn ? 120 : 66, 44)
      sky.lineStyle(2.5, 0x2a4a5a, 0.8)
      for (let i = 0; i < 5; i++) {
        const bx = ((t * 22 + i * 210) % 1100) - 70; const by = 52 + i * 17 + Math.sin(t * 3 + i) * 4
        const flap = Math.sin(t * 9 + i * 2) * 4
        sky.lineBetween(bx - 9, by - flap, bx, by); sky.lineBetween(bx, by, bx + 9, by - flap)
      }
      sky.fillStyle(0xffffff, 0.92)
      for (const [cx, cy] of [[180, 60], [640, 44], [420, 84]] as const) {
        sky.fillEllipse(cx + Math.sin(t * 0.05 + cx) * 8, cy, 110, 30)
        sky.fillEllipse(cx + 34, cy - 12, 70, 26)
      }
    }
    this.ensureChunks(night ? 'night' : dawn ? 'dawn' : 'day')
    this.drawFarLife(this.farGfx, t, night)
    this.drawResto(g, t, game, phase, night)
    this.drawStreetLife(g, t, game, phase, night)
    if (night) {
      for (const [lx, ly] of [[px(2.6, 5.4), py(2.6, 5.4, 66)], [px(7.6, 5.4), py(7.6, 5.4, 66)]] as const) {
        g.fillStyle(0xffb85a, 0.05); g.fillCircle(lx, ly, 34)
        g.fillStyle(0xffc46b, 0.08); g.fillCircle(lx, ly, 24)
        g.fillStyle(0xffd98a, 0.12); g.fillCircle(lx, ly, 15)
        g.fillStyle(0xffe9b0); g.fillCircle(lx, ly, 6)
      }
    }
    this.miniGfx?.clear()
    if (minigame && this.miniGfx) this.drawMinigame(this.miniGfx)
    else if (this.marker) { this.marker.destroy(); this.marker = null; this.activeMinigame = null }
  }

  /**
   * Static city baked in 1024px chunks around the camera (perf + mobile
   * texture limits). Three layers: city, mid occluders (in front of
   * north/west traffic), front occluders (in front of main/cross/south
   * traffic). Chunks bake at most 8 per frame, nearest first; chunks
   * far from the view or from another phase are disposed.
   */
  private ensureChunks(phase: 'day' | 'dawn' | 'night'): void {
    const cam = this.cameras.main
    const game = useGameStore.getState().game
    const branchMap: BranchStatusMap = {}
    for (const b of game?.branches ?? []) branchMap[b.id] = b.status
    const branchSig = BRANCH_PLOTS.map((p) => branchMap[p.id] ?? 'broken').join(',')
    if (this.chunkPhase !== phase || this.chunkBranchSig !== branchSig) {
      this.chunkPhase = phase
      this.chunkBranchSig = branchSig
      for (const [key, img] of this.chunks) { img.destroy(); this.textures.remove(key) }
      this.chunks.clear()
      for (const t of this.cityLabelTexts) t.destroy()
      this.cityLabelTexts = []
      this.cityLabelsBuilt = false
    }
    const CS = 1024
    const view = cam.worldView
    const margin = 340
    const cx0 = Math.max(0, Math.floor((view.x - margin - WORLD.x) / CS))
    const cy0 = Math.max(0, Math.floor((view.y - margin - WORLD.y) / CS))
    const cx1 = Math.min(Math.ceil(WORLD.w / CS) - 1, Math.floor((view.x + view.width + margin - WORLD.x) / CS))
    const cy1 = Math.min(Math.ceil(WORLD.h / CS) - 1, Math.floor((view.y + view.height + margin - WORLD.y) / CS))
    const layers = [
      { name: 'city', depth: 1 },
      { name: 'mid', depth: 2.5 },
      { name: 'front', depth: 3.5 },
    ] as const
    const needed = new Set<string>()
    const pending: { key: string; layer: string; depth: number; cx: number; cy: number; dist: number }[] = []
    for (const layer of layers) {
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const key = `${layer.name}-${phase}-${cx}-${cy}`
        needed.add(key)
        if (!this.chunks.has(key)) {
          const dx = WORLD.x + cx * CS + CS / 2 - (view.x + view.width / 2)
          const dy = WORLD.y + cy * CS + CS / 2 - (view.y + view.height / 2)
          pending.push({ key, layer: layer.name, depth: layer.depth, cx, cy, dist: dx * dx + dy * dy })
        }
      }
    }
    // Dispose chunks well outside the view to bound GPU memory.
    for (const [key, img] of this.chunks) {
      if (needed.has(key)) continue
      const far = img.x + CS < view.x - 1600 || img.x > view.x + view.width + 1600 ||
        img.y + CS < view.y - 1600 || img.y > view.y + view.height + 1600
      if (far) { img.destroy(); this.textures.remove(key); this.chunks.delete(key) }
    }
    pending.sort((a, b) => a.dist - b.dist)
    for (const job of pending.slice(0, 8)) {
      const chunkX = WORLD.x + job.cx * CS
      const chunkY = WORLD.y + job.cy * CS
      const bounds: Bounds = { x: chunkX, y: chunkY, w: CS, h: CS }
      const started = performance.now()
      const g = this.make.graphics({}, false)
      if (job.layer === 'city') {
        const labels = drawCity(g, phase, bounds, branchMap)
        if (!this.cityLabelsBuilt) {
          this.cityLabelsBuilt = true
          for (const l of labels) {
            this.cityLabelTexts.push(this.add.text(l.x, l.y, l.text, {
              fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif', fontSize: l.size ?? '12px', fontStyle: 'bold',
              color: l.fg ?? '#F6EBD3', backgroundColor: l.bg, padding: { x: 7, y: 2 },
            }).setOrigin(0.5).setDepth(l.depth ?? 4))
          }
        }
      } else {
        drawForegroundOccluders(g, phase, job.layer as 'mid' | 'front', bounds, branchMap)
      }
      const rt = this.add.renderTexture(0, 0, CS, CS).setVisible(false)
      rt.draw(g, -chunkX, -chunkY)
      rt.render()
      rt.saveTexture(job.key)
      rt.destroy(); g.destroy()
      const img = this.add.image(chunkX, chunkY, job.key).setOrigin(0).setDepth(job.depth)
      this.chunks.set(job.key, img)
      const ms = performance.now() - started
      if (ms > 60) console.info(`[city] chunk ${job.key} baked in ${ms.toFixed(0)}ms`)
    }
  }
  private cityLabelsBuilt = false

  /** North/west ring traffic + pedestrians, under the mid occluders. */
  private drawFarLife(g: Phaser.GameObjects.Graphics, t: number, night: boolean): void {
    const drawables: { depth: number; draw: () => void }[] = []
    for (const v of this.traffic.vehicles) {
      if (v.lane.route !== 'north' && v.lane.route !== 'west') continue
      const { gx, gy } = vehiclePos(v)
      drawables.push({
        depth: gx + gy,
        draw: () => {
          if (v.kind === 'bike') bike(g, gx, gy, v.lane.dir, v.color, night, false, t, v.lane.axis)
          else car(g, gx, gy, v.lane.dir, v.color, night, t, v.lane.axis)
        },
      })
    }
    drawables.sort((a, b) => a.depth - b.depth)
    for (const d of drawables) d.draw()
    for (let i = 0; i < 6; i++) {
      const gx = ((t * (0.5 + (i % 3) * 0.13) + i * 13.7) % 92) - 34
      person(g, gx, i % 2 ? -16.6 : -24.9, SHIRTS[(i + 2) % SHIRTS.length] ?? 0x6a7a4a,
        { walk: t * 7 + i * 1.9, scale: 0.92, facing: 1, light: night ? 0.78 : 1,
          hijab: i % 3 === 0 ? 0x8a6a8e : undefined, peci: i % 4 === 2 })
      const gy = ((t * (0.55 + i * 0.1) + i * 11.3) % 84) - 30
      person(g, i % 2 ? -18.45 : -25.75, gy, SHIRTS[(i + 4) % SHIRTS.length] ?? 0x6a7a4a,
        { walk: t * 7.2 + i * 2.3, scale: 0.92, facing: i % 2 ? -1 : 1, light: night ? 0.78 : 1,
          hijab: i % 3 === 1 ? 0x4a7a72 : undefined })
    }
  }

  private drawResto(g: Phaser.GameObjects.Graphics, t: number, game: GameState | null, phase: Phase, night: boolean): void {
    const X0 = 2; const X1 = 8; const Y0 = 1; const Y1 = 5
    box(g, X0, Y0, X1, Y1, 0, 8, 0xe8d9bc)
    for (let gx = X0; gx < X1; gx++) for (let gy = Y0; gy < Y1; gy++) {
      if ((gx + gy) % 2 === 0) slab(g, gx, gy, gx + 1, gy + 1, 8.4, 0xf2e4c4)
    }
    wallX(g, X0, X1, Y0, 8, 118, night ? 0xd9c49a : 0xf6e3ba)
    wallY(g, Y0, Y1, X0, 8, 118, night ? 0xcbb489 : 0xeed7ac)
    wallX(g, X0, X1, Y0, 104, 118, 0xa8261d)
    wallY(g, Y0, Y1, X0, 104, 118, 0x8f1f16)
    poly(g, [[px(4.6, Y0), py(4.6, Y0, 96)], [px(6.6, Y0), py(6.6, Y0, 96)], [px(6.6, Y0), py(6.6, Y0, 62)], [px(4.6, Y0), py(4.6, Y0, 62)]], 0x2e4a34)
    for (let i = 0; i < 4; i++) {
      poly(g, [[px(4.8, Y0), py(4.8, Y0, 88 - i * 7)], [px(6.0 + (i % 2) * 0.4, Y0), py(6.0 + (i % 2) * 0.4, Y0, 88 - i * 7)],
        [px(6.0 + (i % 2) * 0.4, Y0), py(6.0 + (i % 2) * 0.4, Y0, 84 - i * 7)], [px(4.8, Y0), py(4.8, Y0, 84 - i * 7)]], 0xf6ebd3)
    }
    // (No wall clock: the old plain white circle at gx7.3/z84 had no
    // hands and the gonjong roof, drawn after it, half-covered it, so it
    // read as a stray white disc peeking out under the eave.)
    // Gonjong roof over the back of the resto: continuous concave-horn
    // silhouette (centre tallest), extruded in depth; open front stays
    // clear so etalase/sign/interior remain readable.
    slab(g, X0 - 0.25, Y0 - 0.25, X1 + 0.25, 2.95, 116, shade(0x4a3226, 0.72))
    drawGonjongRoof(g, X0 - 0.3, X1 + 0.3, 0.72, 2.78, 118, 104, 0x4a3226,
      { peaks: 5, tint: night ? 0.74 : 1 })
    for (const gx of [2.3, 7.7]) {
      const x = px(gx, 5.15); const y = py(gx, 5.15)
      g.fillStyle(0x6a4a2e); g.fillRect(x - 3, y - 118, 6, 118)
    }
    for (let i = 0; i < 12; i++) {
      const gx = X0 + i * 0.5
      poly(g, [[px(gx, 4.55), py(gx, 4.55, 112)], [px(gx + 0.5, 4.55), py(gx + 0.5, 4.55, 112)],
        [px(gx + 0.5, 5.45), py(gx + 0.5, 5.45, 96)], [px(gx, 5.45), py(gx, 5.45, 96)]],
        i % 2 ? 0xf6ebd3 : 0xa8261d)
      const ex = px(gx + 0.25, 5.45); const ey = py(gx + 0.25, 5.45, 96)
      g.fillStyle(i % 2 ? shade(0xf6ebd3, 0.92) : shade(0xa8261d, 0.9)); g.fillCircle(ex, ey, 7)
    }
    for (let i = 0; i <= 14; i++) {
      const gx = 2.2 + i * 0.4; const sag = Math.sin((i / 14) * Math.PI) * 16
      const x = px(gx, 5.5); const y = py(gx, 5.5, 104) + sag
      if (i > 0) { g.lineStyle(1.6, 0x2a1608, 0.6); const pgx = 2.2 + (i - 1) * 0.4
        g.lineBetween(px(pgx, 5.5), py(pgx, 5.5, 104) + Math.sin(((i - 1) / 14) * Math.PI) * 16, x, y) }
      g.fillStyle(night ? 0xffe9a8 : 0xf0a81c); g.fillCircle(x, y + 5, night ? 5 : 4)
    }
    poly(g, [[px(8, 2.1), py(8, 2.1, 96)], [px(8, 4.3), py(8, 4.3, 96)], [px(8, 4.3), py(8, 4.3, 66)], [px(8, 2.1), py(8, 2.1, 66)]], 0xfdf3dc)
    poly(g, [[px(8, 2.1), py(8, 2.1, 96)], [px(8, 4.3), py(8, 4.3, 96)], [px(8, 4.3), py(8, 4.3, 88)], [px(8, 2.1), py(8, 2.1, 88)]], 0x9e1b12)
    for (const gx of [2.35, 7.65]) {
      const x = px(gx, 5.35); const y = py(gx, 5.35)
      g.fillStyle(0xb85c2e); g.fillTriangle(x - 13, y - 20, x + 13, y - 20, x, y + 2)
      g.fillStyle(0x3f7a35); g.fillCircle(x - 10, y - 30, 11); g.fillCircle(x + 10, y - 32, 12); g.fillCircle(x, y - 42, 13)
      g.fillStyle(0xe0483a); g.fillCircle(x - 6, y - 38, 3.5); g.fillCircle(x + 8, y - 30, 3.5)
    }
    wallX(g, X0, 3.1, Y1, 8, 30, 0xeed7ac)
    wallY(g, 3.9, Y1, X1, 8, 30, 0xe2c896)

    this.drawKitchen(g, t, phase)
    this.drawTables(g, t, phase, night)
    this.drawEtalase(g, game)
    const bob = Math.sin(t * 3) * 1.6
    const light = night ? 0.78 : 1
    if (phase === 'belanja') person(g, 0.4, 5.0, 0x9e4a3a, { bob, apron: true, light })
    else person(g, 4.9, 3.75, 0x9e4a3a, { bob, apron: true, light })
    if (phase !== 'malam') person(g, 3.1, 2.15, 0x4a6a82, { bob: Math.sin(t * 4 + 2) * 1.6, skin: 0xa86a42, peci: true, apron: true, light })
    if (phase === 'jualan' || !game) person(g, 6.3, 2.9, 0xb89a4a, { bob: Math.sin(t * 3.4 + 1) * 1.6, hijab: 0xc9a86a, skin: 0xd69a68, apron: true, light })
    if (phase === 'malam') {
      person(g, 6.1, 3.1, 0x6a7a4a, { seated: true, hijab: 0x8a6a8e, skin: 0xb87a4e, light })
      person(g, 6.9, 2.6, 0xb89a4a, { seated: true, hijab: 0xc9a86a, skin: 0xd69a68, light })
      person(g, 5.5, 2.5, 0x4a6a82, { seated: true, skin: 0xa86a42, peci: true, light })
      for (const gx of [3.2, 5, 6.8]) {
        const x = px(gx, 3.2); const y = py(gx, 3.2, 118)
        g.lineStyle(2, 0x231a16); g.lineBetween(x, y, x, y + 22)
        g.fillStyle(0xffd98a); g.fillCircle(x, y + 28, 8)
      }
    }
  }

  private drawKitchen(g: Phaser.GameObjects.Graphics, t: number, phase: Phase): void {
    box(g, 2.25, 1.25, 4.1, 1.95, 8, 42, 0x8a8f96)
    box(g, 2.25, 2.5, 2.9, 4.2, 8, 40, 0xb08954)
    const cooking = phase === 'masak'
    for (let i = 0; i < 3; i++) {
      const gx = 2.55 + i * 0.55; const gy = 1.6
      const x = px(gx, gy); const y = py(gx, gy, 42)
      g.fillStyle(0x3a3f4a); g.fillEllipse(x, y, 34, 15)
      g.fillStyle([0x8a3b1e, 0xe5a823, 0xa8261d][i] ?? 0x8a3b1e); g.fillEllipse(x, y - 3, 28, 12)
      if (cooking || phase === 'jualan') {
        for (let s = 0; s < 3; s++) {
          const rise = ((t * 14 + s * 16 + i * 9) % 44)
          g.fillStyle(0xffffff, 0.5 - rise / 110)
          g.fillCircle(x + Math.sin(t * 2 + s + i) * 5, y - 12 - rise, 4 + rise / 7)
        }
        if (cooking) { g.fillStyle(0xf2762e); g.fillEllipse(x, y + 12, 22, 8) }
      }
    }
    box(g, 3.75, 2.2, 4.15, 2.6, 8, 34, 0xd8d2c4)
    box(g, 2.3, 4.35, 2.95, 4.9, 8, 30, 0xc9a86a)
    box(g, 2.95, 4.45, 3.45, 4.9, 8, 24, 0xb08954)
    const gx = px(4.35, 1.5); const gy = py(4.35, 1.5)
    g.fillStyle(0x3f7a5a); g.fillRoundedRect(gx - 9, gy - 34, 18, 34, 6)
  }

  private drawTables(g: Phaser.GameObjects.Graphics, t: number, phase: Phase, night: boolean): void {
    const tables: [number, number][] = [[5.6, 2.2], [6.9, 3.0], [5.9, 3.6]]
    tables.forEach(([gx, gy], i) => {
      box(g, gx - 0.42, gy - 0.42, gx + 0.42, gy + 0.42, 8, 34, 0x9a6a42)
      slab(g, gx - 0.48, gy - 0.48, gx + 0.48, gy + 0.48, 36, 0xb98a56)
      g.fillStyle(0xffffff); g.fillEllipse(px(gx - 0.18, gy), py(gx - 0.18, gy, 38), 20, 10)
      g.fillStyle(MENU_COLORS[['rendang', 'ayam_pop', 'dendeng'][i] ?? 'rendang'] ?? 0x8a3b1e); g.fillEllipse(px(gx - 0.18, gy), py(gx - 0.18, gy, 40), 14, 7)
      g.fillStyle(0xf2c14e); g.fillRect(px(gx + 0.24, gy + 0.1) - 3, py(gx + 0.24, gy + 0.1, 48), 6, 11)
      box(g, gx - 0.75, gy - 0.15, gx - 0.48, gy + 0.15, 8, 22, 0x7a5230)
      box(g, gx + 0.48, gy - 0.15, gx + 0.75, gy + 0.15, 8, 22, 0x7a5230)
      if ((phase === 'jualan' || !night) && i < 2) {
        person(g, gx - 0.62, gy + 0.05, SHIRTS[i + 2] ?? 0x5a7a2e, { seated: true, bob: Math.sin(t * 2.4 + i * 2) * 1.2, scale: 0.95, facing: 1, light: night ? 0.78 : 1, hijab: i === 0 ? 0x94586a : undefined, peci: i === 1 })
      }
    })
  }

  private drawEtalase(g: Phaser.GameObjects.Graphics, game: GameState | null): void {
    box(g, 3.2, 4.15, 6.6, 4.8, 8, 52, 0x6a4a2e)
    slab(g, 3.15, 4.1, 6.65, 4.85, 54, 0x8a6540)
    poly(g, [[px(3.3, 4.75), py(3.3, 4.75, 96)], [px(6.5, 4.75), py(6.5, 4.75, 96)], [px(6.5, 4.75), py(6.5, 4.75, 54)], [px(3.3, 4.75), py(3.3, 4.75, 54)]], 0xbfe3ea, 0.35)
    slab(g, 3.3, 4.2, 6.5, 4.75, 96, 0xd8f0f4, 0.4)
    // Etalase plates = unlocked dishes with sajian ready (title screen
    // shows the two starting dishes). Stack height follows portions.
    const batches = game
      ? (Object.keys(TYCOON.menu.dishes) as DishId[])
        .filter((id) => game.menu[id]?.unlocked)
        .map((id) => ({ menu: id, portions: game.menu[id].sajian }))
      : [{ menu: 'telur_dadar' as DishId, portions: 18 }, { menu: 'ayam_pop' as DishId, portions: 14 }]
    const spacing = batches.length > 1 ? Math.min(0.52, 2.7 / (batches.length - 1)) : 0.52
    batches.forEach((batch, i) => {
      const gx = 3.65 + i * spacing; const gy = 4.48
      if (batch.portions < 1) {
        // Empty spot: single bare plate so stockout reads in scene.
        const x = px(gx, gy); const y = py(gx, gy, 58)
        g.fillStyle(0xe8e2d4); g.fillEllipse(x, y, 26, 11)
        return
      }
      const stack = Math.max(1, Math.min(6, Math.ceil(batch.portions / 6)))
      for (let s = 0; s < stack; s++) {
        const x = px(gx, gy); const y = py(gx, gy, 58 + s * 6)
        g.fillStyle(0xffffff); g.fillEllipse(x, y, 30, 13)
        g.fillStyle(MENU_COLORS[batch.menu] ?? 0xe5a823); g.fillEllipse(x, y - 2, 22, 9)
      }
    })
    box(g, 6.85, 4.1, 7.65, 4.8, 8, 50, 0x5d4028)
    box(g, 7.0, 4.25, 7.5, 4.65, 50, 72, 0x3a3f4a)
    // Register display as an iso quad inset in the register's south
    // face. The old axis-aligned mint rect sat down-left of the slanted
    // face and read as a detached bar floating beside the kasir.
    poly(g, [[px(7.06, 4.65), py(7.06, 4.65, 69)], [px(7.44, 4.65), py(7.44, 4.65, 69)],
      [px(7.44, 4.65), py(7.44, 4.65, 55)], [px(7.06, 4.65), py(7.06, 4.65, 55)]], 0x23272e)
    poly(g, [[px(7.1, 4.65), py(7.1, 4.65, 67)], [px(7.4, 4.65), py(7.4, 4.65, 67)],
      [px(7.4, 4.65), py(7.4, 4.65, 57)], [px(7.1, 4.65), py(7.1, 4.65, 57)]], 0x9fe8b0)
    box(g, 7.55, 1.3, 8.0, 1.9, 8, 78, 0xd8e4ea)
    poly(g, [[px(7.6, 1.9), py(7.6, 1.9, 72)], [px(7.95, 1.9), py(7.95, 1.9, 72)], [px(7.95, 1.9), py(7.95, 1.9, 30)], [px(7.6, 1.9), py(7.6, 1.9, 30)]], 0x9fc6d8, 0.8)
  }

  private drawStreetLife(g: Phaser.GameObjects.Graphics, t: number, game: GameState | null, phase: Phase, night: boolean): void {
    if (phase === 'belanja') {
      for (let i = 0; i < 3; i++) {
        const gx = -1.6 + i * 1.5
        box(g, gx, 4.7, gx + 1.25, 5.4, 0, 34, 0xb08954)
        for (let s = 0; s < 5; s++) {
          poly(g, [[px(gx + s * 0.25, 4.6), py(gx + s * 0.25, 4.6, 76)], [px(gx + (s + 1) * 0.25, 4.6), py(gx + (s + 1) * 0.25, 4.6, 76)],
            [px(gx + (s + 1) * 0.25, 5.55), py(gx + (s + 1) * 0.25, 5.55, 62)], [px(gx + s * 0.25, 5.55), py(gx + s * 0.25, 5.55, 62)]],
            s % 2 ? 0xf6ebd3 : 0x4f7a35)
        }
        for (let c = 0; c < 4; c++) {
          g.fillStyle([0xa8261d, 0xe5a823, 0x4f7a35, 0xf2762e][(i + c) % 4] ?? 0xa8261d)
          g.fillCircle(px(gx + 0.25 + c * 0.28, 5.05), py(gx + 0.25 + c * 0.28, 5.05, 40), 8)
        }
        person(g, gx + 0.6, 4.45, SHIRTS[i + 1] ?? 0x2e7a6a, { bob: Math.sin(t * 2.6 + i) * 1.4, scale: 0.95 })
      }
    }
    const queue = (game?.candidates ?? []).slice(0, 5).map((c) => ({ id: String(c.id), menu: 'rendang' as const, variant: c.id, patience: c.patienceDays * 6 }))
    queue.forEach((customer, i) => {
      const [gx, gy] = this.queuePos(i)
      person(g, gx, gy, SHIRTS[customer.variant % SHIRTS.length] ?? 0x7a4f9e, {
        bob: Math.sin(t * 3.2 + i * 1.7) * 1.8,
        hijab: customer.variant % 3 === 0 ? [0x8a6a8e, 0x4a7a72, 0xb0707e][customer.variant % 3] : undefined,
        peci: customer.variant % 5 === 2, cap: customer.variant % 5 === 4 ? 0x4a6a82 : undefined,
        light: night ? 0.78 : 1,
      })
      // Patience bar tight above the head (peci top is y-60): the old
      // 48-wide bar at y-62 overlapped hair and stuck out sideways,
      // reading as detached from its owner.
      const x = px(gx, gy); const y = py(gx, gy) - 70
      g.fillStyle(0x231a16, 0.75); g.fillRoundedRect(x - 20, y, 40, 8, 4)
      const frac = Math.max(0, customer.patience / 30)
      g.fillStyle(frac > 0.35 ? 0x6fa04a : 0xe0483a); g.fillRoundedRect(x - 18, y + 2, 36 * frac, 4, 2)
    })
    for (let i = 0; i < 10; i++) {
      const gx = ((t * (0.5 + (i % 3) * 0.14) + i * 8.9) % 92) - 34
      person(g, gx, i % 2 ? 13.35 : 5.95, SHIRTS[(i + 3) % SHIRTS.length] ?? 0x6a7a4a,
        { walk: t * 7 + i * 2.1, scale: 0.92, facing: 1, light: night ? 0.78 : 1,
          hijab: i % 3 === 0 ? 0x4a7a72 : undefined, peci: i % 4 === 1, cap: i % 4 === 3 ? 0x94586a : undefined })
    }
    for (let i = 0; i < 6; i++) {
      const gy = ((t * (0.55 + i * 0.11) + i * 12.7) % 84) - 30
      person(g, i % 2 ? 21.15 : 13.85, gy, SHIRTS[(i + 1) % SHIRTS.length] ?? 0x6a7a4a,
        { walk: t * 7.4 + i * 1.7, scale: 0.92, facing: i % 2 ? -1 : 1, light: night ? 0.78 : 1,
          hijab: i % 3 === 1 ? 0x8a6a8e : undefined })
    }
    // Vehicles: one lane per direction with follow gaps and perempatan
    // yielding (traffic.ts), drawn back-to-front by iso depth so a nearer
    // vehicle occludes a farther one instead of painting over it.
    for (let i = 0; i < 6; i++) {
      const gx = ((t * (0.45 + (i % 3) * 0.12) + i * 14.3) % 92) - 34
      person(g, gx, i % 2 ? 27.35 : 39.05, SHIRTS[(i + 1) % SHIRTS.length] ?? 0x6a7a4a,
        { walk: t * 6.8 + i * 2.7, scale: 0.92, facing: 1, light: night ? 0.78 : 1,
          hijab: i % 3 === 2 ? 0xb0707e : undefined, peci: i % 4 === 0 })
    }
    const drawables: { depth: number; draw: () => void }[] = []
    for (const v of this.traffic.vehicles) {
      if (v.lane.route === 'north' || v.lane.route === 'west') continue
      const { gx, gy } = vehiclePos(v)
      drawables.push({
        depth: gx + gy,
        draw: () => {
          if (v.kind === 'bike') bike(g, gx, gy, v.lane.dir, v.color, night, false, t, v.lane.axis)
          else car(g, gx, gy, v.lane.dir, v.color, night, t, v.lane.axis)
        },
      })
    }
    for (const parked of PARKED_BIKES) {
      drawables.push({
        depth: parked.gx + parked.gy,
        draw: () => bike(g, parked.gx, parked.gy, 1, parked.color, night, true, t),
      })
    }
    drawables.sort((a, b) => a.depth - b.depth)
    for (const d of drawables) d.draw()
    box(g, 1.35, 5.15, 1.85, 5.6, 0, 26, 0xb08954)
    box(g, 1.5, 5.25, 1.95, 5.65, 26, 46, 0xc9a86a)
  }

  queuePos(i: number): [number, number] {
    return [3.7 + i * 0.78, 5.35 + (i % 2) * 0.22]
  }

  private label(x: number, y: number, text: string, bg: string, fg = '#F6EBD3', size = '13px'): void {
    const obj = this.add.text(x, y, text, {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif', fontSize: size, fontStyle: 'bold', color: fg,
      backgroundColor: bg, padding: { x: 8, y: 3 },
    }).setOrigin(0.5)
    this.labels?.add(obj)
  }

  /** Sign board sheared into the gonjong south-face plane (see syncLabels). */
  private roofSign(night: boolean): Phaser.GameObjects.Image | null {
    const gx0 = 2.75; const gx1 = 7.25; const gy = 2.78
    const zTop = 158; const zBot = 122
    const W = (gx1 - gx0) * (ISO.tw / 2) // 134.4 screen px along the slope
    const H = zTop - zBot // 32 px of board height (vertical)
    const SS = 3 // supersample; canvas holds the sheared parallelogram
    const cw = Math.ceil(W * SS)
    const ch = Math.ceil((H + W / 2) * SS)
    const key = night ? 'resto-sign-night' : 'resto-sign-day'
    if (this.textures.exists(key)) this.textures.remove(key)
    const tex = this.textures.createCanvas(key, cw, ch)
    if (!tex) return null
    const ctx = tex.getContext()
    // Local board coords (x along gx, y down z) -> canvas: shear y by x/2
    // so the baseline follows the roof slope while stems stay vertical.
    ctx.setTransform(SS, SS / 2, 0, SS, 0, 0)
    const rr = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
    }
    if (night) { // warm halo bleeding onto the thatch
      ctx.fillStyle = 'rgba(255,196,107,0.30)'
      rr(-7, -7, W + 14, H + 14, 10); ctx.fill()
    }
    ctx.fillStyle = 'rgba(42,22,8,0.35)' // contact shadow on the roof
    rr(2, 3, W, H, 6); ctx.fill()
    ctx.fillStyle = night ? '#c22e20' : '#a8261d'
    rr(0, 0, W, H, 6); ctx.fill()
    ctx.strokeStyle = night ? '#ffd76a' : '#e5a823'
    ctx.lineWidth = night ? 2 : 1.6
    rr(4, 4, W - 8, H - 8, 4); ctx.stroke()
    ctx.font = 'bold 17px "Plus Jakarta Sans", system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const tw = ctx.measureText('RESTO PANAI INDAH').width
    ctx.save()
    ctx.translate(W / 2, H / 2 + 1)
    ctx.scale(Math.min(1, (W - 16) / tw), 1) // condense to fit the board
    if (night) { ctx.shadowColor = '#ffb03a'; ctx.shadowBlur = 7 }
    else { ctx.shadowColor = '#5e130c'; ctx.shadowOffsetY = 1 }
    ctx.fillStyle = night ? '#ffe9a8' : '#f6ebd3'
    ctx.fillText('RESTO PANAI INDAH', 0, 0)
    ctx.restore()
    tex.refresh()
    return this.add.image(px(gx0, gy), py(gx0, gy, zTop), key)
      .setOrigin(0, 0).setDisplaySize(cw / SS, ch / SS)
  }

  private syncLabels(game: GameState | null, minigameMenu: string | null): void {
    const phase = this.phaseOf(game)
    const queue = (game?.candidates ?? []).slice(0, 5).map((c) => ({ id: String(c.id), menu: 'rendang' as const, variant: c.id, patience: c.patienceDays * 6 }))
    const sig = [phase, queue.map((c) => c.id).join(','), 0, minigameMenu ?? ''].join('|')
    if (sig === this.labelSig) return
    this.labelSig = sig
    this.labels?.removeAll(true)
    for (const z of this.zones) z.destroy()
    this.zones = []
    for (const tx of this.miniTexts) tx.destroy()
    this.miniTexts = []
    // Main sign stuck ON the gonjong south face, skewed with the roof
    // plane (Tanaka's annotated screenshot): the face is the vertical
    // iso plane gy=2.78, whose gx axis projects to screen vector
    // (32,16) per tile while z stays vertical. So the board is a
    // parallelogram — top/bottom edges slope down-right at 2:1, side
    // edges vertical — and the lettering is sheared the same way
    // (baseline on the slope, stems vertical), like paint on the roof.
    // Board spans gx 2.75-7.25, z 122-158: below every crest valley
    // (z>=176), above the etalase/queue. Rendered to a canvas texture
    // with the shear baked in (setTransform(1, 0.5, 0, 1)), supersampled
    // 3x so the skewed text stays crisp. Night: brighter board, gold
    // border + halo so it reads as a lit sign.
    const nightSign = phase === 'malam' || phase === 'tutup'
    const sign = this.roofSign(nightSign)
    if (sign) this.labels?.add(sign)
    this.label(px(4.9, 4.95), py(4.9, 4.95, 106), 'ETALASE', '#4F7A35', '#F6EBD3', '11px')
    // DAPUR sits below-left of the sign board (old spot at world
    // 528,33 landed right on it); this clears board, badges and toast.
    this.label(470, 74, 'DAPUR', '#B85C2E', '#F6EBD3', '11px')
    this.label(px(7.25, 4.5), py(7.25, 4.5, 94), 'KASIR', '#2E5F7A', '#F6EBD3', '11px')
    if (phase === 'belanja') this.label(px(0.2, 5.1), py(0.2, 5.1, 110), 'PASAR PAGI', '#4F7A35', '#F6EBD3', '14px')
    if (phase === 'malam') this.label(px(6.2, 2.9), py(6.2, 2.9, 98), 'MEJA KELUARGA', '#7A4F9E', '#F6EBD3', '11px')
    // ANTRE sign sits left of the queue start, arrow pointing right at
    // customer 1: overhead badges run diagonally through world
    // x~415-539, y~113-182 (positions 1-5), so the old spot above the
    // etalase (x~400-520, y~127-145) crossed badges 1-3. This spot
    // (x~280-400, y~191-209) clears every badge, patience bar
    // (x>=407), the sale toast (~396-506, 166-185) and ETALASE.
    if (phase === 'jualan' && queue.length) this.label(340, 200, 'ANTRE DI SINI →', '#E5A823', '#231A16', '12px')
    queue.forEach((customer, i) => {
      const [gx, gy] = this.queuePos(i)
      const x = px(gx, gy); const y = py(gx, gy)
      // Queue number overhead, above the patience bar (y-70..-62):
      // badge bottom at y-76 keeps a clear gap from the bar; x-4 keeps
      // badge 1 off the ETALASE label's left edge.
      this.label(x - 4, y - 86, `${i + 1}`, '#E5A823', '#231A16', '13px')
      const zone = this.add.zone(x, y - 30, 76, 106).setInteractive({ useHandCursor: true })
      zone.on('pointerup', () => { if (!this.dragged) useGameStore.getState().serve(customer.id) })
      this.zones.push(zone)
    })
    if (minigameMenu) {
      const menu = TYCOON.menu.dishes[minigameMenu as DishId]
      const title = this.add.text(585, 238, `Masak ${menu?.name ?? 'Masakan'} — stop di hijau!`, {
        fontFamily: 'system-ui, sans-serif', fontSize: '23px', fontStyle: 'bold', color: '#231A16',
      }).setOrigin(0.5).setDepth(10).setScrollFactor(0)
      const hint = this.add.text(540, 356, 'Klik / Spasi untuk berhenti', {
        fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: '#6a5a44',
      }).setOrigin(0.5).setDepth(10).setScrollFactor(0)
      this.miniTexts = [title, hint]
      const zone = this.add.zone(W / 2, H / 2, W, H).setInteractive().setDepth(9).setScrollFactor(0)
      zone.on('pointerup', () => { if (!this.dragged) this.stopMinigame() })
      this.zones.push(zone)
    }
  }

  private drawMinigame(g: Phaser.GameObjects.Graphics): void {
    const store = useGameStore.getState()
    if (!store.minigameMenu) return
    if (this.activeMinigame !== store.minigameMenu) {
      this.activeMinigame = store.minigameMenu
      this.minigameDone = false
      this.minigameStartedAt = performance.now()
      this.markerDir = 1
      this.markerX = 300
    }
    g.fillStyle(0x231a16, 0.45); g.fillRect(0, 0, W, H)
    g.fillStyle(0xf6ebd3); g.fillRoundedRect(260, 196, 560, 190, 18)
    g.lineStyle(4, 0x231a16); g.strokeRoundedRect(260, 196, 560, 190, 18)
    const barW = 480
    g.fillStyle(0xd8c9a8); g.fillRoundedRect(300, 292, barW, 44, 10)
    g.fillStyle(0xe5a823); g.fillRect(540 - barW * 0.18, 292, barW * 0.36, 44)
    g.fillStyle(0x4f7a35); g.fillRect(540 - barW * 0.06, 292, barW * 0.12, 44)
    g.lineStyle(3, 0x231a16); g.strokeRoundedRect(300, 292, barW, 44, 10)
    if (!this.marker) this.marker = this.add.rectangle(this.markerX, 314, 8, 58, 0x231a16).setDepth(10).setScrollFactor(0)
  }
}
