import './style.css'
import { createGame, type Snapshot } from './core/game'
import type { Tile } from './core/map'
import { townMap } from './data/town-map'
import { mountOverlay } from './render/overlay/overlay'
import { launch } from './render/phaser'

declare global {
  interface Window {
    /** 只在開發／測試模式存在，給 E2E 觀察核心狀態。 */
    __ember?: {
      snapshot(): Snapshot
      clientPointOf(tile: Tile): { x: number; y: number }
    }
  }
}

const game = createGame({ map: townMap })
const scene = launch(game)
mountOverlay(game)

if (import.meta.env.DEV) {
  window.__ember = {
    snapshot: () => game.snapshot(),
    clientPointOf: tile => scene.clientPointOf(tile),
  }
}
