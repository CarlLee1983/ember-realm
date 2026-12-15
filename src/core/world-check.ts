import type { DeathRules } from '../data/death'
import type { MonsterKinds } from '../data/monsters'
import { isWalkable, portalAt, type GameMap, type Rect, type Tile } from './map'
import { mapOf, type MapId, type World } from './world'
import { settlementsOf } from './zones'

/** 每個場景切換點通往存在的地圖，落腳點走得到而且本身不是切換點（否則會來回彈跳）。 */
function checkPortals(world: World): void {
  for (const [id, map] of Object.entries(world.maps)) {
    for (const portal of map.portals) {
      const target = world.maps[portal.to]
      if (!target) throw new Error(`${id} 的場景切換點通往不存在的地圖：${portal.to}`)
      if (!isWalkable(target, portal.arrival)) throw new Error(`${id} 通往 ${portal.to} 的落腳點走不到：(${portal.arrival.x}, ${portal.arrival.y})`)
      if (portalAt(target, portal.arrival)) throw new Error(`${id} 通往 ${portal.to} 的落腳點本身是場景切換點：(${portal.arrival.x}, ${portal.arrival.y})`)
    }
  }
}

/** 從起點出發經場景切換點（兩個方向都算連通）到每張地圖要走過幾張地圖；到不了的地圖不在表裡。 */
function hopsFrom(world: World, start: MapId): ReadonlyMap<MapId, number> {
  const links = new Map<MapId, MapId[]>()
  const link = (from: MapId, to: MapId) => links.set(from, [...(links.get(from) ?? []), to])
  for (const [id, map] of Object.entries(world.maps)) {
    for (const portal of map.portals) {
      link(id, portal.to)
      link(portal.to, id)
    }
  }
  const hops = new Map<MapId, number>([[start, 0]])
  for (const [id, count] of hops) for (const next of links.get(id) ?? []) if (!hops.has(next)) hops.set(next, count + 1)
  return hops
}

const key = (tile: Tile) => tile.x + ',' + tile.y

/** 從出生點沿可通行的格子（上下左右）走得到的所有格子。 */
function reachableTiles(map: GameMap): ReadonlySet<string> {
  const seen = new Set<string>([key(map.spawn)])
  const queue: Tile[] = [map.spawn]
  for (const tile of queue) {
    for (const next of [{ x: tile.x + 1, y: tile.y }, { x: tile.x - 1, y: tile.y }, { x: tile.x, y: tile.y + 1 }, { x: tile.x, y: tile.y - 1 }]) {
      if (seen.has(key(next)) || !isWalkable(map, next)) continue
      seen.add(key(next))
      queue.push(next)
    }
  }
  return seen
}

/** 據點：id 唯一、世界至少有一個、從起點經場景切換點走得到，出生點走得到，每個切換點與每個 NPC 的相鄰格從出生點走得到。 */
function checkSettlements(world: World): void {
  const settlements = settlementsOf(world)
  if (settlements.length === 0) throw new Error('世界沒有據點')
  const ids = settlements.map(settlement => settlement.id)
  const repeated = ids.find((id, index) => ids.indexOf(id) !== index)
  if (repeated !== undefined) throw new Error(`據點 id 重複：${repeated}`)
  const hops = hopsFrom(world, world.start)
  for (const { id, mapId } of settlements) {
    const map = mapOf(world, mapId)
    if (!hops.has(mapId)) throw new Error(`據點 ${id} 從起點走不到`)
    if (!isWalkable(map, map.spawn)) throw new Error(`據點 ${id} 的出生點走不到`)
    const reachable = reachableTiles(map)
    for (const portal of map.portals) if (!reachable.has(key(portal.at))) throw new Error(`據點 ${id} 的出生點走不到場景切換點 (${portal.at.x}, ${portal.at.y})`)
    for (const npc of map.npcs) {
      const near = [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dy => ({ x: npc.at.x + dx, y: npc.at.y + dy })))
      if (!near.some(tile => reachable.has(key(tile)))) throw new Error(`據點 ${id} 的出生點走不到 NPC ${npc.id} 的旁邊`)
    }
  }
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/**
 * 練功區表：id 唯一、等級段從 1 級起且下一區的下緣不高於上一區的上緣、據點與地圖與怪物與首領種類都存在、死亡分級合法；
 * 區的地圖不能是據點，共用一張地圖的區各自宣告在地圖範圍內且互不重疊的矩形；每張非據點地圖至少屬於一個區；區的順序與從起點走過去的順序一致。
 */
