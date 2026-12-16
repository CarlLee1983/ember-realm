import type { BossTraits } from '../data/monsters'
import { tileOf } from './map'
import { freeTileNear, spawnBoss, spawnMonsters, type MonsterState } from './monsters'
import { emit, type Session } from './session'
import type { World } from './world'

/**
 * 首領的重生計時（見 GLOSSARY「首領」「首領生成點」）：被擊殺時把「遊戲時鐘上的重生時間點」記在 Session.bossRespawnAt（首領生成點 id 為鍵），
 * 離開地圖不重置也不暫停、死亡不重置、不隨倍率縮放；沒有紀錄或時間點已過的首領生成點，進場時就生成滿血的新首領。
 * 一般怪不走這裡：它們排進重生佇列，換地圖時作廢。
 */

/** 擊殺首領：記下重生時間點，發出「首領被擊殺」與存檔事件（計時要撐過重新載入）。 */
export function startBossTimer(s: Session, monster: MonsterState, traits: BossTraits) {
  const { bossSpawnId } = monster
  if (bossSpawnId === null) return
  s.bossRespawnAt = { ...s.bossRespawnAt, [bossSpawnId]: s.timeMs + traits.respawnMs }
  emit(s, { type: 'boss-killed', monsterId: monster.id, kind: monster.kind, spawnId: bossSpawnId, respawnMs: traits.respawnMs })
  emit(s, { type: 'save-due' })
}

/** 進入一張地圖時場上的怪物：每個一般生成點一隻，加上沒有在計時的首領（時間點已過的當場回來，並從紀錄裡清掉）。 */
export function monstersOnEntry(s: Session): readonly MonsterState[] {
  const ordinary = spawnMonsters(s.map, s.monsterKinds)
  const bosses = s.map.bossSpawns.flatMap((spawn, index) => ((s.bossRespawnAt[spawn.id] ?? 0) > s.timeMs ? [] : [spawnBoss(s.map, s.monsterKinds, index)]))
  s.bossRespawnAt = Object.fromEntries(Object.entries(s.bossRespawnAt).filter(([, at]) => at > s.timeMs))
  return [...ordinary, ...bosses]
}

/** 重生時間到的首領回到生成點，與一般怪同樣：生成格被占住就找附近最近的空格，半徑內都沒有就下一步再試。 */
export function respawnBossesDue(s: Session) {
  s.map.bossSpawns.forEach((spawn, index) => {
    const at = s.bossRespawnAt[spawn.id]
    if (at === undefined || s.timeMs < at) return
    const occupied = [...s.monsters.map(monster => tileOf(monster.position)), tileOf(s.player.position)]
    const free = freeTileNear(s.map, spawn.at, occupied)
    if (!free) return
    const boss = spawnBoss(s.map, s.monsterKinds, index, free)
    s.monsters = [...s.monsters, boss].sort((a, b) => a.id - b.id)
    s.bossRespawnAt = Object.fromEntries(Object.entries(s.bossRespawnAt).filter(([id]) => id !== spawn.id))
    emit(s, { type: 'monster-respawned', monsterId: boss.id })
  })
}

export interface BossSnapshot {
  /** 首領生成點 id（世界唯一）。 */
  readonly id: string
  readonly kind: string
  readonly name: string
  /** 生成點所在的地圖。 */
  readonly mapId: string
  /** available：可出現（在場，或進場時就會生成）；respawning：計時中，remainingMs 是還要多久。 */
  readonly state: 'available' | 'respawning'
  readonly remainingMs: number
}

/** 世界裡每個首領生成點一筆（依地圖順序再依生成點順序）；畫面只顯示目前地圖的。 */
export function bossSnapshots(s: Session): readonly BossSnapshot[] {
  return Object.freeze(
    Object.entries(s.world.maps).flatMap(([mapId, map]) =>
      map.bossSpawns.map(spawn => {
        const remainingMs = Math.max(0, (s.bossRespawnAt[spawn.id] ?? 0) - s.timeMs)
        return Object.freeze({ id: spawn.id, kind: spawn.kind, name: s.monsterKinds[spawn.kind]?.name ?? spawn.kind, mapId, state: remainingMs > 0 ? ('respawning' as const) : ('available' as const), remainingMs })
      }),
    ),
  )
}

/** 存檔的計時：只存還在計時中的首領生成點，剩餘毫秒（時間點已過的就是可出現，不存）。 */
export function savedBossTimers(s: Session): Readonly<Record<string, number>> {
  return Object.fromEntries(Object.entries(s.bossRespawnAt).filter(([, at]) => at > s.timeMs).map(([id, at]) => [id, at - s.timeMs]))
}

/** 載入存檔的計時（接在新遊戲的時鐘 0 上）：資料表沒有的首領生成點丟掉，剩餘毫秒超過該種類的間隔夾回間隔，0 以下視為沒有計時。 */
export function restoreBossTimers(saved: Readonly<Record<string, number>>, world: World, kinds: Session['monsterKinds']): Readonly<Record<string, number>> {
  const spawns = Object.values(world.maps).flatMap(map => map.bossSpawns)
  return Object.fromEntries(
    Object.entries(saved).flatMap(([id, remainingMs]) => {
      const interval = kinds[spawns.find(spawn => spawn.id === id)?.kind ?? '']?.boss?.respawnMs
      return interval !== undefined && remainingMs > 0 ? [[id, Math.min(remainingMs, interval)]] : []
    }),
  )
}
