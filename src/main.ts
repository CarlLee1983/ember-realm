import './style.css'
import { createGame, type Snapshot } from './core/game'
import type { Tile } from './core/map'
import { mulberry32 } from './core/random'
import { monsterKinds } from './data/monsters'
import { recordAttackDistances } from './dev-hooks'
import { townMap } from './data/town-map'
import { mountOverlay } from './render/overlay/overlay'
import { launch } from './render/phaser'

declare global {
  interface Window {
    /** 只在開發／測試模式存在，給 E2E 觀察核心狀態。 */
    __ember?: {
      snapshot(): Snapshot
      clientPointOf(tile: Tile): { x: number; y: number }
      /** 訊息欄目前顯示的訊息，由舊到新。 */
      messages(): readonly string[]
      /** 每個 attack 事件發生時，玩家與該怪物的距離（格）。 */
      attackDistances(): readonly number[]
    }
  }
}

const core = createGame({ map: townMap, random: mulberry32(Date.now()), monsterKinds })
const attackDistances: number[] = []
const game = import.meta.env.DEV ? recordAttackDistances(core, attackDistances) : core
const scene = launch(game)
mountOverlay(game)

if (import.meta.env.DEV) {
  window.__ember = {
    snapshot: () => game.snapshot(),
    clientPointOf: tile => scene.clientPointOf(tile),
    messages: () => scene.messages(),
    attackDistances: () => attackDistances,
  }
}
