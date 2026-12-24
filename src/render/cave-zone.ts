/** 哪些格子（含牆與地圖外）是天然洞窟。整層洞窟全是；混用的樓層由石門框與走得到的範圍推出。烘焙腳本與畫面共用。 */
import { isWalkable, type GameMap, type Tile } from '../core/map'
import { caveFloor, isCave, type CaveGate, type CaveId } from '../data/caves'

/** 石門框跨住的那一排走道，沿跨向由小到大。 */
export function gateCells(map: GameMap, { at, along }: CaveGate): Tile[] {
  const [dx, dy] = along === 'x' ? [0, 1] : [1, 0]
  const run = (step: number) => {
    const cells: Tile[] = []
    for (let n = step, cell = { x: at.x + dx * n, y: at.y + dy * n }; isWalkable(map, cell); n += step, cell = { x: at.x + dx * n, y: at.y + dy * n }) cells.push(cell)
    return cells
  }
  return [...run(-1).reverse(), at, ...run(1)]
}

/** 石門框兩根柱子立的牆格。 */
export function gatePosts(map: GameMap, gate: CaveGate): Tile[] {
  const cells = gateCells(map, gate)
  const [dx, dy] = gate.along === 'x' ? [0, 1] : [1, 0]
  return [{ x: cells[0]!.x - dx, y: cells[0]!.y - dy }, { x: cells.at(-1)!.x + dx, y: cells.at(-1)!.y + dy }]
}

type Zone = (x: number, y: number) => boolean

/** 磚台從靠鏡頭那根門柱往洞窟側與正前方各伸幾格。 */
const ledgeReach = 2

const known = new WeakMap<GameMap, Zone>()

/** 可走格看封住門框後從出生點走不走得到；其他格子歸給最近的可走格，一樣近歸石磚。 */
function split(map: GameMap, gates: readonly CaveGate[]): Zone {
  const key = ({ x, y }: Tile) => y * map.width + x
  const stone = new Set(gates.flatMap(gate => gateCells(map, gate)).map(key))
  const queue = [map.spawn]
  stone.add(key(map.spawn))
  for (const { x, y } of queue) {
    for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) {
      const next = { x: i, y: j }
      if (!isWalkable(map, next) || stone.has(key(next))) continue
      stone.add(key(next))
      queue.push(next)
    }
  }
  // 靠鏡頭那根門柱立在磚台上：它正前方與靠洞窟側的實心格也砌磚，柱腳前面的牆頂才連續。
  const ledge = new Set(gates.flatMap(gate => {
    const post = gatePosts(map, gate)[1]!
    const [ax, ay] = gate.along === 'x' ? [1, 0] : [0, 1]
    const toCave = stone.has(key({ x: gate.at.x + ax, y: gate.at.y + ay })) ? -1 : 1
    const cells: Tile[] = []
    for (let i = 1; i <= ledgeReach; i++) for (let j = 0; j <= ledgeReach; j++) {
      const cell = { x: post.x + ax * toCave * i + ay * j, y: post.y + ay * toCave * i + ax * j }
      if (!isWalkable(map, cell)) cells.push(cell)
    }
    return cells
  }).map(key))
  const found = new Map<string, boolean>()
  return (x, y) => {
    if (ledge.has(key({ x, y }))) return false
    const at = x + ',' + y
    let cave = found.get(at)
    if (cave !== undefined) return cave
    let nearest = Infinity
    cave = false
    // 由近到遠一圈一圈找；方框半徑超過目前最短距離就不會更近了。
    for (let r = 0; r * r <= nearest; r++) {
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : 2 * r) {
        const cell = { x: x + i, y: y + j }
        const distance = i * i + j * j
        if (distance > nearest || !isWalkable(map, cell)) continue
        const inCave = !stone.has(key(cell))
        cave = distance < nearest ? inCave : cave && inCave
        nearest = distance
      }
    }
    found.set(at, cave)
    return cave
  }
}

/** 前段石磚、後段洞窟混用的樓層。 */
export const isMixedFloor = (mapId: string): mapId is CaveId => isCave(mapId) && caveFloor(mapId).gates !== undefined

export function caveZone(map: GameMap, mapId: string): Zone {
  if (!isCave(mapId)) return () => false
  const { gates } = caveFloor(mapId)
  if (!gates) return () => true
  let zone = known.get(map)
  if (!zone) known.set(map, zone = split(map, gates))
  return zone
}
