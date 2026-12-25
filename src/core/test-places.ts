import { huntWorld } from '../data/hunts'
import { isWalkable, portalAt, type GameMap, type MonsterSpawn, type Portal, type Tile } from './map'
import { Pathfinder } from './pathfinding'
import { chebyshev } from './sight'
import { mapOf } from './world'

// 測試從正式地圖資料查位置：依怪物種類或出口找，換地圖時不必改座標。

/** 通往 to 的全部場景切換點，照地圖資料的順序。 */
export const gatesTo = (mapId: string, to: string) => mapOf(huntWorld, mapId).portals.filter(portal => portal.to === to)

/** 通往 to 的第一個場景切換點。 */
export function gateTo(mapId: string, to: string): Portal {
  const [gate] = gatesTo(mapId, to)
  if (!gate) throw new Error(`${mapId} 沒有通往 ${to} 的場景切換點`)
  return gate
}

/** 從 from 走進 to 的第一個落腳點。 */
export const landing = (from: string, to: string): Tile => gateTo(from, to).arrival

/** 某種怪在這張地圖的第一個生成點，首領也算。 */
export function spawnOf(mapId: string, kind: string): Tile {
  const { monsterSpawns, bossSpawns } = mapOf(huntWorld, mapId)
  const spawn = [...monsterSpawns, ...bossSpawns].find(other => other.kind === kind)
  if (!spawn) throw new Error(`${mapId} 沒有 ${kind} 的生成點`)
  return spawn.at
}

/** 緊鄰 at 的第一個可站格，依西、東、南、北找，不含場景切換點。 */
export function beside(map: GameMap, { x, y }: Tile): Tile {
  const tile = [{ x: x - 1, y }, { x: x + 1, y }, { x, y: y + 1 }, { x, y: y - 1 }].find(other => isWalkable(map, other) && !portalAt(map, other))
  if (!tile) throw new Error(`(${x}, ${y}) 旁邊沒有可站的格子`)
  return tile
}

/** 站到某種怪旁邊的存檔位置。 */
export const nextTo = (mapId: string, kind: string) => ({ mapId, ...beside(mapOf(huntWorld, mapId), spawnOf(mapId, kind)) })

/** 從 from 走到 to 沿途的格子，含起點與終點。 */
export function routeOf(map: GameMap, from: Tile, to: Tile): readonly Tile[] {
  const route = [from, ...new Pathfinder(map).findNearest(from, to)]
  const end = route.at(-1)!
  if (end.x !== to.x || end.y !== to.y) throw new Error(`(${from.x}, ${from.y}) 走不到 (${to.x}, ${to.y})`)
  return route
}

/** 生成點彼此 5 格內算同一群，隔著同伴相連也算。 */
export function packsOf(spawns: readonly MonsterSpawn[]): readonly (readonly MonsterSpawn[])[] {
  return spawns.reduce<readonly (readonly MonsterSpawn[])[]>((packs, spawn) => {
    const joined = packs.filter(pack => pack.some(other => chebyshev(other.at, spawn.at) <= 5))
    return [...packs.filter(pack => !joined.includes(pack)), [...joined.flat(), spawn]]
  }, [])
}

/** 一群生成點所佔的矩形範圍，回傳某格在不在裡面。 */
export function areaOf(pack: readonly MonsterSpawn[]): (tile: Tile) => boolean {
  const xs = pack.map(spawn => spawn.at.x)
  const ys = pack.map(spawn => spawn.at.y)
  return ({ x, y }) => x >= Math.min(...xs) && x <= Math.max(...xs) && y >= Math.min(...ys) && y <= Math.max(...ys)
}
