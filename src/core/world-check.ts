import type { DeathRules } from '../data/death'
import type { MonsterKinds } from '../data/monsters'
import { inRect, isWalkable, overlaps, portalAt, type NpcRole, type Tile } from './map'
import { mapOf, type MapId, type World } from './world'
import { checkSpawns } from './world-check-spawns'
import { distancesFrom, hopsFrom, key, reachableTiles } from './world-paths'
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

/**
 * 連續戶外的地圖之間，場景切換點要成對相接：往上下左右走一格就是對面的回程切換點，落腳點在它再過去一格，走過去等於在大陸上直走兩步。
 * 每一個切換點都查，所以只寫一半的那一半會被擋下。
 */
function checkOutdoors(world: World): void {
  checkOverlaps(world)
  const outdoors = world.outdoors ?? {}
  for (const [id, origin] of Object.entries(outdoors)) {
    for (const portal of mapOf(world, id).portals) {
      const there = outdoors[portal.to]
      if (!there) continue
      const at = { x: origin.x + portal.at.x, y: origin.y + portal.at.y }
      const dx = (there.x + portal.arrival.x - at.x) / 2, dy = (there.y + portal.arrival.y - at.y) / 2
      const paired = Math.abs(dx) + Math.abs(dy) === 1 && mapOf(world, portal.to).portals
        .some(back => back.to === id && there.x + back.at.x === at.x + dx && there.y + back.at.y === at.y + dy)
      if (!paired) throw new Error(`${id} 通往 ${portal.to} 的場景切換點沒有成對相接：(${portal.at.x}, ${portal.at.y})`)
    }
  }
}

/**
 * 連續戶外的圖只允許一種重疊：據點蓋過野外。被蓋住的野外格要不可走、沒有生成點與切換點，否則拼起來會多出看不到的路或怪。
 */
function checkOverlaps(world: World): void {
  const placed = Object.entries(world.outdoors ?? {}).map(([id, { x, y }]) => {
    const map = mapOf(world, id)
    return { id, map, rect: { x, y, width: map.width, height: map.height } }
  })
  for (const [index, a] of placed.entries()) {
    for (const b of placed.slice(index + 1)) {
      if (!overlaps(a.rect, b.rect)) continue
      if (!a.map.settlement === !b.map.settlement) throw new Error(`戶外地圖 ${a.id} 與 ${b.id} 重疊`)
      const [town, wild] = a.map.settlement ? [a, b] : [b, a]
      const covered = (tile: Tile) => inRect(town.rect, { x: tile.x + wild.rect.x, y: tile.y + wild.rect.y })
      const tiles = wild.map.terrain.flatMap((row, y) => row.flatMap((_, x) => (isWalkable(wild.map, { x, y }) ? [{ x, y }] : [])))
      const used = [...tiles, ...[...wild.map.monsterSpawns, ...wild.map.bossSpawns, ...wild.map.portals].map(entry => entry.at)].find(covered)
      if (used) throw new Error(`${wild.map.name}被${town.map.name}蓋住的格子要不可走、沒有生成點與切換點：(${used.x}, ${used.y})`)
    }
  }
}

/**
 * 非據點地圖要指定入口：可通行、本身不是場景切換點、從這張圖的出入落腳點（各地圖切換點送進來的格子）走得到。
 * 首領與淺深處的距離、舊進度搬移都從這一格算起。
 */
function checkEntrances(world: World): void {
  const portals = Object.values(world.maps).flatMap(map => map.portals)
  for (const [id, map] of Object.entries(world.maps)) {
    if (map.settlement) continue
    const { entrance } = map
    if (!entrance) throw new Error(`地圖 ${id} 沒有指定入口`)
    const at = `(${entrance.x}, ${entrance.y})`
    if (!isWalkable(map, entrance)) throw new Error(`地圖 ${id} 的入口不可通行：${at}`)
    if (portalAt(map, entrance)) throw new Error(`地圖 ${id} 的入口本身是場景切換點：${at}`)
    const arrivals = portals.filter(portal => portal.to === id).map(portal => portal.arrival)
    if (!distancesFrom(map, arrivals).has(key(entrance))) throw new Error(`地圖 ${id} 從出入落腳點走不到入口：${at}`)
  }
}

