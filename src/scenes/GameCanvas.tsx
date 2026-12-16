import { useEffect, useRef } from 'react'
import Phaser from 'phaser'
import { WarungScene } from './warung-scene'

export function GameCanvas() {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!host.current) return
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host.current,
      width: 960,
      height: 600,
      pixelArt: true,
      backgroundColor: '#a8d4e8',
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [WarungScene],
      banner: false,
    })
    return () => { game.destroy(true) }
  }, [])
  const cam = (action: string) => window.dispatchEvent(new CustomEvent('resto-cam', { detail: action }))
  return (
    <div className="phaser-wrap">
      <div ref={host} className="phaser-host" aria-label="Adegan kota dan resto" />
      <div className="cam-controls" aria-label="Kamera">
        <button type="button" title="Perbesar" onClick={() => cam('in')}>+</button>
        <button type="button" title="Perkecil" onClick={() => cam('out')}>−</button>
        <button type="button" title="Ke resto" onClick={() => cam('resto')}>⌂</button>
        <button type="button" title="Lihat seluruh kota" onClick={() => cam('city')}>⛶</button>
      </div>
    </div>
  )
}
