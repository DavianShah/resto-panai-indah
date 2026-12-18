import Phaser from 'phaser'
import { TYCOON, type DishId } from '../data/balance'
import { useGameStore } from '../store/game-store'
import type { TycoonState } from '../core/tycoon'
type GameState = TycoonState
type Phase = 'belanja' | 'masak' | 'jualan' | 'tutup' | 'malam'
type SkyPhase = 'day' | 'dawn' | 'night'
type MinigameScore = 4 | 12 | 20
import { ISO, box, poly, px, py, shade, slab, wallX, wallY } from './iso'
import { bike, car, person, PANTS, SHIRTS, SKINS, type PersonOpts } from './actors'
import { createTraffic, stepTraffic, vehiclePos, PARKED_BIKES } from './traffic'
import type { TrafficState } from './traffic'
import { drawCity, drawForegroundOccluders, SIDE_PLOT_BOUNDS, SIDE_TABLES, WORLD, type Bounds, type BranchStatusMap, type SidePlotStatusMap } from './city'
import { drawSkylineTile, skylineLayout, type SkylineLayout } from './skyline'
import { BRANCH_PLOTS } from './branch-art'
import { drawGonjongRoof } from './building-art'
import { darknessAt, warmthAt, minutesToBoundary } from './daylight'
import { timeScale } from '../core/time-scale'

const MENU_COLORS: Record<string, number> = Object.fromEntries(
  Object.entries(TYCOON.menu.dishes).map(([id, d]) => [id, d.color]),
)
/**
 * City chunk edge in world units; baked supersampled (see chunkSS).
 * Measured: a 640 chunk is 20x20 grid cells and emits 190k-370k draw
 * commands, ~150-250ms of WebGL in one unbreakable bake. Cost scales
 * with area, so 320 quarters the hitch and quadruples the chunk count.
 */
const CHUNK = 320
// Bake margin around the view, in world units. Every needed chunk is
// queued for baking, so a big margin means dozens of pending jobs (and
// seconds of frame hitches) right after any pan. One chunk of slack is
// enough to hide baking latency.
const CHUNK_MARGIN = 160
/** Static resto bake bounds (world): building, sign, pasar stalls, crates. */
const RESTO_BOUNDS = { x: 240, y: -84, w: 530, h: 430 }
const RESTO_SS = 2

interface ChunkJob { key: string; layer: 'city' | 'mid' | 'front' | 'east'; depth: number; cx: number; cy: number; dist: number; lo?: boolean }
/** Smooth day/night: baked layers crossfade over this long instead
 * of popping at the phase boundary (Tanaka: switching was rough). */
const PHASE_FADE_MS = 3800
// The phase change is a hard switch of baked layers (resto, chunks, sky),
// so the crossfade is stretched over the time the light was already
// changing: up to this much longer near a boundary, so it reads as dusk
// rather than a flicker. Clamped so a jump straight past a boundary still
// fades in a reasonable time.
const PHASE_FADE_MAX_MS = 12000
const smooth = (x: number) => { const t = Phaser.Math.Clamp(x, 0, 1); return t * t * (3 - 2 * t) }
// Dining tables sit in the open east/front cutaway on one rug, clear
// of the kulkas pillar (gx 4.35-4.8), etalase glass (gy>=4.15) and
// kasir (gx>=6.85, gy>=4.1) so table+chairs+diners read at hero zoom
// (Tanaka: "i dont see any chair or table in the restaurant").
const INDOOR_TABLES: [number, number][] = [[5.85, 2.4], [7.1, 2.75], [6.0, 3.65], [7.1, 3.9]]
interface VehicleDraw { depth: number; gx: number; gy: number; kind: string; color: number; dir: 1 | -1; axis: 'x' | 'y'; parked: boolean }

/**
 * Isometric diorama (reference: kost-tycoon cutaway). Resto is an open-front
 * cutaway building on a street; all logic stays in core/store.
 *
 * Rendering/perf model (Tanaka: laggy pan, 8-bit look, blue letterbox):
 * - Canvas fills the viewport; game size = CSS x capped DPR, Scale zoom
 *   1/DPR (GameCanvas). Camera zoom here is device px per world unit;
 *   "zoomCss" values are CSS px per world unit, scaled by a view unit
 *   derived from the old 960x600 design viewport.
 * - Sky gradient + sun/moon/stars and the skyline are baked to textures
 *   per phase/resize (skyline as a repeating TileSprite); only clouds
 *   and birds redraw per frame (a handful of shapes).
 * - Static city bakes in 640-world-unit chunks, supersampled so texels
 *   are at/below device-pixel size at hero zoom, linear filtered.
 *   Baking is time-sliced to ~8ms/frame (city layer first, then
 *   nearest; occluder layers skipped at city-wide zoom), and the
 *   needed-set is only recomputed when the chunk range changes.
 * - The resto building/kitchen/tables/etalase bake to one texture per
 *   phase + etalase stack signature; people/steam/queue/traffic are
 *   the only per-frame vector drawing, culled to the camera view.
 *
 * WARNING: never call textures.get(key).setFilter(...) on a
 * RenderTexture-saved texture — in Phaser 4.2.1 it blanks the texture
 * (verified headless). antialias:true already gives linear filtering.
 */
export class WarungScene extends Phaser.Scene {
  private gfx: Phaser.GameObjects.Graphics | null = null
  private farGfx: Phaser.GameObjects.Graphics | null = null
  private cloudGfx: Phaser.GameObjects.Graphics | null = null
  private skyImg: Phaser.GameObjects.Image | null = null
  private skyTile: Phaser.GameObjects.TileSprite | null = null
  private skyPhase: SkyPhase | '' = ''
  private skyLayout: SkylineLayout | null = null
  private skyBakeScale = 1
  private skyDirtyAt = 0
  private skyTexSeq = 0
  private miniGfx: Phaser.GameObjects.Graphics | null = null
  private chunks = new Map<string, Phaser.GameObjects.Image>()
  private fadingImgs: { obj: Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite; key: string; kind: 'sky' | 'tile' | 'chunk' | 'resto' | 'sign'; layout?: SkylineLayout }[] = []
  private fadingTexts: Phaser.GameObjects.Text[] = []
  private fadeStartAt = 0
  // Accumulated world time: only advances while the game runs, scaled by speed.
  private worldT = 0
  private fadeMs = PHASE_FADE_MS
  private gradeGfx: Phaser.GameObjects.Graphics | null = null
  private darkness = 0
  private warmth = 0
  private lightF = 1
  private sideRef: unknown = null
  private sideMap: SidePlotStatusMap = {}
  private chunkSideSig = ''
  private chunkPhase = ''
  private chunkBranchSig = ''
  private chunkSigApplied = ''
  private branchRef: unknown = null
  private branchMap: BranchStatusMap = {}
  private chunkRangeKey = ''
  private pendingJobs: ChunkJob[] = []
  private pendingIdx = 0
  private cityLabelTexts: Phaser.GameObjects.Text[] = []
  private cityLabelsBuilt = false
  private restoImg: Phaser.GameObjects.Image | null = null
  private restoSig = ''
  private restoTexSeq = 0
  private signImg: Phaser.GameObjects.Image | null = null
  private signTexSeq = 0
  private dragStart: { x: number; y: number; scrollX: number; scrollY: number; time: number } | null = null
  dragged = false
  private pinchDist = 0
  private labels: Phaser.GameObjects.Container | null = null
  private zones: Phaser.GameObjects.Zone[] = []
  private labelSig = ''
  private marker: Phaser.GameObjects.Rectangle | null = null
  private miniTexts: Phaser.GameObjects.Text[] = []
  private miniZone: Phaser.GameObjects.Zone | null = null
  private markerDir = 1
  private markerX = 300
  private minigameStartedAt = 0
  private minigameDone = false
  private activeMinigame: string | null = null
  private lastSold = 0
  private soldInit = false
  private traffic: TrafficState = createTraffic()
  private vehiclePool: VehicleDraw[] = []
  // View metrics, refreshed on create/resize (see updateViewMetrics).
  private vw = 960
  private vh = 600
  private dpr = 1
  private cssW = 960
  private cssH = 600
  private unit = 1
  private heroZoomCss = 0.8
  private minZoomDev = 0.09
  private maxZoomDev = 2.3
  private chunkSS = 1.25
  private lastCenterX = 536
  private lastCenterY = 150
  // Camera worldView cached per draw for actor culling.
  private viewX = 0
  private viewY = 0
  private viewW = 0
  private viewH = 0
  private boundsPadX = 0
  private boundsPadY = 0
  // Perf instrumentation (Tanaka: laggy pan): rolling update/bake
  // timings published to window.__restoPerf twice a second so lag
  // reports can be profiled instead of guessed. Negligible cost.
  private perfFrames = 0
  private perfUpdateMs = 0
  private perfUpdateMax = 0
  private perfBakeMs = 0
  private perfBakeCount = 0
  private perfBakeMax = 0
  private perfPublishAt = 0
  // Actor sprite cache: people/vehicles were vector-redrawn into
  // Graphics every frame (Phaser re-tessellates the whole command
  // buffer per render). Each variant bakes once to a texture and
  // renders as a batched quad; walk/bob quantize to cached frames,
  // light applies as tint so day/night stays smooth.
  private actorTex = new Map<string, string>()
  private actorPool: Phaser.GameObjects.Image[] = []
  private actorPoolIdx = 0
  private prefetchJobs: ChunkJob[] = []
  private fpsLowSince = 0
  private dprStep = 0
  private dprChangedAt = 0
  private onSpace = (e: KeyboardEvent) => { if (e.code === 'Space') this.stopMinigame() }

  constructor() { super('warung') }

  /** Derive CSS size / DPR / zoom limits from the Scale Manager. */
  private updateViewMetrics(): void {
    this.vw = this.scale.width
    this.vh = this.scale.height
    this.dpr = 1 / (this.scale.zoom || 1)
    this.cssW = this.vw / this.dpr
    this.cssH = this.vh / this.dpr
    // View unit: how the viewport compares to the 960x600 design size.
    // Floored so portrait phones frame the resto instead of shrinking
    // it to the old letterbox width; capped so big desktops don't
    // zoom past the design framing.
    this.unit = Phaser.Math.Clamp(Math.min(this.cssW / 960, this.cssH / 600), 0.62, 1.45)
    this.heroZoomCss = 0.8 * this.unit
    const cityFitCss = Math.min(this.cssW / WORLD.w, this.cssH / WORLD.h) * 0.99
    this.minZoomDev = Math.min(0.09 * this.unit, cityFitCss * 0.92) * this.dpr
    this.maxZoomDev = 2.3 * this.unit * this.dpr
    // Chunk supersampling: texel <= device pixel at hero zoom, with a
    // little headroom for zooming in; capped for GPU memory (640 world
    // units at 1.6x = 1024px texture, same as the old chunk texture).
    this.chunkSS = Phaser.Math.Clamp(this.heroZoomCss * this.dpr * 1.15, 1.1, 1.45)
  }

