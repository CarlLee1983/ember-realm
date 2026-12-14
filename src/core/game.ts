import { tileOf, type GameMap, type Point, type Tile } from './map'
import { Pathfinder } from './pathfinding'

/** 模擬的固定步長，外部給多少時間都切成這個大小推進。 */
export const STEP_MS = 10
/** 角色步行速度，單位為格／秒。 */
export const WALK_SPEED = 5

export type Command = { readonly type: 'move'; readonly to: Tile }

export interface Snapshot {
  readonly timeMs: number
  readonly player: Point & {
    /** 移動中的最終目的格；沒有在走時為 null。 */
    readonly destination: Tile | null
  }
}

export interface Game {
  readonly map: GameMap
  dispatch(command: Command): void
  advance(ms: number): void
  snapshot(): Snapshot
}

export function createGame({ map }: { map: GameMap }): Game {
  const pathfinder = new Pathfinder(map)
  let timeMs = 0
  let pending = 0
  let position: Point = map.spawn
  let route: Tile[] = []

  function move(to: Tile) {
    const from = tileOf(position)
    // 先回到目前所在格的中心再接新路徑，避免從兩格之間直線切過建築角落。
    const backToCenter = position.x === from.x && position.y === from.y ? [] : [from]
    route = [...backToCenter, ...pathfinder.findNearest(from, to)]
  }

  function destination(): Tile | null {
    const last = route.at(-1)
    return last ? Object.freeze({ x: last.x, y: last.y }) : null
  }

  function step() {
    let budget = (WALK_SPEED * STEP_MS) / 1000
    while (route.length > 0 && budget > 0) {
      const next = route[0]!
      const dx = next.x - position.x
      const dy = next.y - position.y
      const distance = Math.hypot(dx, dy)
      if (distance <= budget) {
        position = next
        route = route.slice(1)
        budget -= distance
      } else {
        position = { x: position.x + (dx / distance) * budget, y: position.y + (dy / distance) * budget }
        budget = 0
      }
    }
    timeMs += STEP_MS
  }

  return {
    map,
    dispatch(command) {
      move(command.to)
    },
    advance(ms) {
      pending += ms
      while (pending >= STEP_MS) {
        pending -= STEP_MS
        step()
      }
    },
    snapshot() {
      return Object.freeze({
        timeMs,
        player: Object.freeze({ x: position.x, y: position.y, destination: destination() }),
      })
    },
  }
}
