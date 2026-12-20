import type { CharacterState } from './character'
import { applyDeath } from './death'
import { HitReactions } from './hit-reactions'
import { placeLoot } from './ground-items'
import { itemLoot } from './loot'
import { itemRef } from './items'
import { isLowSatiety, satietyAfterDeath } from './satiety'
import { addRecord } from './recovery'
import { tierRule } from './reputation'
import { monstersOnEntry } from './bosses'
import { carryCompanions, dismissOnOwnerDeath } from './companions'
import { stopForm } from './forms'
import { calm } from './monsters'
import { noStatus } from './status'
import { portalAt, tileOf, type Tile } from './map'
import { discoverSettlement, homeOf, syncZone } from './places'
import { emit, findersOf, playerStats, type Session } from './session'
import { physicalMap, sameSpace } from './overland'
import type { MapId } from './world'
import { deathGradeAt, type SettlementRef } from './zones'

/** 把玩家放到某一格並解除所有鎖定（追擊、撿取、互動、移動路徑）。 */
function placePlayer(s: Session, at: Tile) {
  if (s.hitReactions) s.hitReactions = new HitReactions()
  s.player = { position: at, route: [], chaseGoal: null }
  s.target = null
  s.pendingSkill = null
  s.pickupTarget = null
  s.interactTarget = null
}

/** 換到另一個空間：怪物只存在於目前的空間，進場時依生成點重新生成，之前排隊的重生一併作廢（首領的計時不作廢，見 bosses.ts）；地上的道具各留在自己的地圖；同伴全部一起帶過來。 */
function enterMap(s: Session, id: MapId, arrival: Tile) {
  s.mapId = id
  s.map = physicalMap(s.world, id)
  const { player, monster, companion } = findersOf(s, id)
  s.pathfinder = player
  s.monsterPathfinder = monster
  s.companionPathfinder = companion
  placePlayer(s, arrival)
  s.monsters = monstersOnEntry(s, arrival)
  carryCompanions(s)
  emit(s, { type: 'map-changed', mapId: id, name: s.map.name })
  discoverSettlement(s)
  syncZone(s)
}

/** 回城、重生與傳送共用落點。戶外據點之間只移動隊伍，保留怪物與重生計時。 */
function moveToSettlement(s: Session, home = homeOf(s)) {
  travelTo(s, home.mapId, physicalMap(s.world, home.mapId).spawn)
}

export function travelTo(s: Session, mapId: MapId, at: Tile) {
  if (!sameSpace(s.world, s.mapId, mapId)) {
    enterMap(s, mapId, at)
    return
  }
  placePlayer(s, at)
  if (!s.world.overland) s.monsters = s.monsters.map(calm)
  syncZone(s)
  carryCompanions(s)
}

/**
 * 死亡：先結算懲罰（扣經驗、一般模式扣飽食度、可能降級、可能掉一件裝備在死亡地點），再回綁定據點的重生點，HP/MP 依新等級與剩下的裝備補滿；
 * 損失經驗留一筆復原紀錄；損失與掉落要撐過重新載入，所以最後發 save-due。
 */
export function die(s: Session, state: CharacterState): CharacterState {
  const at = tileOf(s.player.position)
  const grade = deathGradeAt(s.world, s.mapId, s.player.position)
  const settled = applyDeath(state, s.inventory, s.gear, { grade, rules: s.deathRules, reputationDropFactor: tierRule(s.reputationRules, state.reputation).gearDrop, casual: s.casualMode, random: s.random })
  const recorded = settled.expLost > 0 ? addRecord(settled.state, s.deathRules.recovery, state.level, settled.expLost) : null
  const death = { ...settled, state: recorded?.state ?? settled.state }
  s.inventory = death.inventory
  stopForm(s, state)
  s.playerStatus = noStatus
  s.buffs = []
  dismissOnOwnerDeath(s)
  const satiety = satietyAfterDeath(death.state.satiety, s.casualMode)
  const { dropped } = death
  if (dropped) placeLoot(s, itemLoot(dropped, 1), at, s.deathRules.gearLifetimeMs)
  emit(s, {
    type: 'player-died',
    expLost: death.expLost,
    satietyLost: death.state.satiety - satiety,
    levelBefore: state.level,
    levelAfter: death.state.level,
    dropped: dropped && itemRef(dropped),
    grade,
    recordId: recorded?.id ?? null,
    mapId: s.mapId,
    tile: at,
  })
  if (!isLowSatiety(death.state.satiety) && isLowSatiety(satiety)) emit(s, { type: 'satiety-low', satiety })
  moveToSettlement(s)
  emit(s, { type: 'save-due' })
  const stats = playerStats(s, death.state)
  return { ...death.state, hp: stats.hpMax, mp: stats.mpMax, satiety }
}

/** 傳送：直接站到目的據點的出生點（清掉路徑與鎖定）；不算戰鬥，不動自然回復的計時。 */
export function teleportToSettlement(s: Session, destination: SettlementRef) {
  moveToSettlement(s, destination)
}

export function returnToSettlement(s: Session) {
  moveToSettlement(s)
  emit(s, { type: 'returned-to-settlement', at: { ...s.player.position } })
  emit(s, { type: 'save-due' })
}

/** 玩家走上場景切換點就換到目標地圖。 */
export function takePortal(s: Session) {
  const portal = portalAt(s.map, s.player.position)
  if (portal) enterMap(s, portal.to, portal.arrival)
}