/** 航線兩端成對：對岸地圖存在、落腳點走得到且不是場景切換點也沒站著 NPC、對岸有載回這張圖的船夫。 */
function checkFerries(world: World): void {
  for (const [id, map] of Object.entries(world.maps)) {
    for (const npc of map.npcs) {
      if (npc.role !== 'ferryman') continue
      const target = world.maps[npc.to]
      if (!target) throw new Error(`船夫 ${npc.id} 的對岸地圖不存在：${npc.to}`)
      const at = `(${npc.arrival.x}, ${npc.arrival.y})`
      if (!isWalkable(target, npc.arrival)) throw new Error(`船夫 ${npc.id} 的落腳點走不到：${at}`)
      if (portalAt(target, npc.arrival)) throw new Error(`船夫 ${npc.id} 的落腳點本身是場景切換點：${at}`)
      if (target.npcs.some(other => other.at.x === npc.arrival.x && other.at.y === npc.arrival.y)) throw new Error(`船夫 ${npc.id} 的落腳點站著 NPC：${at}`)
      if (!target.npcs.some(back => back.role === 'ferryman' && back.to === id)) throw new Error(`船夫 ${npc.id} 的對岸沒有回程船夫：${npc.to}`)
    }
  }
}

/** 據點：id 唯一、世界至少有一個、傳送費是非負整數、含必備的 NPC 角色、從起點經場景切換點走得到，出生點走得到，每個切換點與每個 NPC 的相鄰格從出生點走得到。 */
function checkSettlements(world: World, roles: readonly NpcRole[]): void {
  const settlements = settlementsOf(world)
  if (settlements.length === 0) throw new Error('世界沒有據點')
  const ids = settlements.map(settlement => settlement.id)
  const repeated = ids.find((id, index) => ids.indexOf(id) !== index)
  if (repeated !== undefined) throw new Error(`據點 id 重複：${repeated}`)
  const hops = hopsFrom(world, world.start)
  for (const { id, mapId, teleportFee } of settlements) {
    const map = mapOf(world, mapId)
    if (!Number.isInteger(teleportFee) || teleportFee < 0) throw new Error(`據點 ${id} 的傳送費要是非負整數：${teleportFee}`)
    if (!hops.has(mapId)) throw new Error(`據點 ${id} 從起點走不到`)
    for (const role of roles) if (!map.npcs.some(npc => npc.role === role)) throw new Error(`據點 ${id} 缺少必備的 NPC 角色：${role}`)
    if (!isWalkable(map, map.spawn)) throw new Error(`據點 ${id} 的出生點走不到`)
    const reachable = reachableTiles(map)
    for (const portal of map.portals) if (!reachable.has(key(portal.at))) throw new Error(`據點 ${id} 的出生點走不到場景切換點 (${portal.at.x}, ${portal.at.y})`)
    for (const npc of map.npcs) {
      const near = [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dy => ({ x: npc.at.x + dx, y: npc.at.y + dy })))
      if (!near.some(tile => reachable.has(key(tile)))) throw new Error(`據點 ${id} 的出生點走不到 NPC ${npc.id} 的旁邊`)
    }
  }
}

/** 只留 keep 的地圖（連同通往其他地圖的切換點一起拿掉）時，從 start 走得到哪些地圖。 */
function reachableKeeping(world: World, start: MapId, keep: (id: MapId) => boolean): ReadonlyMap<MapId, number> {
  const maps = Object.fromEntries(Object.entries(world.maps).filter(([id]) => keep(id))
    .map(([id, map]) => [id, { ...map, portals: map.portals.filter(portal => keep(portal.to)) }]))
  return hopsFrom({ ...world, maps }, start)
}

/**
 * 大陸要有樞紐：據點有四座以上時，至少一座直接連到三座（直接是指一條不經過第三座據點的戶外路）。
 * 沒有戶外的世界沒有大陸格局，不查。
 */
