import type { CharacterState } from './character'
import { applyDeath } from './death'
import { placeLoot } from './ground-items'
import { itemLoot } from './loot'
import { itemRef } from './items'
import { satietyAfterRespawn } from './satiety'
import { addRecord } from './recovery'
import { tierRule } from './reputation'
import { calm, spawnMonsters } from './monsters'
import { noStatus } from './status'
import { deathGradeAt, portalAt, tileOf, type Tile } from './map'
import { emit, findersOf, playerStats, type Session } from './session'
import { mapOf, type MapId } from './world'

/** 把玩家放到某一格並解除所有鎖定（追擊、撿取、互動、移動路徑）。 */
function placePlayer(s: Session, at: Tile) {
  s.player = { position: at, route: [], chaseGoal: null }
  s.target = null
  s.pickupTarget = null
  s.interactTarget = null
}

/** 換到另一張地圖：怪物只存在於目前的地圖，進場時依生成點重新生成，之前排隊的重生一併作廢；地上的道具各留在自己的地圖。 */
function enterMap(s: Session, id: MapId, arrival: Tile) {
  s.mapId = id
  s.map = mapOf(s.world, id)
  const { player, monster } = findersOf(s, id)
  s.pathfinder = player
  s.monsterPathfinder = monster
  placePlayer(s, arrival)
  s.monsters = spawnMonsters(s.map, s.monsterKinds)
  s.respawns = []
  emit(s, { type: 'map-changed', mapId: id, name: s.map.name })
}

/** 把玩家送回城鎮出生點；回城與死亡重生共用。已在城鎮那張地圖時只是回到出生點，怪物解除鎖定。 */
function moveToTown(s: Session) {
  if (s.mapId !== s.world.town) {
    enterMap(s, s.world.town, mapOf(s.world, s.world.town).spawn)
    return
  }
  placePlayer(s, s.map.spawn)
  s.monsters = s.monsters.map(calm)
}

/**
 * 死亡：先結算懲罰（扣經驗、可能降級、可能掉一件裝備在死亡地點），再回城鎮重生點，HP/MP 依新等級與剩下的裝備補滿；
 * 損失經驗留一筆復原紀錄；損失與掉落要撐過重新載入，所以最後發 save-due。
 */
export function die(s: Session, state: CharacterState): CharacterState {
  const at = tileOf(s.player.position)
  const grade = deathGradeAt(s.map, s.player.position)
  const settled = applyDeath(state, s.inventory, s.gear, { grade, rules: s.deathRules, reputationDropFactor: tierRule(s.reputationRules, state.reputation).gearDrop, casual: s.casualMode, random: s.random })
  const recorded = settled.expLost > 0 ? addRecord(settled.state, s.deathRules.recovery, state.level, settled.expLost) : null
  const death = { ...settled, state: recorded?.state ?? settled.state }
  s.inventory = death.inventory
  s.playerStatus = noStatus
  s.buffs = []
  const { dropped } = death
  if (dropped) placeLoot(s, itemLoot(dropped, 1), at, s.deathRules.gearLifetimeMs)
  emit(s, {
    type: 'player-died',
    expLost: death.expLost,
    levelBefore: state.level,
    levelAfter: death.state.level,
    dropped: dropped && itemRef(dropped),
    grade,
    recordId: recorded?.id ?? null,
    mapId: s.mapId,
    tile: at,
  })
  moveToTown(s)
  emit(s, { type: 'save-due' })
  const stats = playerStats(s, death.state)
  return { ...death.state, hp: stats.hpMax, mp: stats.mpMax, satiety: satietyAfterRespawn(death.state.satiety) }
}

export function returnToTown(s: Session) {
  moveToTown(s)
  emit(s, { type: 'returned-to-town' })
  emit(s, { type: 'save-due' })
}

/** 玩家走上場景切換點就換到目標地圖。 */
export function takePortal(s: Session) {
  const portal = portalAt(s.map, s.player.position)
  if (portal) enterMap(s, portal.to, portal.arrival)
}
