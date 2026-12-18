import { monsterRules, type MonsterKinds } from '../data/monsters'
import type { TrainingZone } from '../data/zones'
import { inSafeZone, isWalkable, type Tile } from './map'
import { chebyshev } from './sight'
import type { World } from './world'
import { distancesFrom, entranceTiles, key } from './world-paths'
import { localZoneAt as zoneAt } from './zones'

/** 地圖上的一個生成點（一般或首領）與它所屬的區（共用地圖用區域矩形判定）。 */
interface PlacedSpawn {
  readonly mapId: string
  readonly kind: string
  readonly at: Tile
  readonly zone: TrainingZone | undefined
  readonly boss: boolean
  readonly label: string
  /** 從這張地圖的入口走到這一格的步數；走不到是 undefined。 */
  readonly distance: number | undefined
}

/** 練功地圖上的生成點；據點地圖不能放怪物（parseMap 擋），所以不在這裡。 */
function placedSpawns(world: World): readonly PlacedSpawn[] {
  return Object.entries(world.maps).flatMap(([mapId, map]) => {
    if (map.settlement) return []
    const distances = distancesFrom(map, entranceTiles(world, mapId))
    const place = (kind: string, at: Tile, boss: boolean, label: string): PlacedSpawn => ({ mapId, kind, at, boss, label, zone: zoneAt(world, mapId, at), distance: distances.get(key(at)) })
    return [...map.monsterSpawns.map(spawn => place(spawn.kind, spawn.at, false, `${mapId} 的生成點 ${spawn.kind} (${spawn.at.x}, ${spawn.at.y})`)), ...map.bossSpawns.map(spawn => place(spawn.kind, spawn.at, true, `首領生成點 ${spawn.id}`))]
  })
}

/**
 * 生成點（見 GLOSSARY「首領生成點」）：首領生成點的 id 世界唯一、種類有首領欄位、其餘生成點不放首領種類；
 * 每個生成點在可通行格、不在安全區、從地圖入口走得到、落在所屬區裡，一般生成點的種類屬於該區的淺處、深處或溫馴清單，首領生成點的種類是該區的首領；
 * 同一張地圖上生成點彼此至少相隔 minSpawnSpacing 格；每區恰一個首領生成點；
 * 同一區同一張地圖上，敵對怪淺處群所有生成點離入口的路徑距離都小於深處群的最小值，首領生成點離入口比該區所有一般生成點（含溫馴生物）都遠。
 */
export function checkSpawns(world: World, kinds: MonsterKinds): void {
  const spawns = placedSpawns(world)
  for (const map of Object.values(world.maps)) for (const spawn of map.bossSpawns) if (!kinds[spawn.kind]?.boss) throw new Error(`首領生成點 ${spawn.id} 的種類沒有首領欄位：${spawn.kind}`)
  const timerIds = new Set<string>()
  function timer(id: string, interval: number | undefined, boss: boolean) {
    if (Object.hasOwn(Object.prototype, id)) throw new Error(`重生計時 id 不合法：${id}`)
    if (boss && timerIds.has(id)) throw new Error(`首領生成點 id 重複：${id}`)
    if (!id || timerIds.has(id)) throw new Error(`重生計時 id 空白或重複：${id}`)
    if (!interval || !Number.isSafeInteger(interval) || interval < 1) throw new Error(`重生間隔必須是正整數：${id}`)
    timerIds.add(id)
  }
  for (const map of Object.values(world.maps)) {
    for (const { id, kind } of map.bossSpawns) timer(id, kinds[kind]?.boss?.respawnMs, true)
  }
  for (const map of Object.values(world.maps)) {
    for (const { timerId, kind } of map.monsterSpawns) {
      if (timerId !== undefined) timer(timerId, kinds[kind]?.respawnMs, false)
    }
  }
  for (const spawn of spawns) {
    if (!spawn.boss && kinds[spawn.kind]?.boss) throw new Error(`${spawn.label} 放了首領種類，首領要放在首領生成點`)
    const map = world.maps[spawn.mapId]
    if (!map) continue
    if (!isWalkable(map, spawn.at)) throw new Error(`${spawn.label} 在不可通行的格子`)
    if (inSafeZone(map, spawn.at)) throw new Error(`${spawn.label} 在安全區內`)
    if (spawn.distance === undefined) throw new Error(`${spawn.label} 從地圖入口走不到`)
    const { zone } = spawn
    if (!zone) throw new Error(`${spawn.label} 不在任何練功區裡`)
    if (spawn.boss ? zone.boss !== spawn.kind : ![...zone.shallow, ...zone.deep, ...zone.tame].includes(spawn.kind)) throw new Error(`${spawn.label} 的種類不屬於所在的練功區 ${zone.id}`)
  }
  for (const [index, spawn] of spawns.entries()) {
    const near = spawns.slice(index + 1).find(other => other.mapId === spawn.mapId && chebyshev(other.at, spawn.at) < monsterRules.minSpawnSpacing)
    if (near) throw new Error(`${spawn.label} 與 ${near.label} 相隔不到 ${monsterRules.minSpawnSpacing} 格`)
  }
  for (const zone of world.zones) {
    const bosses = spawns.filter(spawn => spawn.boss && spawn.zone === zone)
    if (bosses.length !== 1) throw new Error(`練功區 ${zone.id} 要恰有一個首領生成點，實際有 ${bosses.length} 個`)
    const [boss] = bosses
    if (!boss) continue
    const regular = spawns.filter(spawn => !spawn.boss && spawn.zone === zone && spawn.mapId === boss.mapId)
    if (regular.some(spawn => (spawn.distance ?? 0) >= (boss.distance ?? 0))) throw new Error(`練功區 ${zone.id} 的首領生成點要比這一區所有一般生成點離入口更遠`)
    const distanceOf = (list: readonly PlacedSpawn[]) => list.map(spawn => spawn.distance ?? 0)
    const shallow = regular.filter(spawn => zone.shallow.includes(spawn.kind))
    const deep = regular.filter(spawn => zone.deep.includes(spawn.kind))
    if (shallow.length > 0 && deep.length > 0 && Math.max(...distanceOf(shallow)) >= Math.min(...distanceOf(deep))) throw new Error(`練功區 ${zone.id} 的淺處怪生成點離入口要都比深處怪近`)
  }
}
