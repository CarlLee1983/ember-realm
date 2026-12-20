import type { BossTraits } from '../data/monsters'
import { occupiedTiles } from './companions'
import type { Tile } from './map'
import { freeTileNear, spawnBoss, spawnMonsters, type MonsterState } from './monsters'
import { emit, type Session } from './session'
import type { World } from './world'

/**
 * 跨區重生計時（見 GLOSSARY「首領」「首領生成點」）：被擊殺時把「遊戲時鐘上的重生時間點」記在 Session.respawnAt（首領生成點 id 為鍵），
 * 離開地圖不重置也不暫停、死亡不重置、不隨倍率縮放；沒有紀錄或時間點已過的首領生成點，進場時就生成滿血的新首領。
 * 一般怪使用當區的重生佇列。指定 timerId 的獵物會額外保留跨區計時，但仍依一般怪的規則重生。
 */

/** 擊殺首領：記下重生時間點，發出「首領被擊殺」與存檔事件（計時要撐過重新載入）。 */
export function startBossTimer(s: Session, monster: MonsterState, traits: BossTraits) {
  const { bossSpawnId } = monster
  if (bossSpawnId === null) return
  s.respawnAt = { ...s.respawnAt, [bossSpawnId]: s.timeMs + traits.respawnMs }
  emit(s, { type: 'boss-killed', monsterId: monster.id, kind: monster.kind, spawnId: bossSpawnId, respawnMs: traits.respawnMs })
  emit(s, { type: 'save-due' })
}

export function startMonsterTimer(s: Session, monster: MonsterState, interval: number) {
  const at = s.timeMs + interval
  s.respawns = [...s.respawns, { id: monster.id, at }]
  const timerId = s.map.monsterSpawns[monster.id - 1].timerId
  if (!timerId) return
  s.respawnAt = { ...s.respawnAt, [timerId]: at }
  emit(s, { type: 'save-due' })
}

/** 返獵預檢與正式進場使用相同名單。僅在確定落點後重建當區佇列。 */
export function monstersOnEntry(s: Session, arrival?: Tile): readonly MonsterState[] {
  const waiting: { id: number; at: number }[] = []
  const ordinary = spawnMonsters(s.map, s.monsterKinds).filter(({ id }) => {
    const timerId = s.map.monsterSpawns[id - 1].timerId
    if (!timerId) return true
    const at = s.respawnAt[timerId] ?? 0
    if (at <= s.timeMs) return true
    waiting.push({ id, at })
    return false
  })
  const bosses = s.map.bossSpawns.flatMap((spawn, index) => ((s.respawnAt[spawn.id] ?? 0) > s.timeMs ? [] : [spawnBoss(s.map, s.monsterKinds, index)]))
  const monsters = [...ordinary, ...bosses]
  // 返獵預檢還沒有落點。實際進場只保留新空間的玩家位置，同伴稍後才安置。
  if (!arrival) return monsters
  s.respawnAt = Object.fromEntries(Object.entries(s.respawnAt).filter(([, at]) => at > s.timeMs))
  s.respawns = waiting
  // 生成點不重疊，至多一隻需要挪開。保留全部原格（包含玩家腳下）後再找鄰格。
  const index = monsters.findIndex(({ home }) => home.x === arrival.x && home.y === arrival.y)
  if (index < 0) return monsters
  const monster = monsters[index]
  const free = freeTileNear(s.map, monster.home, monsters.map(m => m.home), s.monsterPathfinder)
  if (free) {
    monsters[index] = { ...monster, position: free }
  } else {
    monsters.splice(index, 1)
    if (monster.bossSpawnId === null) s.respawns = [...waiting, { id: monster.id, at: s.timeMs }]
    else s.respawnAt = { ...s.respawnAt, [monster.bossSpawnId]: s.timeMs }
  }
  return monsters
}

/** 重生時間到的首領回到生成點，與一般怪同樣：生成格被占住就找附近最近的空格，半徑內都沒有就下一步再試。 */
export function respawnBossesDue(s: Session) {
  s.map.bossSpawns.forEach((spawn, index) => {
    const at = s.respawnAt[spawn.id]
    if (at === undefined || s.timeMs < at) return
    const free = freeTileNear(s.map, spawn.at, occupiedTiles(s), s.monsterPathfinder)
    if (!free) return
    const boss = spawnBoss(s.map, s.monsterKinds, index, free)
    s.monsters = [...s.monsters, boss].sort((a, b) => a.id - b.id)
    s.respawnAt = Object.fromEntries(Object.entries(s.respawnAt).filter(([id]) => id !== spawn.id))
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
        const remainingMs = Math.max(0, (s.respawnAt[spawn.id] ?? 0) - s.timeMs)
        return Object.freeze({ id: spawn.id, kind: spawn.kind, name: s.monsterKinds[spawn.kind]?.name ?? spawn.kind, mapId, state: remainingMs > 0 ? ('respawning' as const) : ('available' as const), remainingMs })
      }),
    ),
  )
}

/** 存檔的計時：沿用 v8 的 bossRespawns 欄位，只存還在計時中的首領和獵物生成點，剩餘毫秒（時間點已過的就是可出現，不存）。 */
export function savedRespawnTimers(s: Session): Readonly<Record<string, number>> {
  return Object.fromEntries(Object.entries(s.respawnAt).filter(([, at]) => at > s.timeMs).map(([id, at]) => [id, at - s.timeMs]))
}

// 由世界資料決定允許的計時鍵與上限，舊版沒有獵物計時時仍照常生成。
export function restoreRespawnTimers(saved: Readonly<Record<string, number>>, world: World, kinds: Session['monsterKinds']): Readonly<Record<string, number>> {
  const timers: Record<string, number> = {}
  function restore(id: string, interval: number | undefined) {
    if (interval && saved[id] > 0) timers[id] = Math.min(saved[id], interval)
  }
  for (const map of Object.values(world.maps)) {
    for (const { id, kind } of map.bossSpawns) restore(id, kinds[kind]?.boss?.respawnMs)
    for (const { timerId, kind } of map.monsterSpawns) if (timerId) restore(timerId, kinds[kind]?.respawnMs)
  }
  return timers
}