function checkZones(world: World, kinds: MonsterKinds, death: Pick<DeathRules, 'grades'>): void {
  const settlementIds = settlementsOf(world).map(settlement => settlement.id)
  const hops = hopsFrom(world, world.start)
  world.zones.forEach((zone, index) => {
    const label = `練功區 ${zone.id}`
    if (world.zones.some((other, otherIndex) => otherIndex < index && other.id === zone.id)) throw new Error(`${label} 的 id 重複`)
    if (!settlementIds.includes(zone.settlement)) throw new Error(`${label} 的據點不存在：${zone.settlement}`)
    if (!Object.hasOwn(death.grades, zone.deathGrade)) throw new Error(`${label} 的死亡分級不合法：${zone.deathGrade}`)
    for (const kind of [...zone.shallow, ...zone.deep, ...zone.tame, zone.boss]) if (!kinds[kind]) throw new Error(`${label} 的怪物種類不存在：${kind}`)
    const previous = world.zones[index - 1]
    if (index === 0 ? zone.levels.from !== 1 : previous && zone.levels.from > previous.levels.to) throw new Error(`${label} 的等級段沒有接上前一區`)
    if (zone.levels.to <= zone.levels.from) throw new Error(`${label} 的等級段上緣要大於下緣`)
    if (zone.maps.length === 0) throw new Error(`${label} 沒有地圖`)
    for (const entry of zone.maps) {
      const map = mapOf(world, entry.mapId)
      if (map.settlement) throw new Error(`${label} 的地圖是據點：${entry.mapId}`)
      const sharing = world.zones.filter(other => other.id !== zone.id && other.maps.some(otherEntry => otherEntry.mapId === entry.mapId))
      if (sharing.length > 0 && !entry.rect) throw new Error(`${label} 與其他區共用地圖 ${entry.mapId}，要宣告區域矩形`)
      const { rect } = entry
      if (rect && (rect.x < 0 || rect.y < 0 || rect.x + rect.width > map.width || rect.y + rect.height > map.height)) throw new Error(`${label} 在 ${entry.mapId} 的區域矩形超出地圖`)
      for (const other of sharing) {
        const otherRect = other.maps.find(otherEntry => otherEntry.mapId === entry.mapId)?.rect
        if (rect && otherRect && overlaps(rect, otherRect)) throw new Error(`${label} 與 ${other.id} 在 ${entry.mapId} 的區域矩形重疊`)
      }
      if (!hops.has(entry.mapId)) throw new Error(`${label} 的地圖 ${entry.mapId} 從起點走不到`)
    }
    const nearest = (target: typeof zone) => Math.min(...target.maps.map(entry => hops.get(entry.mapId) ?? Number.POSITIVE_INFINITY))
    if (previous && nearest(zone) < nearest(previous)) throw new Error(`${label} 比前一區更靠近起點，區的順序要和從起點走過去的順序一致`)
  })
  for (const [id, map] of Object.entries(world.maps)) {
    if (!map.settlement && !world.zones.some(zone => zone.maps.some(entry => entry.mapId === id))) throw new Error(`地圖 ${id} 不屬於任何練功區`)
  }
}

/**
 * 世界資料的一致性檢查：起點存在、場景切換點通往存在的地圖且落腳點走得到、生成點引用的怪物種類存在，
 * 加上據點（id 唯一、從起點走得到、出生點與 NPC 走得到）與練功區表的檢查；不合就丟例外。
 */
export function checkWorld(world: World, kinds: MonsterKinds, death: Pick<DeathRules, 'grades'>): void {
  mapOf(world, world.start)
  for (const map of Object.values(world.maps)) for (const { kind } of map.monsterSpawns) if (!kinds[kind]) throw new Error(`未知的怪物種類：${kind}`)
  checkPortals(world)
  checkSettlements(world)
  checkZones(world, kinds, death)
}