function checkHub(world: World): void {
  const { outdoors } = world
  const towns = settlementsOf(world).map(settlement => settlement.mapId)
  if (!outdoors || towns.length < 4) return
  const direct = (a: MapId, b: MapId) => reachableKeeping(world, a, id => !!outdoors[id] && (!towns.includes(id) || id === a || id === b)).has(b)
  if (!towns.some(a => towns.filter(b => b !== a && direct(a, b)).length >= 3)) throw new Error('大陸沒有樞紐：要有一座據點直接連到三座據點')
}

/**
 * 戶外據點要成環（ADR 0005 的推翻條件）：拿掉任何一座，其餘的仍能沿戶外走到彼此，否則大陸又退回一條線。
 * 只算 outdoors 裡的據點，不到三座沒有環可言。
 */
function checkRing(world: World): void {
  const { outdoors } = world
  const towns = settlementsOf(world).map(settlement => settlement.mapId).filter(id => outdoors?.[id])
  if (!outdoors || towns.length < 3) return
  for (const removed of towns) {
    const [first, ...others] = towns.filter(id => id !== removed)
    const reached = reachableKeeping(world, first!, id => !!outdoors[id] && id !== removed)
    const cut = others.find(id => !reached.has(id))
    if (cut !== undefined) throw new Error(`據點之間沒有成環：拿掉 ${removed} 就不能沿戶外從 ${first} 走到 ${cut}`)
  }
}

/** 獨立場景（不在戶外的非據點地圖）不能是兩座據點之間唯一的通道。 */
function checkPassages(world: World): void {
  const { outdoors } = world
  const towns = settlementsOf(world).map(settlement => settlement.mapId)
  const [first] = towns
  if (!outdoors || first === undefined) return
  for (const [scene, map] of Object.entries(world.maps)) {
    if (map.settlement || outdoors[scene]) continue
    const reached = reachableKeeping(world, first, id => id !== scene)
    const cut = towns.find(town => !reached.has(town))
    if (cut !== undefined) throw new Error(`獨立場景 ${scene} 是據點之間唯一的通道：拿掉後走不到 ${cut}`)
  }
}

/**
 * 練功區表：id 唯一、等級段從 1 級起且下一區的下緣不高於上一區的上緣、據點與地圖與怪物與首領種類都存在、死亡分級合法；
 * 區的地圖不能是據點，共用一張地圖的區各自宣告在地圖範圍內且互不重疊的矩形；每張非據點地圖至少屬於一個區。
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
    if (!kinds[zone.boss]?.boss) throw new Error(`${label} 的首領種類沒有首領欄位：${zone.boss}`)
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
  })
  for (const [id, map] of Object.entries(world.maps)) {
    if (!map.settlement && !world.zones.some(zone => zone.maps.some(entry => entry.mapId === id))) throw new Error(`地圖 ${id} 不屬於任何練功區`)
  }
}

/**
 * 世界資料的一致性檢查：起點存在、場景切換點通往存在的地圖且落腳點走得到、練功地圖的入口、生成點引用的怪物種類存在，
 * 加上航線成對、戶外相接、大陸格局（樞紐、獨立場景通道與據點路網成環）、據點（id 唯一、含必備角色、從起點走得到、出生點與 NPC 走得到）、練功區表與生成點（一般與首領，見 world-check-spawns.ts）的檢查；不合就丟例外。
 */
export function checkWorld(world: World, kinds: MonsterKinds, death: Pick<DeathRules, 'grades'>, roles: readonly NpcRole[] = []): void {
  mapOf(world, world.start)
  for (const map of Object.values(world.maps)) for (const { kind } of map.monsterSpawns) if (!kinds[kind]) throw new Error(`未知的怪物種類：${kind}`)
  checkPortals(world)
  checkFerries(world)
  checkOutdoors(world)
  checkSettlements(world, roles)
  checkHub(world)
  checkRing(world)
  checkPassages(world)
  checkEntrances(world)
  checkZones(world, kinds, death)
  checkSpawns(world, kinds)
}
