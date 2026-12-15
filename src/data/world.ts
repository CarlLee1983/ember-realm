import type { GameMap } from '../core/map'
import type { World } from '../core/world'
import { dungeonMap } from './dungeon-map'
import { fieldMap } from './field-map'
import { townMap } from './town-map'
import { trainingZones } from './zones'

/**
 * 練功區表是死亡分級的唯一來源：把每張怪物地圖所屬區的分級寫進地圖，核心只看地圖。
 * 同一張地圖上的多個區必須同級，區的怪物或首領找不到地圖也視為資料錯誤。
 */
function withZoneGrades(maps: Readonly<Record<string, GameMap>>): Record<string, GameMap> {
  const grades = new Map<string, Set<GameMap['deathGrade']>>()
  for (const zone of trainingZones) {
    const homes = Object.entries(maps).filter(([, map]) => map.monsterSpawns.some(spawn => [...zone.monsters, zone.boss].includes(spawn.kind)))
    if (homes.length === 0) throw new Error(`練功區 ${zone.id} 的怪物不在任何地圖上`)
    for (const [id] of homes) grades.set(id, (grades.get(id) ?? new Set()).add(zone.deathGrade))
  }
  return Object.fromEntries(
    Object.entries(maps).map(([id, map]) => {
      const zoneGrades = grades.get(id)
      if (!zoneGrades) return [id, map]
      if (zoneGrades.size > 1) throw new Error(`地圖 ${id} 上的練功區死亡分級不一致`)
      return [id, { ...map, deathGrade: [...zoneGrades][0] ?? map.deathGrade }]
    }),
  )
}

/** 城鎮、野外、地城三張地圖；新遊戲從城鎮開始，回城與死亡重生也回城鎮。 */
export const world: World = {
  maps: withZoneGrades({ town: townMap, field: fieldMap, dungeon: dungeonMap }),
  start: 'town',
  town: 'town',
}
