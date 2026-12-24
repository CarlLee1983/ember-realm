/** 混用樓層的石磚區收邊：石磚牆面只立在貼著可走格的一側；兩區都是實心的交界不立面，牆頂淡進暗岩。 */
import { isWalkable, terrainAt, type GameMap, type Tile } from '../core/map'
import { noise, smooth } from './cave-shape'
import type { Wall } from './dungeon-terrain'

/** 一般石磚牆的高度。 */
const inner = 56
/** 牆頂離洞窟實心格多少格內淡出。 */
const fadeCells = 2
/** 暗岩要多墊幾格：淡掉的牆頂高 56px，透出來的地面在它前方兩格。 */
const groundMargin = fadeCells + 3

type InCave = (x: number, y: number) => boolean

const open = (map: GameMap, x: number, y: number) => isWalkable(map, { x, y })

/** 格角（半格座標）到最近的洞窟實心格的距離，超過 reach 就回傳 reach。 */
function caveDistance(map: GameMap, inCave: InCave, cx: number, cy: number, reach: number) {
  let nearest = reach
  for (let y = Math.floor(cy - reach); y <= Math.ceil(cy + reach); y++) for (let x = Math.floor(cx - reach); x <= Math.ceil(cx + reach); x++) {
    if (!inCave(x, y) || open(map, x, y)) continue
    nearest = Math.min(nearest, Math.hypot(Math.max(0, Math.abs(cx - x) - .5), Math.max(0, Math.abs(cy - y) - .5)))
  }
  return nearest
}

/** 格角上牆頂的不透明度；相鄰的牆共用格角，淡出才會連續。可走格和朝可走格立面的牆，四角一律實心。 */
function cornerAlpha(map: GameMap, inCave: InCave, cx: number, cy: number) {
  if ([-.5, .5].some(dy => [-.5, .5].some(dx => {
    const x = cx + dx, y = cy + dy
    // 牆頂高 56px，蓋住的是後方（畫面上方）兩格內的地面：那裡有走道就不能透出去。
    return open(map, x + 1, y) || open(map, x, y + 1) || [0, 1, 2].some(step => open(map, x - step, y - step))
  }))) return 1
  const d = caveDistance(map, inCave, cx, cy, fadeCells + 1)
  // 雜訊打散，交界才不是一道跟著格線走的直邊。
  const alpha = d === 0 ? 0 : smooth(0, fadeCells, d + (noise(cx * .9, cy * .9) - .5) * 1.2)
  return Math.round(alpha * 4) / 4
}

/** 石磚區的牆照交界收邊。walls 只含石磚區的牆。 */
export function brickEdges(map: GameMap, walls: readonly Wall[], inCave: InCave): Wall[] {
  const heights = new Map(walls.map(wall => [wall.x + ',' + wall.y, wall.height]))
  return walls.map(wall => {
    const { x, y } = wall
    // 地圖最外圈的牆外面沒有東西可接，只立朝走道的面；不朝走道的和裡面的牆同高，牆頂才不會懸空。
    const rim = x <= 0 || y <= 0 || x >= map.width - 1 || y >= map.height - 1
    const height = rim && !open(map, x, y + 1) && !open(map, x + 1, y) ? Math.min(wall.height, inner) : wall.height
    // 朝可走格、朝沒有牆可擋的非實心格，或鄰牆比自己矮，才看得到那一面。
    const shows = (at: Tile) => {
      if (open(map, at.x, at.y)) return true
      const kind = terrainAt(map, at)
      if (rim || kind === undefined) return false
      return kind !== 'building' || !inCave(at.x, at.y) && (heights.get(at.x + ',' + at.y) ?? height) < height
    }
    const faces = (shows({ x, y: y + 1 }) ? 1 : 0) | (shows({ x: x + 1, y }) ? 2 : 0)
    // 牆頂四角：上、右、下、左。
    const fade = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([dx, dy]) => cornerAlpha(map, inCave, x + dx!, y + dy!))
    return { ...wall, height, faces, fade: fade.every(alpha => alpha === 1) ? undefined : fade }
  })
}

/** 淡掉的牆頂底下要鋪暗岩的石磚區實心格。 */
export function brickBacking(map: GameMap, inCave: InCave, x: number, y: number) {
  return !inCave(x, y) && !open(map, x, y) && caveDistance(map, inCave, x, y, groundMargin) < groundMargin
}