  create(): void {
    this.updateViewMetrics()
    // Layer order: sky 0, skyline 0.1, clouds/birds 0.2, city chunks 1,
    // far traffic (north/west roads) 2, mid occluders 2.5, baked resto
    // 3, dynamic people/traffic 3.1, front occluders 3.5, labels 5.
    this.bakeSky(this.phaseOf(useGameStore.getState().game))
    this.cloudGfx = this.add.graphics().setScrollFactor(0).setDepth(0.2)
    // Gradual light grade over the world (below labels): dusk warmth
    // and night blue ramp with darknessAt(), so the baked phase
    // crossfade reads as one continuous sunset/sunrise.
    this.gradeGfx = this.add.graphics().setScrollFactor(0).setDepth(4.6)
    this.farGfx = this.add.graphics().setDepth(2)
    this.gfx = this.add.graphics().setDepth(3.1)
    this.labels = this.add.container(0, 0).setDepth(5)
    this.miniGfx = this.add.graphics().setScrollFactor(0).setDepth(10)
    const cam = this.cameras.main
    cam.setBounds(WORLD.x, WORLD.y, WORLD.w, WORLD.h)
    this.recenter()
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this))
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
      if (Math.hypot(dx, dy) > 7 * this.dpr) this.dragged = true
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
      const sideHit = (Object.values(SIDE_PLOT_BOUNDS)).some((b) =>
        gx > b.x0 - 0.3 && gx < b.x1 + 0.3 && gy > b.y0 - 2.8 && gy < b.y1 + 0.8)
      if (sideHit) useGameStore.getState().setPanel('assets')
    })
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      this.zoomBy(dy < 0 ? 1.13 : 0.885, p.x, p.y)
    })
    const onCam = (e: Event) => {
      const action = (e as CustomEvent<string>).detail
      if (action === 'in') this.zoomBy(1.3, this.vw / 2, this.vh / 2)
      else if (action === 'out') this.zoomBy(0.77, this.vw / 2, this.vh / 2)
      else if (action === 'resto') this.recenter()
      else if (action === 'city') {
        const fitCss = Math.min(this.cssW / WORLD.w, this.cssH / WORLD.h) * 0.99
        cam.setZoom(Phaser.Math.Clamp(fitCss * this.dpr, this.minZoomDev, this.maxZoomDev))
        this.syncBounds(cam.zoom)
        cam.centerOn(WORLD.x + WORLD.w / 2, WORLD.y + WORLD.h / 2 + 40)
      } else if (action.startsWith('goto:')) {
        const [, gx, gy, zoom] = action.split(':').map(Number)
        if (gx !== undefined && gy !== undefined) {
          cam.setZoom(Phaser.Math.Clamp((zoom ?? 0.8) * this.unit * this.dpr, this.minZoomDev, this.maxZoomDev))
          this.syncBounds(cam.zoom)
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

  private onResize(): void {
    const cam = this.cameras?.main
    const oldUnit = this.unit
    const oldDpr = this.dpr
    this.updateViewMetrics()
    if (cam) {
      // Keep the same world point centred and scale zoom with the view
      // unit, so rotating/resizing keeps the framing instead of
      // jumping to a different part of the city.
      const zoomCss = (cam.zoom / oldDpr) * (this.unit / oldUnit)
      cam.setZoom(Phaser.Math.Clamp(zoomCss * this.dpr, this.minZoomDev, this.maxZoomDev))
      cam.centerOn(this.lastCenterX, this.lastCenterY)
    }
    // Sky textures rebake once the resize settles; until then the old
    // textures stretch to the new viewport (gradient/haze hide it).
    this.skyDirtyAt = performance.now() + 150
  }

  private recenter(): void {
    const cam = this.cameras?.main
    if (!cam) return
    // Hero framing: resto footprint centre is world (544, 192), gonjong
    // peak y=-59. Footprint sits at ~56% of viewport height on desktop
    // (below HUD/tips, above bottom nav), higher on portrait phones so
    // the street/city below fills the tall screen; the peak is kept
    // clear of the HUD on short screens.
    const f = Phaser.Math.Clamp(0.56 - (this.cssH / this.cssW - 0.625) * 0.08, 0.4, 0.56)
    let cy = 192 - (f * this.cssH - this.cssH / 2) / this.heroZoomCss
    const peakTarget = Math.min(132, this.cssH * 0.24)
    cy = Math.min(cy, -59 - (peakTarget - this.cssH / 2) / this.heroZoomCss)
    cam.setZoom(this.heroZoomCss * this.dpr)
    cam.centerOn(536, cy)
    this.lastCenterX = 536
    this.lastCenterY = cy
  }

  private zoomBy(factor: number, sx: number, sy: number): void {
    const cam = this.cameras?.main
    if (!cam) return
    const before = cam.getWorldPoint(sx, sy)
    cam.setZoom(Phaser.Math.Clamp(cam.zoom * factor, this.minZoomDev, this.maxZoomDev))
    this.syncBounds(cam.zoom)
    const after = cam.getWorldPoint(sx, sy)
    cam.scrollX += before.x - after.x
    cam.scrollY += before.y - after.y
  }

  /**
   * Camera bounds grow when the view is larger than the world (city
   * zoom on portrait phones), otherwise the bounds clamp pins the
   * city to the top of the screen instead of centring it. At normal
   * zoom the pad is 0 and panning stops at the world edge as before.
   */
  private syncBounds(zoomDev: number): void {
    const cam = this.cameras?.main
    if (!cam || zoomDev <= 0) return
    const padX = Math.max(0, (this.vw / zoomDev - WORLD.w) / 2)
    const padY = Math.max(0, (this.vh / zoomDev - WORLD.h) / 2)
    if (Math.abs(padX - this.boundsPadX) > 1 || Math.abs(padY - this.boundsPadY) > 1) {
      this.boundsPadX = padX; this.boundsPadY = padY
      cam.setBounds(WORLD.x - padX, WORLD.y - padY, WORLD.w + padX * 2, WORLD.h + padY * 2)
    }
  }

  update(time: number, delta: number): void {
    const perfT0 = performance.now()
    const store = useGameStore.getState()
    if (store.minigameMenu && this.marker && !this.minigameDone) {
      // Timeout only after the marker has had a full run: it is a
      // 5s window, not an instant fail, and the score still comes from
      // where the marker is when time runs out.
      if (performance.now() - this.minigameStartedAt > 5000) {
        this.minigameDone = true
        this.stopMinigame()
      } else {
        const difficulty = TYCOON.menu.dishes[store.minigameMenu as DishId]?.difficulty ?? 2
        this.markerX += this.markerDir * (0.42 + difficulty * 0.09) * (delta / 1000) * 480
        if (this.markerX > 780) { this.markerX = 780; this.markerDir = -1 }
        if (this.markerX < 300) { this.markerX = 300; this.markerDir = 1 }
      }
    }
    // soldTotal accrues fractionally (continuous income), so toast
    // only whole portions: accumulate until >=1, show that count,
    // keep the remainder. Baseline on first sight so a returning
    // player's lifetime total doesn't toast as one giant sale.
    const sold = store.game?.soldTotal ?? 0
    if (!store.game) { this.soldInit = false; this.lastSold = 0 }
    else if (!this.soldInit || sold < this.lastSold) { this.soldInit = true; this.lastSold = sold }
    else if (sold - this.lastSold >= 1) {
      const n = Math.floor(sold - this.lastSold)
      this.lastSold += n
      // Small pill over the etalase counter front. This spot (world
      // ~451,176, rising 14) clears the ANTRE sign (x<=400) and stays
      // well below the gonjong sign board (y23-57).
      const txt = this.add.text(px(4.6, 5.5), py(4.6, 5.5, 50), `+${n} porsi terjual!`, {
        fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: '13px', fontStyle: 'bold', color: '#0e5a52',
        backgroundColor: '#ffc93c', padding: { x: 8, y: 3 }, resolution: 2,
      }).setOrigin(0.5).setDepth(20)
      this.tweens.add({ targets: txt, y: txt.y - 14, alpha: 0, duration: 1100, ease: 'Cubic.easeOut',
        onComplete: () => txt.destroy() })
    }
    // One clock for everything: pause freezes the world (people, traffic,
    // steam, the day/night grade) and the speed buttons scale it, instead
    // of only accelerating the game minute counter.
    const speed = timeScale(store.paused, store.speed)
    this.worldT += (delta / 1000) * speed
    stepTraffic(this.traffic, (delta / 1000) * speed)
    this.draw(this.worldT, store.game, store.minigameMenu !== null)
    this.syncLabels(store.game, store.minigameMenu)
    const perfMs = performance.now() - perfT0
    this.perfFrames++
    this.perfUpdateMs += perfMs
    if (perfMs > this.perfUpdateMax) this.perfUpdateMax = perfMs
    if (perfT0 >= this.perfPublishAt) {
      this.perfPublishAt = perfT0 + 500
      const texPx = Math.round(CHUNK * this.chunkSS) ** 2
      ;(window as unknown as { __restoPerf?: unknown }).__restoPerf = {
        fps: Math.round(this.game.loop.actualFps),
        updateMsAvg: +(this.perfUpdateMs / Math.max(1, this.perfFrames)).toFixed(2),
        updateMsMax: +this.perfUpdateMax.toFixed(1),
        bakeMsAvg: this.perfBakeCount ? +(this.perfBakeMs / this.perfBakeCount).toFixed(1) : 0,
        bakeMsMax: +this.perfBakeMax.toFixed(1),
        bakes: this.perfBakeCount,
        chunks: this.chunks.size,
        chunkTexMB: +(this.chunks.size * texPx * 4 / 1048576).toFixed(1),
        labels: this.cityLabelTexts.length,
        labelsVisible: this.cityLabelTexts.filter((l) => l.visible).length,
        actorTex: this.actorTex.size,
        actorsDrawn: this.actorPoolIdx,
        pendingChunks: this.pendingJobs.length - this.pendingIdx,
        canvas: `${this.vw}x${this.vh}`,
        zoomCss: +(this.cameras.main.zoom / this.dpr).toFixed(2),
      }
      this.perfFrames = 0; this.perfUpdateMs = 0; this.perfUpdateMax = 0
      // Adaptive quality: sustained low fps steps the render DPR
      // down (fill-rate is the phone bottleneck); never steps back
      // up mid-session, so no resize churn. Quality only drops on
      // devices that are actually struggling.
      const fps = this.game.loop.actualFps
      if (fps > 0 && fps < 38 && this.dprStep < 2 && perfT0 - this.dprChangedAt > 6000) {
        if (!this.fpsLowSince) this.fpsLowSince = perfT0
        else if (perfT0 - this.fpsLowSince > 3000) {
          this.fpsLowSince = 0
          this.dprStep++
          this.dprChangedAt = perfT0
          window.dispatchEvent(new CustomEvent('resto-dpr', { detail: this.dprStep }))
        }
      } else this.fpsLowSince = 0
    }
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

  private skyPhaseOf(phase: Phase): SkyPhase {
    return phase === 'malam' || phase === 'tutup' ? 'night' : phase === 'belanja' ? 'dawn' : 'day'
  }

  /**
   * Bake sky gradient + sun/moon/stars and the skyline tile. Runs on
   * phase change and (debounced) resize only — never per frame.
   */
  private bakeSky(phase: Phase, fade = false): void {
    const skyPhase = this.skyPhaseOf(phase)
    this.skyPhase = skyPhase
    this.skyDirtyAt = 0
    const night = skyPhase === 'night'
    const dawn = skyPhase === 'dawn'
    const layout = skylineLayout(this.cssW, this.cssH)
    this.skyLayout = layout
    const s = layout.scale
    const k = this.dpr // CSS px -> texture px for the sky backdrop
    const seq = ++this.skyTexSeq
    // --- gradient + celestial bodies, full viewport at device res ---
    // sky top stays 0xa8d4e8 (mosque crescent cutout reuses it); the
    // horizon end is warm haze so the ground apron fades into it.
    const g = this.make.graphics({}, false)
    g.fillGradientStyle(night ? 0x1d2748 : dawn ? 0xf6c98a : 0xa8d4e8, night ? 0x1d2748 : dawn ? 0xf6c98a : 0xa8d4e8,
      night ? 0x33406e : dawn ? 0xf2d9ae : 0xe3e8ce, night ? 0x33406e : dawn ? 0xf2d9ae : 0xe3e8ce, 1)
    g.fillRect(0, 0, this.vw, this.vh)
    if (night) {
      g.fillStyle(0xf6ebd3)
      for (let i = 0; i < 40; i++) {
        g.fillCircle(((i * 173) % 960) / 960 * this.cssW * k, ((i * 57) % 150) / 600 * this.cssH * k, 1.6 * s * k)
      }
      const mx = this.cssW * (855 / 960) * k; const my = this.cssH * (62 / 600) * k
      g.fillCircle(mx, my, 22 * s * k)
      g.fillStyle(0x33406e); g.fillCircle(mx + 11 * s * k, my - 8 * s * k, 19 * s * k)
    } else {
      const sx = this.cssW * ((dawn ? 120 : 855) / 960) * k
      const sy = this.cssH * ((dawn ? 120 : 66) / 600) * k
      g.fillStyle(0xffdf6b, 0.5); g.fillCircle(sx, sy, 44 * s * k)
      g.fillStyle(0xf7d154); g.fillCircle(sx, sy, 30 * s * k)
    }
    const skyKey = `sky-bg-${seq}`
    const rt = this.add.renderTexture(0, 0, this.vw, this.vh).setVisible(false)
    rt.draw(g, 0, 0)
    rt.render()
    rt.saveTexture(skyKey)
    rt.destroy(); g.destroy()
    if (fade && this.skyImg) {
      // keep the old sky fading out under the new one
      this.fadingImgs.push({ obj: this.skyImg, key: this.skyImg.texture.key, kind: 'sky' })
      this.skyImg = this.add.image(0, 0, skyKey).setScrollFactor(0).setDepth(0.01).setAlpha(0)
    } else if (this.skyImg) {
      const old = this.skyImg.texture.key
      this.skyImg.setTexture(skyKey)
      if (old !== skyKey) this.textures.remove(old)
    } else {
      this.skyImg = this.add.image(0, 0, skyKey).setScrollFactor(0).setDepth(0)
    }
    // --- skyline tile (hazy backdrop: bake below full DPR) ---
    const bakeScale = Math.min(this.dpr, 1.5)
    this.skyBakeScale = bakeScale
    const tileW = Math.max(2, Math.round(layout.period * bakeScale))
    const tileH = Math.max(2, Math.round((layout.horizon + layout.pad + 6) * bakeScale))
    const tg = this.make.graphics({}, false)
    drawSkylineTile(tg, skyPhase, layout, bakeScale)
    const tileKey = `skyline-${seq}`
    const trt = this.add.renderTexture(0, 0, tileW, tileH).setVisible(false)
    trt.draw(tg, 0, 0)
    trt.render()
    trt.saveTexture(tileKey)
    trt.destroy(); tg.destroy()
    if (fade && this.skyTile) {
      this.fadingImgs.push({ obj: this.skyTile, key: this.skyTile.texture.key, kind: 'tile', layout: this.skyLayout ?? undefined })
      this.skyTile = this.add.tileSprite(0, 0, 10, 10, tileKey).setOrigin(0, 0).setScrollFactor(0).setDepth(0.11).setAlpha(0)
    } else if (this.skyTile) {
      const old = this.skyTile.texture.key
      this.skyTile.setTexture(tileKey)
      if (old !== tileKey) this.textures.remove(old)
    } else {
      this.skyTile = this.add.tileSprite(0, 0, 10, 10, tileKey).setOrigin(0, 0).setScrollFactor(0).setDepth(0.1)
    }
  }

  /**
   * Position the baked sky/skyline for the current camera. ScrollFactor-0
   * objects still scale with camera zoom around the viewport centre, so
   * sizes divide by zoom and positions convert from screen px.
   */
  private layoutSky(): void {
    const cam = this.cameras.main
    const z = cam.zoom
    if (this.skyImg) {
      this.skyImg.setPosition(this.vw / 2, this.vh / 2)
      this.skyImg.setDisplaySize(this.vw / z, this.vh / z)
    }
    for (const f of this.fadingImgs) {
      if (f.kind === 'sky') {
        f.obj.setPosition(this.vw / 2, this.vh / 2)
        ;(f.obj as Phaser.GameObjects.Image).setDisplaySize(this.vw / z, this.vh / z)
      }
    }
    if (this.skyTile && this.skyLayout) this.applyTileLayout(this.skyTile, this.skyLayout)
    for (const f of this.fadingImgs) {
      if (f.kind === 'tile' && f.layout) this.applyTileLayout(f.obj as Phaser.GameObjects.TileSprite, f.layout)
    }
  }

  private applyTileLayout(tile: Phaser.GameObjects.TileSprite, layout: SkylineLayout): void {
    const cam = this.cameras.main
    const z = cam.zoom
    {
      const zoomCss = z / this.dpr
      // Parallax: skyline drifts slowly against the camera; rises a
      // little when zoomed out / panned north so it stays behind city.
      const lift = Phaser.Math.Clamp((0.8 - zoomCss) * 90 - cam.scrollY * 0.012, -46, 30) * layout.scale
      const topCss = -layout.pad + lift
      tile.setPosition(
        this.vw / 2 - (this.vw / z) / 2,
        this.vh / 2 + (topCss * this.dpr - this.vh / 2) / z,
      )
      tile.setSize(this.vw / z, ((layout.horizon + layout.pad + 6) * this.dpr) / z)
      const tileScale = this.dpr / (z * this.skyBakeScale)
      tile.tileScaleX = tileScale
      tile.tileScaleY = tileScale
      const period = layout.period
      tile.tilePositionX = (((cam.scrollX * 0.06 * layout.scale) % period) + period) % period * this.skyBakeScale
      tile.tilePositionY = 0
    }
  }

  /** Clouds + birds: the only per-frame sky drawing (few shapes). */
  private drawClouds(t: number): void {
    const g = this.cloudGfx
    if (!g) return
    g.clear()
    if (this.darkness > 0.92 || !this.skyLayout) return
    const cloudA = 1 - this.darkness
    const cam = this.cameras.main
    const z = cam.zoom
    const s = this.skyLayout.scale
    // screen CSS px -> scrollFactor-0 coords; sizes likewise
    const X = (cssX: number) => this.vw / 2 + (cssX * this.dpr - this.vw / 2) / z
    const Y = (cssY: number) => this.vh / 2 + (cssY * this.dpr - this.vh / 2) / z
    const S = (cssSize: number) => (cssSize * this.dpr) / z
    g.lineStyle(S(2.5 * s), 0x2a4a5a, 0.8 * cloudA)
    for (let i = 0; i < 5; i++) {
      const span = this.cssW + 280 * s
      const bx = (((t * 22 * s + i * 210 * s) % span) + span) % span - 140 * s
      const by = this.cssH * ((52 + i * 17) / 600) + Math.sin(t * 3 + i) * 4 * s
      const flap = Math.sin(t * 9 + i * 2) * 4 * s
      g.lineBetween(X(bx - 9 * s), Y(by - flap), X(bx), Y(by))
      g.lineBetween(X(bx), Y(by), X(bx + 9 * s), Y(by - flap))
    }
    g.fillStyle(0xffffff, 0.92 * cloudA)
    for (const [fx, fy] of [[180 / 960, 60 / 600], [640 / 960, 44 / 600], [420 / 960, 84 / 600]] as const) {
      const cx = fx * this.cssW + Math.sin(t * 0.05 + fx * 960) * 8 * s
      const cy = fy * this.cssH
      g.fillEllipse(X(cx), Y(cy), S(110 * s), S(30 * s))
      g.fillEllipse(X(cx + 34 * s), Y(cy - 12 * s), S(70 * s), S(26 * s))
    }
  }

  private inView(x: number, y: number, pad = 140): boolean {
    return x > this.viewX - pad && x < this.viewX + this.viewW + pad &&
      y > this.viewY - pad && y < this.viewY + this.viewH + pad
  }

  private actorImage(key: string, x: number, y: number, depth: number, tint: number): void {
    let img = this.actorPool[this.actorPoolIdx]
    if (!img) {
      img = this.add.image(0, 0, key)
      this.actorPool[this.actorPoolIdx] = img
    }
    this.actorPoolIdx++
    img.setTexture(key).setPosition(x, y).setDepth(depth).setVisible(true)
    if (tint >= 0.999) img.clearTint()
    else { const v = Math.round(255 * tint); img.setTint((v << 16) | (v << 8) | v) }
  }

  private bakeActor(key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void, ss = 2): string {
    if (this.actorTex.size > 900) {
      // LRU evict the oldest third (hits refresh order in actorImage
      // callers via touchActor); never wipe textures in current use.
      let n = 300
      for (const k of this.actorTex.keys()) {
        if (n-- <= 0) break
        this.textures.remove(k)
        this.actorTex.delete(k)
      }
    }
    const SS = ss
    const g = this.make.graphics({}, false)
    g.setScale(SS)
    draw(g)
    const rt = this.add.renderTexture(0, 0, w * SS, h * SS).setVisible(false)
    rt.draw(g, 0, 0)
    rt.render()
    rt.saveTexture(key)
    rt.destroy(); g.destroy()
    this.actorTex.set(key, key)
    return key
  }

  /** Person as cached sprite; anchor = feet at px(gx,gy),py(gx,gy). */
  private personSprite(depthBase: number, gx: number, gy: number, shirt: number, opts: PersonOpts = {}): void {
    const skin = opts.skin ?? SKINS[Math.abs(Math.round(gx * 7 + gy * 3)) % SKINS.length] ?? 0xc98a5a
    const pants = opts.pants ?? PANTS[Math.abs(Math.round(gx * 5 + gy)) % PANTS.length] ?? 0x3d4450
    const walkQ = opts.walk !== undefined ? Math.round(((opts.walk % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / (Math.PI / 4)) % 8 : -1
    const scale = opts.scale ?? 1
    const key = `p-${shirt}-${skin}-${pants}-${opts.hijab ?? 0}-${opts.peci ? 1 : 0}-${opts.cap ?? 0}-${opts.apron ? 1 : 0}-${opts.seated ? 1 : 0}-${opts.facing ?? 1}-${walkQ}-${scale}-${opts.hair ?? 0}`
    if (!this.actorTex.has(key)) {
      // Bake at the grid point whose feet land at (32,76) in the
      // 64x84 sprite: gx-gy=-14, gx+gy=0.75.
      this.bakeActor(key, 64, 84, (g) => {
        const bakeOpts: PersonOpts = { ...opts, skin, pants, bob: 0, light: 1 }
        if (walkQ >= 0) bakeOpts.walk = walkQ * Math.PI / 4
        else delete bakeOpts.walk
        person(g, -6.625, 7.375, shirt, bakeOpts)
      })
    }
    this.actorTex.delete(key); this.actorTex.set(key, key) // LRU touch
    const bob = opts.bob ?? 0 // walk bob is baked into the walk frame
    const img = this.actorPool[this.actorPoolIdx]
    this.actorImage(key, px(gx, gy), py(gx, gy), depthBase + Math.min(0.09, Math.max(0, (gx + gy + 60) * 0.0004)), opts.light ?? 1)
    const placed = img ?? this.actorPool[this.actorPoolIdx - 1]!
    placed.setOrigin(32 / 64, (76 - bob) / 84).setDisplaySize(64, 84)
  }

  /** Vehicle as cached sprite; anchor = ground centre px(gx,gy). */
  private vehicleSprite(depthBase: number, v: VehicleDraw, t: number, night: boolean): void {
    const rotQ = v.parked ? -1 : Math.floor(t * 3) % 3
    const key = `v-${v.kind}-${v.color}-${v.dir}-${v.axis}-${night ? 1 : 0}-${v.parked ? 1 : 0}-${rotQ}`
    if (!this.actorTex.has(key)) {
      // Ground centre at (150,120): gx-gy=-10.3125, gx+gy=3.5.
      this.bakeActor(key, 300, 170, (g) => {
        if (v.kind === 'bike') bike(g, -3.40625, 6.90625, v.dir, v.color, night, v.parked, rotQ >= 0 ? rotQ / 3 : 0.6, v.axis)
        else car(g, -3.40625, 6.90625, v.dir, v.color, night, rotQ >= 0 ? rotQ / 3 : 0, v.axis)
      }, 1.25)
    }
    this.actorTex.delete(key); this.actorTex.set(key, key) // LRU touch
    this.actorImage(key, px(v.gx, v.gy), py(v.gx, v.gy),
      depthBase + Math.min(0.09, Math.max(0, (v.gx + v.gy + 60) * 0.0004)), 1)
    const placed = this.actorPool[this.actorPoolIdx - 1]!
    placed.setOrigin(150 / 300, 120 / 170).setDisplaySize(300, 170)
  }

  private draw(t: number, game: GameState | null, minigame: boolean): void {
    const g = this.gfx
    if (!g || !this.farGfx) return
    const phase = this.phaseOf(game)
    const night = phase === 'malam' || phase === 'tutup'
    const skyPhase = this.skyPhaseOf(phase)
    const minute = game?.minute ?? 600
    this.darkness = darknessAt(minute)
    this.warmth = warmthAt(minute)
    this.lightF = 1 - 0.22 * this.darkness
    if (skyPhase !== this.skyPhase) {
      // Phase boundary: crossfade every baked layer (sky, skyline,
      // city chunks, resto, sign) instead of popping.
      // Longer crossfade when the boundary was already approaching: the
      // darkness ramp has been visibly changing for a while, so a 3.8s
      // cut at the boundary is what reads as flicker.
      const mins = minutesToBoundary(minute)
      const stretch = Math.min(1, Math.max(0, (240 - mins) / 240))
      this.fadeMs = PHASE_FADE_MS + (PHASE_FADE_MAX_MS - PHASE_FADE_MS) * stretch
      this.fadeStartAt = performance.now()
      this.bakeSky(phase, true)
    } else if (this.skyDirtyAt && performance.now() >= this.skyDirtyAt) {
      this.bakeSky(phase)
    }
    this.updateFade()
    this.drawGrade()
    const cam = this.cameras.main
    const view = cam.worldView
    this.viewX = view.x; this.viewY = view.y; this.viewW = view.width; this.viewH = view.height
    this.syncBounds(cam.zoom)
    const mid = cam.midPoint
    this.lastCenterX = mid.x; this.lastCenterY = mid.y
    this.layoutSky()
    this.drawClouds(t)
    this.ensureChunks(skyPhase)
    // Cull the ~90 city label texts to the view (each is its own
    // texture/draw call when visible to the renderer).
    for (const label of this.cityLabelTexts) {
      label.setVisible(this.inView(label.x, label.y, 220))
    }
    g.clear(); this.farGfx.clear()
    this.actorPoolIdx = 0
    // City-wide zoom: actors are a few px; skip them entirely.
    const actorsVisible = cam.zoom / this.dpr >= 0.28
    if (actorsVisible) this.drawFarLife(this.farGfx, t, night)
    const restoVisible = this.inView(RESTO_BOUNDS.x + RESTO_BOUNDS.w / 2, RESTO_BOUNDS.y + RESTO_BOUNDS.h / 2, RESTO_BOUNDS.w / 2)
    if (this.restoImg) this.restoImg.setVisible(restoVisible)
    if (this.labels) this.labels.setVisible(restoVisible)
    if (restoVisible) {
      this.ensureResto(game, phase, night)
      if (actorsVisible) this.drawRestoDynamic(g, t, game, phase)
    }
    if (actorsVisible) this.drawStreetLife(g, t, game, night)
    for (let i = this.actorPoolIdx; i < this.actorPool.length; i++) this.actorPool[i]!.setVisible(false)
    if (this.darkness > 0.03) {
      const la = this.darkness
      for (const [lx, ly] of [[px(2.6, 5.4), py(2.6, 5.4, 66)], [px(7.6, 5.4), py(7.6, 5.4, 66)]] as const) {
        if (!this.inView(lx, ly, 60)) continue
        g.fillStyle(0xffb85a, 0.05 * la); g.fillCircle(lx, ly, 34)
        g.fillStyle(0xffc46b, 0.08 * la); g.fillCircle(lx, ly, 24)
        g.fillStyle(0xffd98a, 0.12 * la); g.fillCircle(lx, ly, 15)
        g.fillStyle(0xffe9b0, la); g.fillCircle(lx, ly, 6)
      }
    }
    if (minigame && this.miniGfx) this.drawMinigame(this.miniGfx)
    else {
      this.miniGfx?.clear()
      if (this.marker) { this.marker.destroy(); this.marker = null; this.activeMinigame = null }
    }
  }

  /** Crossfade progress 0..1 (1 = no fade running). */
  private fadeProgress(): number {
    if (!this.fadeStartAt) return 1
    return smooth((performance.now() - this.fadeStartAt) / this.fadeMs)
  }

  private updateFade(): void {
    if (!this.fadeStartAt) return
    const p = this.fadeProgress()
    for (const img of this.chunks.values()) img.setAlpha(p)
    if (this.restoImg) this.restoImg.setAlpha(p)
    if (this.signImg) this.signImg.setAlpha(p)
    if (this.skyImg) this.skyImg.setAlpha(p)
    if (this.skyTile) this.skyTile.setAlpha(p)
    for (const f of this.fadingImgs) {
      if (f.kind === 'chunk') {
        // old chunk stays opaque until the new-phase chunk for the
        // same cell has baked, else the city goes see-through
        const cell = f.key.replace(/^(city|mid|front|east)-[^-]+-/, '$1-')
        const replaced = [...this.chunks.keys()].some((k) => k.replace(/^(city|mid|front|east)-[^-]+-/, '$1-') === cell)
        f.obj.setAlpha(replaced ? 1 - p : 1)
      } else f.obj.setAlpha(1 - p)
    }
    for (const t of this.fadingTexts) t.setAlpha(1 - p)
    if (p >= 1) {
      for (const f of this.fadingImgs) { f.obj.destroy(); this.textures.remove(f.key) }
      this.fadingImgs = []
      for (const t of this.fadingTexts) t.destroy()
      this.fadingTexts = []
      for (const img of this.chunks.values()) img.setAlpha(1)
      this.restoImg?.setAlpha(1); this.skyImg?.setAlpha(1); this.skyTile?.setAlpha(1); this.signImg?.setAlpha(1)
      for (const t of this.cityLabelTexts) t.setAlpha(1)
      this.fadeStartAt = 0
    }
  }

  /** Screen-space gradual light: dusk warmth + night blue ramp. */
  private drawGrade(): void {
    const g = this.gradeGfx
    if (!g) return
    g.clear()
    const warmA = this.warmth * 0.12
    const darkA = this.darkness * 0.15
    if (warmA < 0.004 && darkA < 0.004) return
    const cam = this.cameras.main
    const z = cam.zoom
    const x = this.vw / 2 - (this.vw / z) / 2
    const y = this.vh / 2 - (this.vh / z) / 2
    if (warmA >= 0.004) { g.fillStyle(0xf6a85a, warmA); g.fillRect(x, y, this.vw / z, this.vh / z) }
    if (darkA >= 0.004) { g.fillStyle(0x141c3a, darkA); g.fillRect(x, y, this.vw / z, this.vh / z) }
  }

  /**
   * Static city baked in 640-world-unit chunks around the camera,
   * supersampled (chunkSS) with linear filtering. Three layers: city,
   * mid occluders (in front of north/west traffic), front occluders
   * (in front of main/cross/south traffic).
   *
   * Perf: the needed-set/pending list is rebuilt only when the chunk
   * range, phase, or branch signature changes — a steady pan inside
   * one range costs a few integer compares per frame. Baking is
   * time-sliced: at most 2 chunks/frame, the second only if the
   * first was fast, city layer before occluders, nearest first.
   */
  private ensureChunks(phase: SkyPhase): void {
    const game = useGameStore.getState().game
    const branches = game?.branches ?? null
    if (branches !== this.branchRef) {
      this.branchRef = branches
      const map: BranchStatusMap = {}
      for (const b of branches ?? []) map[b.id] = b.status
      this.branchMap = map
      this.chunkBranchSig = BRANCH_PLOTS.map((p) => map[p.id] ?? 'broken').join(',')
    }
    const sidePlots = game?.sidePlots ?? null
    if (sidePlots !== this.sideRef) {
      this.sideRef = sidePlots
      this.sideMap = {
        rumahUni: sidePlots?.rumahUni.status ?? 'neighbour',
        kosPutra: sidePlots?.kosPutra.status ?? 'neighbour',
      }
      this.chunkSideSig = `${this.sideMap.rumahUni},${this.sideMap.kosPutra}`
    }
    const sigNow = `${this.chunkBranchSig}|${this.chunkSideSig}`
    if (this.chunkPhase !== phase || sigNow !== this.chunkSigApplied) {
      const phaseChanged = this.chunkPhase !== '' && this.chunkPhase !== phase
      this.chunkPhase = phase
      this.chunkSigApplied = sigNow
      if (phaseChanged) {
        // crossfade: old chunks/labels fade out under the new phase
        for (const [key, img] of this.chunks) this.fadingImgs.push({ obj: img, key, kind: 'chunk' })
        this.fadingTexts.push(...this.cityLabelTexts)
      } else {
        for (const [key, img] of this.chunks) { img.destroy(); this.textures.remove(key) }
        for (const t of this.cityLabelTexts) t.destroy()
      }
      this.chunks.clear()
      this.cityLabelTexts = []
      this.cityLabelsBuilt = false
      this.chunkRangeKey = ''
      this.pendingJobs = []
      this.pendingIdx = 0
      this.prefetchJobs = []
    }
    const view = this.cameras.main.worldView
    // At city-wide zoom the mid/front occluder layers are imperceptible
    // (traffic is a few px) but would triple the bake queue, so only
    // the city layer queues until the player zooms back in. Threshold is
    // the zoom where a chunk texel is about one screen pixel: below it
    // the extra layers are invisible anyway, above it they matter.
    const zoomCss = this.cameras.main.zoom / this.dpr
    const occluders = zoomCss >= 0.6
    // City-wide zoom bakes at low supersample + no disorder detail:
    // texels are far below screen pixels there, so full-SS chunks
    // were pure bake/fill cost. Zooming in re-queues hi-tier chunks.
    const lo = !occluders
    const cx0 = Math.max(0, Math.floor((view.x - CHUNK_MARGIN - WORLD.x) / CHUNK))
    const cy0 = Math.max(0, Math.floor((view.y - CHUNK_MARGIN - WORLD.y) / CHUNK))
    const cx1 = Math.min(Math.ceil(WORLD.w / CHUNK) - 1, Math.floor((view.x + view.width + CHUNK_MARGIN - WORLD.x) / CHUNK))
    const cy1 = Math.min(Math.ceil(WORLD.h / CHUNK) - 1, Math.floor((view.y + view.height + CHUNK_MARGIN - WORLD.y) / CHUNK))
    const rangeKey = `${phase}|${this.chunkSigApplied}|${occluders ? 1 : 0}|${cx0},${cy0},${cx1},${cy1}`
    if (rangeKey !== this.chunkRangeKey) {
      this.chunkRangeKey = rangeKey
      const layers = occluders ? [
        { name: 'city', depth: 1, prio: 0 },
        { name: 'mid', depth: 2.5, prio: 1 },
        // KOS PUTRA only: east neighbour stands in front of the resto
        // platform corner in iso depth, above the baked resto (3).
        { name: 'east', depth: 3.05, prio: 2 },
        { name: 'front', depth: 3.5, prio: 3 },
      ] as const : [
        { name: 'city', depth: 1, prio: 0 },
      ] as const
      const needed = new Set<string>()
      const pending: (ChunkJob & { prio: number })[] = []
      const viewCx = view.x + view.width / 2
      const viewCy = view.y + view.height / 2
      for (const layer of layers) {
        for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
          // east layer only exists around KOS PUTRA (world ~600..920, 80..420)
          if (layer.name === 'east') {
            const bx = WORLD.x + cx * CHUNK; const by = WORLD.y + cy * CHUNK
            if (bx + CHUNK < 560 || bx > 960 || by + CHUNK < 40 || by > 460) continue
          }
          const key = `${layer.name}-${phase}-${lo ? 'lo-' : ''}${cx}-${cy}`
          needed.add(key)
          if (!this.chunks.has(key)) {
            const dx = WORLD.x + cx * CHUNK + CHUNK / 2 - viewCx
            const dy = WORLD.y + cy * CHUNK + CHUNK / 2 - viewCy
            pending.push({ key, layer: layer.name, depth: layer.depth, cx, cy, dist: dx * dx + dy * dy, prio: layer.prio, lo })
          }
        }
      }
      // Dispose chunks well outside the view to bound GPU memory.
      for (const [key, img] of this.chunks) {
        if (needed.has(key)) continue
        const far = img.x + CHUNK < view.x - 900 || img.x > view.x + view.width + 900 ||
          img.y + CHUNK < view.y - 900 || img.y > view.y + view.height + 900
        if (far) { img.destroy(); this.textures.remove(key); this.chunks.delete(key) }
      }
      pending.sort((a, b) => a.prio - b.prio || a.dist - b.dist)
      this.pendingJobs = pending
      this.pendingIdx = 0
    }
    // Time-sliced baking: at most ~8ms of bake work per frame. A single
    // chunk can cost 500ms-2s (it re-draws the whole city into a
    // supersampled texture), and a bake cannot be cut in half once it
    // starts, so the loop must start at most ONE chunk per frame; the
    // 8ms budget then only decides whether there is room for anything
    // else. Starting six per frame was what made panning stutter.
    const frameStart = performance.now()
    let baked = 0
    while (this.pendingIdx < this.pendingJobs.length && baked < 1) {
      const job = this.pendingJobs[this.pendingIdx++]!
      if (this.chunks.has(job.key)) continue
      this.bakeChunk(job, phase)
      baked++
      if (performance.now() - frameStart > 8) break
    }
    // Idle prefetch: once the view is fully baked, bake the ring of
    // city chunks just outside it (one per frame, only while fps is
    // healthy) so panning into new streets doesn't hitch on bake.
    if (this.pendingIdx >= this.pendingJobs.length && !lo && this.game.loop.actualFps > 45) {
      if (!this.prefetchJobs.length) {
        for (let cy = cy0 - 1; cy <= cy1 + 1; cy++) for (let cx = cx0 - 1; cx <= cx1 + 1; cx++) {
          if (cx >= cx0 && cx <= cx1 && cy >= cy0 && cy <= cy1) continue
          if (cx < 0 || cy < 0 || cx > Math.ceil(WORLD.w / CHUNK) - 1 || cy > Math.ceil(WORLD.h / CHUNK) - 1) continue
          const key = `city-${phase}-${cx}-${cy}`
          if (!this.chunks.has(key)) {
            this.prefetchJobs.push({ key, layer: 'city', depth: 1, cx, cy, dist: 0 })
          }
        }
      }
      const job = this.prefetchJobs.shift()
      if (job && !this.chunks.has(job.key)) this.bakeChunk(job, phase)
    } else if (lo) this.prefetchJobs = []
  }

  private bakeChunk(job: ChunkJob, phase: SkyPhase): void {
    const chunkX = WORLD.x + job.cx * CHUNK
    const chunkY = WORLD.y + job.cy * CHUNK
    const bounds: Bounds = { x: chunkX, y: chunkY, w: CHUNK, h: CHUNK }
    const started = performance.now()
    const g = this.make.graphics({}, false)
    if (job.layer === 'city') {
      const labels = drawCity(g, phase, bounds, this.branchMap, this.sideMap, !job.lo)
      if (!this.cityLabelsBuilt) {
        this.cityLabelsBuilt = true
        for (const l of labels) {
          this.cityLabelTexts.push(this.add.text(l.x, l.y, l.text, {
            fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif', fontSize: l.size ?? '12px', fontStyle: 'bold',
            color: l.fg ?? '#F6EBD3', backgroundColor: l.bg, padding: { x: 7, y: 2 }, resolution: 2,
          }).setOrigin(0.5).setDepth(l.depth ?? 4).setAlpha(this.fadeStartAt ? this.fadeProgress() : 1))
        }
      }
    } else {
      drawForegroundOccluders(g, phase, job.layer, bounds, this.branchMap, this.sideMap)
    }
    const ss = job.lo ? Math.min(this.chunkSS, 0.55) : this.chunkSS
    const texSize = Math.round(CHUNK * ss)
    g.setScale(ss)
    const rt = this.add.renderTexture(0, 0, texSize, texSize).setVisible(false)
    rt.draw(g, -chunkX * ss, -chunkY * ss)
    rt.render()
    rt.saveTexture(job.key)
    rt.destroy(); g.destroy()
    const img = this.add.image(chunkX, chunkY, job.key).setOrigin(0).setDepth(job.depth)
    img.setDisplaySize(CHUNK, CHUNK)
    if (this.fadeStartAt) img.setAlpha(this.fadeProgress())
    this.chunks.set(job.key, img)
    // Drop the other tier of the same cell now its replacement exists.
    const otherKey = job.lo
      ? `${job.layer}-${phase}-${job.cx}-${job.cy}`
      : `${job.layer}-${phase}-lo-${job.cx}-${job.cy}`
    const other = this.chunks.get(otherKey)
    if (other && !this.fadeStartAt) { other.destroy(); this.textures.remove(otherKey); this.chunks.delete(otherKey) }
    const ms = performance.now() - started
    this.perfBakeMs += ms; this.perfBakeCount++
    if (ms > this.perfBakeMax) this.perfBakeMax = ms
    if (ms > 60) console.info(`[city] chunk ${job.key} baked in ${ms.toFixed(0)}ms`)
  }

  /** Etalase batches + a signature of what is actually visible. */
  private etalaseBatches(game: GameState | null): { menu: DishId; portions: number }[] {
    return game
      ? (Object.keys(TYCOON.menu.dishes) as DishId[])
        .filter((id) => game.menu[id]?.unlocked)
        .map((id) => ({ menu: id, portions: game.menu[id].sajian }))
      : [{ menu: 'telur_dadar' as DishId, portions: 18 }, { menu: 'ayam_pop' as DishId, portions: 14 }]
  }

  /**
   * Static resto (building, roof, kitchen, tables, etalase, pasar
   * stalls, crates) baked to one supersampled texture; rebaked only
   * when the phase or the visible etalase stacks change. People and
   * steam stay dynamic in drawRestoDynamic.
   */
  private ensureResto(game: GameState | null, phase: Phase, night: boolean): void {
    const batches = this.etalaseBatches(game)
    let sig = phase
    for (const b of batches) {
      sig += `|${b.menu}:${b.portions < 1 ? 0 : Math.max(1, Math.min(6, Math.ceil(b.portions / 6)))}`
    }
    if (sig === this.restoSig && this.restoImg) return
    const phaseChanged = this.restoSig !== '' && this.restoSig.split('|')[0] !== phase
    this.restoSig = sig
    const g = this.make.graphics({}, false)
    this.drawRestoStatic(g, phase, night, batches)
    const texW = Math.round(RESTO_BOUNDS.w * RESTO_SS)
    const texH = Math.round(RESTO_BOUNDS.h * RESTO_SS)
    g.setScale(RESTO_SS)
    const key = `resto-static-${++this.restoTexSeq}`
    const rt = this.add.renderTexture(0, 0, texW, texH).setVisible(false)
    rt.draw(g, -RESTO_BOUNDS.x * RESTO_SS, -RESTO_BOUNDS.y * RESTO_SS)
    rt.render()
    rt.saveTexture(key)
    rt.destroy(); g.destroy()
    if (phaseChanged && this.restoImg) {
      this.fadingImgs.push({ obj: this.restoImg, key: this.restoImg.texture.key, kind: 'resto' })
      this.restoImg = this.add.image(RESTO_BOUNDS.x, RESTO_BOUNDS.y, key).setOrigin(0).setDepth(3)
        .setAlpha(this.fadeStartAt ? this.fadeProgress() : 1)
    } else if (this.restoImg) {
      const old = this.restoImg.texture.key
      this.restoImg.setTexture(key)
      if (old !== key) this.textures.remove(old)
    } else this.restoImg = this.add.image(RESTO_BOUNDS.x, RESTO_BOUNDS.y, key).setOrigin(0).setDepth(3)
    this.restoImg.setDisplaySize(RESTO_BOUNDS.w, RESTO_BOUNDS.h)
    this.restoImg.setVisible(true)
  }

  private drawRestoStatic(
    g: Phaser.GameObjects.Graphics, phase: Phase, night: boolean,
    batches: { menu: DishId; portions: number }[],
  ): void {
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
    // Gonjong roof over the back of the resto: continuous concave-horn
    // silhouette (centre tallest), extruded in depth; open front stays
    // clear so etalase/sign/interior remain readable.
    slab(g, X0 - 0.15, Y0 - 0.25, X1 + 0.15, 2.95, 116, shade(0x4a3226, 0.72))
    drawGonjongRoof(g, X0 - 0.18, X1 + 0.18, 0.72, 2.78, 118, 104, 0x4a3226,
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
    this.drawKitchenStatic(g, phase)
    this.drawTablesStatic(g)
    this.drawEtalase(g, batches)
    if (phase === 'belanja') {
      // Pasar pagi stalls (structure; vendors stay dynamic)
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
      }
    }
    // Crates by the queue (were redrawn with street life every frame)
    box(g, 1.35, 5.15, 1.85, 5.6, 0, 26, 0xb08954)
    box(g, 1.5, 5.25, 1.95, 5.65, 26, 46, 0xc9a86a)
  }

  /** Animated resto bits over the baked static layer: steam + people. */
  private drawRestoDynamic(g: Phaser.GameObjects.Graphics, t: number, game: GameState | null, phase: Phase): void {
    const light = this.lightF
    if (phase === 'masak' || phase === 'jualan') {
      for (let i = 0; i < 3; i++) {
        const x = px(2.55 + i * 0.55, 1.6); const y = py(2.55 + i * 0.55, 1.6, 42)
        for (let s = 0; s < 3; s++) {
          const rise = ((t * 14 + s * 16 + i * 9) % 44)
          g.fillStyle(0xffffff, 0.5 - rise / 110)
          g.fillCircle(x + Math.sin(t * 2 + s + i) * 5, y - 12 - rise, 4 + rise / 7)
        }
      }
    }
    // Seated diners at the indoor meja makan (eating bob, plates in
    // front of them); count follows regulars, title screen shows 3.
    const diners = game ? Math.min(7, 2 + Math.floor(game.regulars.length / 2)) : 3
    const seats: [number, number, 1 | -1][] = []
    for (const [gx, gy] of INDOOR_TABLES) { seats.push([gx - 0.72, gy, 1]); seats.push([gx + 0.72, gy, -1]) }
    seats.slice(0, phase === 'malam' ? 3 : diners).forEach(([gx, gy, f], i) => {
      this.personSprite(3.1, gx, gy, SHIRTS[(i + 2) % SHIRTS.length] ?? 0x5a7a2e, {
        seated: true, bob: Math.sin(t * 2.6 + i * 1.9) * 1.5, scale: 0.98, facing: f, light,
        hijab: i % 3 === 0 ? [0x94586a, 0x4a7a72, 0xb0707e][i % 3] : undefined,
        peci: i % 4 === 2, cap: i % 5 === 4 ? 0x4a6a82 : undefined,
      })
    })
    this.drawTerraceDiners(g, t, game, light)
    const bob = Math.sin(t * 3) * 1.6
    if (phase === 'belanja') {
      this.personSprite(3.1, 0.4, 5.0, 0x9e4a3a, { bob, apron: true, light })
      for (let i = 0; i < 3; i++) {
        this.personSprite(3.1, -1.6 + i * 1.5 + 0.6, 4.45, SHIRTS[i + 1] ?? 0x2e7a6a, { bob: Math.sin(t * 2.6 + i) * 1.4, scale: 0.95 })
      }
    } else this.personSprite(3.1, 4.9, 3.75, 0x9e4a3a, { bob, apron: true, light })
    if (phase !== 'malam') this.personSprite(3.1, 3.1, 2.15, 0x4a6a82, { bob: Math.sin(t * 4 + 2) * 1.6, skin: 0xa86a42, peci: true, apron: true, light })
    if (phase === 'jualan' || !game) {
      // Uni serving: walks a loop between the meja makan with a tray
      const wp: [number, number][] = [[4.8, 3.25], [5.1, 2.2], [6.5, 3.1], [7.85, 3.2], [6.45, 4.05]]
      const seg = (t * 0.14) % wp.length
      const i0 = Math.floor(seg); const fr = seg - i0
      const [ax, ay] = wp[i0]!; const [bx, by] = wp[(i0 + 1) % wp.length]!
      const ux = ax + (bx - ax) * fr; const uy = ay + (by - ay) * fr
      this.personSprite(3.1, ux, uy, 0xb89a4a, { walk: t * 7.5, hijab: 0xc9a86a, skin: 0xd69a68, apron: true, light, facing: bx >= ax ? 1 : -1 })
      const tx = px(ux, uy); const ty = py(ux, uy, 40)
      g.fillStyle(0xd8dce0); g.fillEllipse(tx + 13, ty, 22, 8)
      g.fillStyle(0xffffff); g.fillEllipse(tx + 13, ty - 3, 15, 6)
      g.fillStyle(0x8a3b1e); g.fillEllipse(tx + 13, ty - 5, 10, 4.5)
    }
    if (phase === 'malam') {
      this.personSprite(3.1, 6.38, 2.75, 0x6a7a4a, { seated: true, facing: 1, hijab: 0x8a6a8e, skin: 0xb87a4e, light })
      this.personSprite(3.1, 7.82, 2.75, 0xb89a4a, { seated: true, facing: -1, hijab: 0xc9a86a, skin: 0xd69a68, light })
      this.personSprite(3.1, 7.1, 2.03, 0x4a6a82, { seated: true, skin: 0xa86a42, peci: true, light })
      for (const gx of [3.2, 5, 6.8]) {
        const x = px(gx, 3.2); const y = py(gx, 3.2, 118)
        g.lineStyle(2, 0x231a16); g.lineBetween(x, y, x, y + 22)
        g.fillStyle(0xffd98a); g.fillCircle(x, y + 28, 8)
      }
    }
  }

  /** Customers seated at outdoor terrace tables of bought side plots. */
  private drawTerraceDiners(g: Phaser.GameObjects.Graphics, t: number, game: GameState | null, light: number): void {
    if (!game) return
    let n = 0
    for (const id of ['rumahUni', 'kosPutra'] as const) {
      if (game.sidePlots[id]?.status !== 'open') continue
      for (const [gx, gy] of SIDE_TABLES[id]) {
        // 2 diners per table, eating bob; a third joins sometimes
        const spots: [number, number, 1 | -1][] = [[gx - 0.72, gy, 1], [gx + 0.72, gy, -1]]
        if (n % 2 === 0) spots.push([gx, gy + 0.72, 1])
        for (const [sx, sy, f] of spots) {
          if (!this.inView(px(sx, sy), py(sx, sy))) continue
          this.personSprite(3.1, sx, sy, SHIRTS[(n + 3) % SHIRTS.length] ?? 0x6a7a4a, {
            seated: true, bob: Math.sin(t * 2.5 + n * 1.7) * 1.5, scale: 0.98, facing: f, light,
            hijab: n % 3 === 1 ? [0x8a6a8e, 0xb0707e, 0x4a7a72][n % 3] : undefined,
            peci: n % 5 === 3, cap: n % 6 === 5 ? 0x94586a : undefined,
          })
          n++
        }
      }
      // pelayan serving the terrace when staffed, else player checks in
      const [tx, ty] = SIDE_TABLES[id][1]!
      const sway = Math.sin(t * 0.5 + (id === 'rumahUni' ? 0 : 2)) * 0.55
      this.personSprite(3.1, tx + sway, ty + 1.05, 0x2e7a6a, {
        walk: t * 7, apron: true, light, facing: Math.cos(t * 0.5) >= 0 ? 1 : -1,
        hijab: id === 'kosPutra' ? 0xc9a86a : undefined,
      })
    }
  }

  private drawKitchenStatic(g: Phaser.GameObjects.Graphics, phase: Phase): void {
    box(g, 2.25, 1.25, 4.1, 1.95, 8, 42, 0x8a8f96)
    box(g, 2.25, 2.5, 2.9, 4.2, 8, 40, 0xb08954)
    for (let i = 0; i < 3; i++) {
      const gx = 2.55 + i * 0.55; const gy = 1.6
      const x = px(gx, gy); const y = py(gx, gy, 42)
      g.fillStyle(0x3a3f4a); g.fillEllipse(x, y, 34, 15)
      g.fillStyle([0x8a3b1e, 0xe5a823, 0xa8261d][i] ?? 0x8a3b1e); g.fillEllipse(x, y - 3, 28, 12)
      if (phase === 'masak') { g.fillStyle(0xf2762e); g.fillEllipse(x, y + 12, 22, 8) }
    }
    box(g, 3.75, 2.2, 4.15, 2.6, 8, 34, 0xd8d2c4)
    box(g, 2.3, 4.35, 2.95, 4.9, 8, 30, 0xc9a86a)
    box(g, 2.95, 4.45, 3.45, 4.9, 8, 24, 0xb08954)
    const gx = px(4.35, 1.5); const gy = py(4.35, 1.5)
    g.fillStyle(0x3f7a5a); g.fillRoundedRect(gx - 9, gy - 34, 18, 34, 6)
  }

  private drawTablesStatic(g: Phaser.GameObjects.Graphics): void {
    // Meja makan + kursi that read at hero zoom (Tanaka: "i dont see
    // any chair or table"): one deep-red rug marks the dining zone on
    // the cream floor, tables wear cream cloths with a coloured skirt
    // + runner (brown-on-brown tops vanished against the counters),
    // chairs get coloured seat cushions and taller backs.
    slab(g, 4.9, 1.55, 7.95, 4.55, 8.7, 0x8f2a20)
    slab(g, 5.07, 1.72, 7.78, 4.38, 8.9, 0xa83a28)
    slab(g, 5.25, 1.9, 7.6, 4.2, 9.1, 0x93301f)
    INDOOR_TABLES.forEach(([gx, gy], i) => {
      const accent = i % 2 ? 0xa8261d : 0x0e7c6b
      g.fillStyle(0x1c2430, 0.22); g.fillEllipse(px(gx, gy) + 3, py(gx, gy) + 5, 92, 28)
      for (const [cx, cy, back] of [[gx - 0.72, gy, -1], [gx + 0.72, gy, 1], [gx, gy - 0.72, -1], [gx, gy + 0.72, 1]] as const) {
        // Chair, not crate: slim seat box, bright cushion, and a
        // see-through back (two posts + rails with gaps between).
        box(g, cx - 0.21, cy - 0.21, cx + 0.21, cy + 0.21, 8, 24, 0x9a7448)
        slab(g, cx - 0.25, cy - 0.25, cx + 0.25, cy + 0.25, 26, accent)
        const bx = px(cx, cy) + (back < 0 ? -13 : 13); const by = py(cx, cy, 26)
        g.fillStyle(0x6a4a2e)
        g.fillRect(bx - 8, by - 34, 4, 36); g.fillRect(bx + 4, by - 34, 4, 36)
        g.fillStyle(0xf6ebd3); g.fillRect(bx - 9, by - 36, 18, 7)
        g.fillStyle(accent); g.fillRect(bx - 8, by - 22, 16, 6)
      }
      box(g, gx - 0.16, gy - 0.16, gx + 0.16, gy + 0.16, 8, 38, 0x6a4a2e)
      slab(g, gx - 0.7, gy - 0.7, gx + 0.7, gy + 0.7, 38, accent)
      slab(g, gx - 0.68, gy - 0.68, gx + 0.68, gy + 0.68, 40.5, 0xfdf6e3)
      // tablecloth runner + plates of food + drinks + sambal bowl
      slab(g, gx - 0.68, gy - 0.17, gx + 0.68, gy + 0.17, 41.3, accent)
      for (const [ox, oy, col] of [[-0.32, -0.14, 'rendang'], [0.3, 0.22, 'ayam_pop'], [0.02, -0.38, 'dendeng']] as const) {
        g.fillStyle(0xffffff); g.fillEllipse(px(gx + ox, gy + oy), py(gx + ox, gy + oy, 43.5), 26, 12)
        g.fillStyle(MENU_COLORS[col] ?? 0x8a3b1e); g.fillEllipse(px(gx + ox, gy + oy), py(gx + ox, gy + oy, 45.5), 18, 9)
      }
      g.fillStyle(0xf2c14e); g.fillRect(px(gx + 0.42, gy - 0.28) - 3, py(gx + 0.42, gy - 0.28, 56), 6, 13)
      g.fillStyle(0xb5762e); g.fillRect(px(gx - 0.46, gy + 0.34) - 3, py(gx - 0.46, gy + 0.34, 56), 6, 13)
      g.fillStyle(0xa8261d); g.fillEllipse(px(gx, gy + 0.05), py(gx, gy + 0.05, 46.5), 14, 7.5)
    })
    // Pendant lamps over the dining rug: eye lands on the zone even
    // before the furniture resolves. Shades sit above diner heads.
    for (const [lx, col] of [[5.9, 0xa8261d], [6.6, 0x0e7c6b], [7.3, 0xa8261d]] as const) {
      const x = px(lx, 3.15); const y = py(lx, 3.15, 118)
      g.lineStyle(2, 0x231a16); g.lineBetween(x, y, x, y + 20)
      g.fillStyle(col); g.fillTriangle(x - 13, y + 32, x + 13, y + 32, x, y + 18)
      g.fillStyle(0xffe9a8); g.fillEllipse(x, y + 33, 18, 6)
    }
  }

  private drawEtalase(g: Phaser.GameObjects.Graphics, batches: { menu: DishId; portions: number }[]): void {
    box(g, 3.2, 4.15, 6.6, 4.8, 8, 52, 0x6a4a2e)
    slab(g, 3.15, 4.1, 6.65, 4.85, 54, 0x8a6540)
    poly(g, [[px(3.3, 4.75), py(3.3, 4.75, 96)], [px(6.5, 4.75), py(6.5, 4.75, 96)], [px(6.5, 4.75), py(6.5, 4.75, 54)], [px(3.3, 4.75), py(3.3, 4.75, 54)]], 0xbfe3ea, 0.35)
    slab(g, 3.3, 4.2, 6.5, 4.75, 96, 0xd8f0f4, 0.4)
    // Etalase plates = unlocked dishes with sajian ready (title screen
    // shows the two starting dishes). Stack height follows portions.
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
    // Kulkas minuman against the back wall by the dapur. It used to
    // stand flush with the open east edge (gx 7.55..8.0), where it
    // read as a grey pillar hanging over the gang/KOS PUTRA.
    box(g, 4.35, 1.2, 4.8, 1.8, 8, 72, 0xd8e4ea)
    poly(g, [[px(4.4, 1.8), py(4.4, 1.8, 66)], [px(4.75, 1.8), py(4.75, 1.8, 66)], [px(4.75, 1.8), py(4.75, 1.8, 28)], [px(4.4, 1.8), py(4.4, 1.8, 28)]], 0x9fc6d8, 0.8)
  }

  /** Reused vehicle draw list (no per-frame allocation/sort closures). */
  private collectVehicles(far: boolean, includeParked: boolean): VehicleDraw[] {
    const pool = this.vehiclePool
    let n = 0
    const push = (gx: number, gy: number, kind: string, color: number, dir: 1 | -1, axis: 'x' | 'y', parked: boolean) => {
      if (!this.inView(px(gx, gy), py(gx, gy), 180)) return
      let slot = pool[n]
      if (!slot) { slot = { depth: 0, gx: 0, gy: 0, kind: '', color: 0, dir: 1, axis: 'x', parked: false }; pool[n] = slot }
      slot.depth = gx + gy; slot.gx = gx; slot.gy = gy; slot.kind = kind
      slot.color = color; slot.dir = dir; slot.axis = axis; slot.parked = parked
      n++
    }
    for (const v of this.traffic.vehicles) {
      const isFar = v.lane.route === 'north' || v.lane.route === 'west'
      if (isFar !== far) continue
      const { gx, gy } = vehiclePos(v)
      push(gx, gy, v.kind, v.color, v.lane.dir, v.lane.axis, false)
    }
    if (includeParked) {
      for (const parked of PARKED_BIKES) push(parked.gx, parked.gy, 'bike', parked.color, 1, 'x', true)
    }
    pool.length = n
    pool.sort((a, b) => a.depth - b.depth)
    return pool
  }

  private drawVehicles(depthBase: number, list: VehicleDraw[], t: number, night: boolean): void {
    for (const v of list) this.vehicleSprite(depthBase, v, t, night)
  }

  /** North/west ring traffic + pedestrians, under the mid occluders. */
  private drawFarLife(g: Phaser.GameObjects.Graphics, t: number, night: boolean): void {
    this.drawVehicles(2, this.collectVehicles(true, false), t, night)
    for (let i = 0; i < 6; i++) {
      const gx = ((t * (0.5 + (i % 3) * 0.13) + i * 13.7) % 92) - 34
      const gy1 = i % 2 ? -16.6 : -24.9
      if (this.inView(px(gx, gy1), py(gx, gy1))) {
        this.personSprite(2, gx, gy1, SHIRTS[(i + 2) % SHIRTS.length] ?? 0x6a7a4a,
          { walk: t * 7 + i * 1.9, scale: 0.92, facing: 1, light: this.lightF,
            hijab: i % 3 === 0 ? 0x8a6a8e : undefined, peci: i % 4 === 2 })
      }
      const gy = ((t * (0.55 + i * 0.1) + i * 11.3) % 84) - 30
      const gx2 = i % 2 ? -18.45 : -25.75
      if (this.inView(px(gx2, gy), py(gx2, gy))) {
        this.personSprite(2, gx2, gy, SHIRTS[(i + 4) % SHIRTS.length] ?? 0x6a7a4a,
          { walk: t * 7.2 + i * 2.3, scale: 0.92, facing: i % 2 ? -1 : 1, light: this.lightF,
            hijab: i % 3 === 1 ? 0x4a7a72 : undefined })
      }
    }
  }

  private drawStreetLife(g: Phaser.GameObjects.Graphics, t: number, game: GameState | null, night: boolean): void {
    const candidates = game?.candidates ?? []
    const queueLen = Math.min(5, candidates.length)
    for (let i = 0; i < queueLen; i++) {
      const customer = candidates[i]!
      const [gx, gy] = this.queuePos(i)
      if (!this.inView(px(gx, gy), py(gx, gy))) continue
      const variant = customer.id
      this.personSprite(3.1, gx, gy, SHIRTS[variant % SHIRTS.length] ?? 0x7a4f9e, {
        bob: Math.sin(t * 3.2 + i * 1.7) * 1.8,
        hijab: variant % 3 === 0 ? [0x8a6a8e, 0x4a7a72, 0xb0707e][variant % 3] : undefined,
        peci: variant % 5 === 2, cap: variant % 5 === 4 ? 0x4a6a82 : undefined,
        light: this.lightF,
      })
      // Patience bar tight above the head (peci top is y-60): the old
      // 48-wide bar at y-62 overlapped hair and stuck out sideways,
      // reading as detached from its owner.
      const x = px(gx, gy); const y = py(gx, gy) - 70
      g.fillStyle(0x231a16, 0.75); g.fillRoundedRect(x - 20, y, 40, 8, 4)
      const frac = Math.max(0, (customer.patienceDays * 6) / 30)
      g.fillStyle(frac > 0.35 ? 0x6fa04a : 0xe0483a); g.fillRoundedRect(x - 18, y + 2, 36 * frac, 4, 2)
    }
    for (let i = 0; i < 10; i++) {
      const gx = ((t * (0.5 + (i % 3) * 0.14) + i * 8.9) % 92) - 34
      const gy = i % 2 ? 13.35 : 5.95
      if (!this.inView(px(gx, gy), py(gx, gy))) continue
      this.personSprite(3.1, gx, gy, SHIRTS[(i + 3) % SHIRTS.length] ?? 0x6a7a4a,
        { walk: t * 7 + i * 2.1, scale: 0.92, facing: 1, light: this.lightF,
          hijab: i % 3 === 0 ? 0x4a7a72 : undefined, peci: i % 4 === 1, cap: i % 4 === 3 ? 0x94586a : undefined })
    }
    for (let i = 0; i < 6; i++) {
      const gy = ((t * (0.55 + i * 0.11) + i * 12.7) % 84) - 30
      const gx = i % 2 ? 21.15 : 13.85
      if (!this.inView(px(gx, gy), py(gx, gy))) continue
      this.personSprite(3.1, gx, gy, SHIRTS[(i + 1) % SHIRTS.length] ?? 0x6a7a4a,
        { walk: t * 7.4 + i * 1.7, scale: 0.92, facing: i % 2 ? -1 : 1, light: this.lightF,
          hijab: i % 3 === 1 ? 0x8a6a8e : undefined })
    }
    for (let i = 0; i < 6; i++) {
      const gx = ((t * (0.45 + (i % 3) * 0.12) + i * 14.3) % 92) - 34
      const gy = i % 2 ? 27.35 : 39.05
      if (!this.inView(px(gx, gy), py(gx, gy))) continue
      this.personSprite(3.1, gx, gy, SHIRTS[(i + 1) % SHIRTS.length] ?? 0x6a7a4a,
        { walk: t * 6.8 + i * 2.7, scale: 0.92, facing: 1, light: this.lightF,
          hijab: i % 3 === 2 ? 0xb0707e : undefined, peci: i % 4 === 0 })
    }
    // Vehicles: one lane per direction with follow gaps and perempatan
    // yielding (traffic.ts), drawn back-to-front by iso depth so a nearer
    // vehicle occludes a farther one instead of painting over it.
    this.drawVehicles(3.1, this.collectVehicles(false, true), t, night)
  }

  queuePos(i: number): [number, number] {
    return [3.7 + i * 0.78, 5.35 + (i % 2) * 0.22]
  }

  private label(x: number, y: number, text: string, bg: string, fg = '#F6EBD3', size = '13px'): void {
    const obj = this.add.text(x, y, text, {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif', fontSize: size, fontStyle: 'bold', color: fg,
      backgroundColor: bg, padding: { x: 8, y: 3 }, resolution: 2,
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
    // Unique key per bake: a fading old sign must never share (and
    // lose) its texture when labels rebuild mid-transition.
    const key = `resto-sign-${night ? 'night' : 'day'}-${++this.signTexSeq}`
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
    const img = this.add.image(px(gx0, gy), py(gx0, gy, zTop), key)
      .setOrigin(0, 0).setDisplaySize(cw / SS, ch / SS)
    return img
  }

  private syncLabels(game: GameState | null, minigameMenu: string | null): void {
    const phase = this.phaseOf(game)
    const candidates = game?.candidates ?? []
    const queueLen = Math.min(5, candidates.length)
    let sig = `${phase}|${minigameMenu ?? ''}`
    for (let i = 0; i < queueLen; i++) sig += `,${candidates[i]!.id}`
    // Minigame overlay is screen-space: rebuild its texts on resize.
    if (minigameMenu) sig += `|${Math.round(this.cssW)}x${Math.round(this.cssH)}`
    if (sig === this.labelSig) return
    const labelPhaseChanged = this.labelSig !== '' && this.labelSig.split('|')[0] !== phase
    this.labelSig = sig
    if (labelPhaseChanged && this.signImg) {
      this.labels?.remove(this.signImg, false)
      this.signImg.setDepth(5)
      this.fadingImgs.push({ obj: this.signImg, key: this.signImg.texture.key, kind: 'sign' })
      this.signImg = null
    }
    const oldSignKey = !labelPhaseChanged ? this.signImg?.texture.key : undefined
    this.labels?.removeAll(true)
    if (oldSignKey) this.textures.remove(oldSignKey)
    for (const z of this.zones) z.destroy()
    this.zones = []
    for (const tx of this.miniTexts) tx.destroy()
    this.miniTexts = []
    this.miniZone = null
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
    this.signImg = sign
    if (sign) {
      if (labelPhaseChanged && this.fadeStartAt) sign.setAlpha(this.fadeProgress())
      this.labels?.add(sign)
    }
    // Zone labels are small signage ON the furniture fronts, not
    // floating pills over it: the old ETALASE/KASIR spots covered the
    // etalase glass, queue badges and the east meja makan + diners.
    this.label(px(4.55, 4.9), py(4.55, 4.9, 18), 'ETALASE', '#4F7A35', '#F6EBD3', '10px')
    // DAPUR sits below-left of the sign board (old spot at world
    // 528,33 landed right on it); this clears board, badges and toast.
    this.label(470, 74, 'DAPUR', '#B85C2E', '#F6EBD3', '10px')
    this.label(px(7.3, 4.9), py(7.3, 4.9, 26), 'KASIR', '#2E5F7A', '#F6EBD3', '10px')
    if (phase === 'belanja') this.label(px(0.2, 5.1), py(0.2, 5.1, 110), 'PASAR PAGI', '#4F7A35', '#F6EBD3', '14px')
    // On the eave face west of the tables, above the diners' heads;
    // same name day and night.
    this.label(px(5.6, 2.6), py(5.6, 2.6, 96), 'MEJA MAKAN', '#7A4F9E', '#F6EBD3', '10px')
    // ANTRE sign sits left of the queue start, arrow pointing right at
    // customer 1: overhead badges run diagonally through world
    // x~415-539, y~113-182 (positions 1-5), so the old spot above the
    // etalase (x~400-520, y~127-145) crossed badges 1-3. This spot
    // (x~280-400, y~191-209) clears every badge, patience bar
    // (x>=407), the sale toast (~396-506, 166-185) and ETALASE.
    if (phase === 'jualan' && queueLen) this.label(340, 200, 'ANTRE DI SINI →', '#E5A823', '#231A16', '12px')
    for (let i = 0; i < queueLen; i++) {
      const customer = candidates[i]!
      const [gx, gy] = this.queuePos(i)
      const x = px(gx, gy); const y = py(gx, gy)
      // Queue number overhead, above the patience bar (y-70..-62):
      // badge bottom at y-76 keeps a clear gap from the bar.
      this.label(x - 4, y - 86, `${i + 1}`, '#E5A823', '#231A16', '13px')
      const zone = this.add.zone(x, y - 30, 76, 106).setInteractive({ useHandCursor: true })
      zone.on('pointerup', () => { if (!this.dragged) useGameStore.getState().serve(String(customer.id)) })
      this.zones.push(zone)
    }
    if (minigameMenu) {
      const menu = TYCOON.menu.dishes[minigameMenu as DishId]
      const u = Phaser.Math.Clamp(this.cssW / 640, 0.62, 1)
      // Font sizes in device px; drawMinigame positions/scales these
      // every frame so the overlay tracks zoom and viewport size.
      const title = this.add.text(0, 0, `Masak ${menu?.name ?? 'Masakan'} — stop di hijau!`, {
        fontFamily: 'system-ui, sans-serif', fontSize: `${Math.round(23 * u * this.dpr)}px`, fontStyle: 'bold', color: '#231A16',
      }).setOrigin(0.5).setDepth(10).setScrollFactor(0)
      const hint = this.add.text(0, 0, 'Klik / Spasi untuk berhenti', {
        fontFamily: 'system-ui, sans-serif', fontSize: `${Math.round(15 * u * this.dpr)}px`, color: '#6a5a44',
      }).setOrigin(0.5).setDepth(10).setScrollFactor(0)
      this.miniTexts = [title, hint]
      // Full-screen input zone behind the marker bar: one big target
      // instead of a 10x10 invisible box, so tapping anywhere in the
      // overlay stops the marker (and so does Space).
      const zone = this.add.zone(0, 0, this.vw, this.vh).setOrigin(0.5)
        .setInteractive({ useHandCursor: true }).setDepth(9).setScrollFactor(0)
      zone.setPosition(this.vw / 2, this.vh / 2)
      zone.on('pointerup', () => { if (!this.dragged) this.stopMinigame() })
      this.zones.push(zone)
      this.miniZone = zone
    }
  }

  /**
   * Screen-space minigame overlay, centred on the current viewport at
   * any aspect ratio/zoom. Layout in CSS px, converted to
   * scrollFactor-0 coords (which scale with camera zoom).
   */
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
    const z = this.cameras.main.zoom
    const X = (cssX: number) => this.vw / 2 + (cssX * this.dpr - this.vw / 2) / z
    const Y = (cssY: number) => this.vh / 2 + (cssY * this.dpr - this.vh / 2) / z
    const S = (cssSize: number) => (cssSize * this.dpr) / z
    const u = Phaser.Math.Clamp(this.cssW / 640, 0.62, 1)
    const panelW = Math.min(560 * u, this.cssW - 24)
    const panelH = 190 * u
    const cx = this.cssW / 2
    const cy = this.cssH / 2
    const barW = panelW - 80 * u
    const barX = cx - barW / 2
    const barY = cy + 1 * u // bar top; bar centre is cy + 23u like the old layout
    g.clear()
    g.fillStyle(0x231a16, 0.45); g.fillRect(X(0), Y(0), S(this.cssW), S(this.cssH))
    g.fillStyle(0xf6ebd3); g.fillRoundedRect(X(cx - panelW / 2), Y(cy - panelH / 2), S(panelW), S(panelH), S(18 * u))
    g.lineStyle(S(4), 0x231a16); g.strokeRoundedRect(X(cx - panelW / 2), Y(cy - panelH / 2), S(panelW), S(panelH), S(18 * u))
    g.fillStyle(0xd8c9a8); g.fillRoundedRect(X(barX), Y(barY), S(barW), S(44 * u), S(10 * u))
    g.fillStyle(0xe5a823); g.fillRect(X(cx - barW * 0.18), Y(barY), S(barW * 0.36), S(44 * u))
    g.fillStyle(0x4f7a35); g.fillRect(X(cx - barW * 0.06), Y(barY), S(barW * 0.12), S(44 * u))
    g.lineStyle(S(3), 0x231a16); g.strokeRoundedRect(X(barX), Y(barY), S(barW), S(44 * u), S(10 * u))
    if (!this.marker) this.marker = this.add.rectangle(0, 0, 8, 58, 0x231a16).setDepth(10).setScrollFactor(0)
    const pos = (this.markerX - 300) / 480
    this.marker.setPosition(X(barX + pos * barW), Y(barY + 22 * u))
    this.marker.setSize(S(8 * u), S(58 * u))
    const [title, hint] = this.miniTexts
    if (title) {
      // Shrink long dish names to fit the panel on narrow phones.
      const fit = Math.min(1 / z, ((panelW - 24) * this.dpr) / Math.max(1, title.width * z))
      title.setPosition(X(cx), Y(cy - 53 * u)).setScale(fit)
    }
    if (hint) hint.setPosition(X(cx), Y(cy + 65 * u)).setScale(1 / z)
    if (this.miniZone) {
      this.miniZone.setPosition(this.vw / 2, this.vh / 2)
      this.miniZone.setSize(this.vw / z, this.vh / z)
      const input = this.miniZone.input
      if (input) { input.hitArea.width = this.vw / z; input.hitArea.height = this.vh / z }
    }
  }
}
