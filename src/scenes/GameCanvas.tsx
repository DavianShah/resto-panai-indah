import { useEffect, useRef } from 'react'

/**
 * The Phaser scene is loaded lazily (dynamic import) so the ~1.2 MB
 * Phaser bundle ships as its own chunk and does not block first paint
 * of the React UI. The effect's cleanup flag cancels a pending load if
 * the component unmounts before the chunk arrives.
 *
 * Full-viewport canvas, no letterbox. The game size is the host's CSS
 * size multiplied by a capped devicePixelRatio (backing store =
 * CSS x DPR, so edges/text render crisp instead of nearest-neighbour
 * chunky), and the Scale Manager zoom of 1/DPR shrinks the CSS box
 * back to exactly fill the host at any aspect ratio. The scene reads
 * DPR back as 1/scale.zoom and CSS size as scale.width / DPR.
 *
 * DPR cap: at most 2, and at most ~4.2M backing pixels total, so a
 * big retina desktop does not pay full 2x fill-rate for a 2D scene.
 */
let dprStep = 0 // adaptive quality steps from the scene (0=full)
function renderDpr(cssW: number, cssH: number): number {
  const areaCap = Math.sqrt(4_200_000 / Math.max(1, cssW * cssH))
  const stepCap = [2, 1.6, 1.3][dprStep] ?? 1.3
  return Math.max(1, Math.min(window.devicePixelRatio || 1, stepCap, areaCap))
}

export function GameCanvas() {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!host.current) return
    const el = host.current
    const cssW = Math.max(1, el.clientWidth || window.innerWidth)
    const cssH = Math.max(1, el.clientHeight || window.innerHeight)
    let disposed = false
    // Structural type for the bits we touch after the lazy import.
    let game: { scale: { zoom: number; resize(w: number, h: number): unknown }; destroy(removeCanvas: boolean): void } | null = null
    let teardown: (() => void) | null = null

    void (async () => {
      // A failed lazy chunk (flaky mobile network, or a stale cached entry
      // after a redeploy) used to leave the blue background forever with no
      // way out but a refresh. Retry once, then surface the error.
      const load = async () => {
        try {
          return await Promise.all([import('phaser'), import('./warung-scene')])
        } catch {
          await new Promise((r) => setTimeout(r, 1200))
          return Promise.all([import('phaser'), import('./warung-scene')])
        }
      }
      let mods
      try {
        mods = await load()
      } catch (err) {
        window.dispatchEvent(new CustomEvent('resto-load-error', { detail: String(err) }))
        return
      }
      const [{ default: Phaser }, { WarungScene }] = mods
      if (disposed) return
      const dpr = renderDpr(cssW, cssH)
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: el,
        width: Math.round(cssW * dpr),
        height: Math.round(cssH * dpr),
        antialias: true,
        pixelArt: false,
        roundPixels: false,
        backgroundColor: '#a8d4e8',
        powerPreference: 'high-performance',
        scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
        scene: [WarungScene],
        banner: false,
      })
      let lastW = cssW
      let lastH = cssH
      const applySize = (w: number, h: number) => {
        if (w < 1 || h < 1 || (Math.abs(w - lastW) < 1 && Math.abs(h - lastH) < 1)) return
        lastW = w
        lastH = h
        const nextDpr = renderDpr(w, h)
        // Set zoom directly (not setZoom) so resize() below is the single
        // RESIZE event, already carrying the new DPR for the scene.
        game!.scale.zoom = 1 / nextDpr
        game!.scale.resize(Math.round(w * nextDpr), Math.round(h * nextDpr))
      }
      const observer = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect
        if (rect) applySize(rect.width, rect.height)
      })
      observer.observe(el)
      const onWindowResize = () => applySize(el.clientWidth, el.clientHeight)
      window.addEventListener('resize', onWindowResize)
      window.addEventListener('orientationchange', onWindowResize)
      const onDprStep = (e: Event) => {
        dprStep = (e as CustomEvent<number>).detail
        lastW = 0; lastH = 0 // force re-apply at the new cap
        applySize(el.clientWidth, el.clientHeight)
      }
      window.addEventListener('resto-dpr', onDprStep)
      teardown = () => {
        observer.disconnect()
        window.removeEventListener('resize', onWindowResize)
        window.removeEventListener('orientationchange', onWindowResize)
        window.removeEventListener('resto-dpr', onDprStep)
        game?.destroy(true)
        game = null
      }
    })()

    return () => {
      disposed = true
      teardown?.()
    }
  }, [])
  return (
    <div className="phaser-wrap">
      <div ref={host} className="phaser-host" aria-label="Adegan kota dan resto" />
    </div>
  )
}
