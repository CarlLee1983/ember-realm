import { huntKinds } from '../data/hunts'
import { isWalkable, type GameMap, type Tile } from './map'
import type { createGame } from './game'
import { physicalMap, toWorld } from './overland'
import { lineOfSight } from './sight'
import { distancesFrom, key } from './world-paths'
import { mapOf, type World } from './world'

// 大陸的「官道安全」與「落腳點安全」量法（票 17），之後重畫的戶外圖沿用。座標一律是大陸座標。

/** 主動怪的生成點至少要離官道與落腳點這麼遠：視野加 4 格（含閒置巡邏的 3 格），最多要求 12 格。 */
const keepAway = (sightRange: number) => Math.min(sightRange + 4, 12)
/** 戶外主動怪閒置巡邏離生成點的最遠距離。 */
const patrolReach = 3

/** 某張戶外圖範圍內的官道路面。 */
export function roadTiles(world: World, mapId: string): readonly Tile[] {
  const { width, height, terrain } = mapOf(world, mapId)
  const map = physicalMap(world, mapId)
  const origin = toWorld(world, mapId, { x: 0, y: 0 })
  return Array.from({ length: width * height }, (_, i) => ({ x: origin.x + i % width, y: origin.y + Math.floor(i / width) }))
    .filter(({ x, y }) => map.terrain[y]![x] === 'road' && terrain[y - origin.y]![x - origin.x] === 'road')
}

/** 只走路面（不切牆角的八方向）從 from 到 to 的最短路，含起點。走不到就丟例外。 */
export function roadRoute(map: GameMap, from: Tile, to: Tile): readonly Tile[] {
  const road = ({ x, y }: Tile) => map.terrain[y]?.[x] === 'road'
  const previous = new Map<string, Tile | null>([[key(from), null]])
  const queue = [from]
  for (const at of queue) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const next = { x: at.x + dx, y: at.y + dy }
      if (previous.has(key(next)) || !road(next) || !isWalkable(map, { x: next.x, y: at.y }) || !isWalkable(map, { x: at.x, y: next.y })) continue
      previous.set(key(next), at)
      queue.push(next)
    }
  }
  if (!previous.has(key(to))) throw new Error(`路面從 (${from.x}, ${from.y}) 到不了 (${to.x}, ${to.y})`)
  const route: Tile[] = []
  for (let at: Tile | null = to; at; at = previous.get(key(at)) ?? null) route.unshift(at)
  return route
}

/**
 * 看得到任一格 tiles 的主動怪生成點：距離不足 keepAway，而且巡邏範圍內有某一格和目標之間沒有擋視線的地形。回傳空陣列才算安全。
 */
export function threats(world: World, mapId: string, tiles: readonly Tile[]): readonly string[] {
  const map = physicalMap(world, mapId)
  const patrolSpots = ({ x, y }: Tile) => Array.from({ length: (2 * patrolReach + 1) ** 2 }, (_, i) =>
    ({ x: x - patrolReach + i % (2 * patrolReach + 1), y: y - patrolReach + Math.floor(i / (2 * patrolReach + 1)) }))
    .filter(spot => Math.hypot(spot.x - x, spot.y - y) <= patrolReach && isWalkable(map, spot))
  return [...map.monsterSpawns, ...map.bossSpawns].flatMap(({ kind, at }) => {
    const { behaviour, sightRange } = huntKinds[kind]!
    if (behaviour !== 'aggressive') return []
    const spots = patrolSpots(at)
    const seen = tiles.find(tile => Math.max(Math.abs(tile.x - at.x), Math.abs(tile.y - at.y)) < keepAway(sightRange) && spots.some(spot => lineOfSight(map, spot, tile)))
    return seen ? [`${kind} (${at.x}, ${at.y}) 看得到 (${seen.x}, ${seen.y})`] : []
  })
}

/** 沿 route 每隔幾格下一次移動指令走完全程；回傳途中鎖定或出手打玩家的怪物種類。 */
export function walkRoute(game: ReturnType<typeof createGame>, route: readonly Tile[], pauseMs: number): readonly string[] {
  const chasers = new Set<string>()
  const watch = () => {
    for (const monster of game.snapshot().monsters) if (monster.mode === 'aggro') chasers.add(monster.kind)
  }
  const step = 4
  for (let i = step; i < route.length + step; i += step) {
    const to = route[Math.min(i, route.length - 1)]!
    const result = game.dispatch({ type: 'move', to })
    if (!result.ok) throw new Error(`走不到 (${to.x}, ${to.y})：${result.reason}`)
    for (let t = 0; t < 8000 && game.snapshot().player.destination; t += 200) {
      game.advance(200)
      watch()
    }
    const { x, y } = game.snapshot().player
    if (Math.hypot(x - to.x, y - to.y) > 0.01) throw new Error(`沒走到 (${to.x}, ${to.y})，停在 (${x}, ${y})`)
    // 停一下讓怪物有時間巡邏靠近，不同種子停的長短不同。
    game.advance(pauseMs)
    watch()
  }
  return [...chasers]
}

/** 從起點出生點出發，走可通行的格子並穿過場景切換點，走得到的格子（鍵是「地圖 id:x,y」，戶外用大陸座標、地圖 id 是 overland）。 */
export function reachableAcrossSpaces(world: World): ReadonlySet<string> {
  const reached = new Set<string>()
  const spaceOf = (id: string) => world.outdoors?.[id] ? 'overland' : id
  const queue: { mapId: string; at: Tile }[] = [{ mapId: world.start, at: physicalMap(world, world.start).spawn }]
  for (const { mapId, at } of queue) {
    const space = spaceOf(mapId)
    if (reached.has(space + ':' + key(at))) continue
    const map = physicalMap(world, mapId)
    const tiles = distancesFrom(map, [at])
    for (const tile of tiles.keys()) reached.add(space + ':' + tile)
    for (const [id, local] of Object.entries(world.maps)) {
      if (spaceOf(id) !== space) continue
      for (const portal of local.portals) {
        if (spaceOf(portal.to) === space || !tiles.has(key(toWorld(world, id, portal.at)))) continue
        queue.push({ mapId: portal.to, at: toWorld(world, portal.to, portal.arrival) })
      }
    }
  }
  return reached
}
