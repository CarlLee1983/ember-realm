import { regenRules } from '../data/combat'
import { stealthRules } from '../data/status'
import { regenerate, type CharacterState } from './character'
import { expireBuffs } from './abilities'
import { regenFromBuffs } from './buff-regen'
import { respawnBossesDue } from './bosses'
import { companionsAct } from './companion-ai'
import { monsterAct, respawnDue } from './fight'
import { expireGround, pickUp } from './ground-items'
import { inSafeZone } from './map'
import { patrol } from './monster-patrol'
import { canStrike, chase, settleTimedStep, walk } from './movement'
import { isLowSatiety } from './satiety'
import { tickRecords } from './recovery'
import { castPending, pursue } from './pursuit'
import { classOf, emit, playerStats, reportLoad, type Session } from './session'
import { isControlled } from './status'
import { tickStatuses } from './status-tick'
import { distancePerStep, STEP_MS, WALK_SPEED } from './timing'
import { discoverStairs, syncZone } from './places'
import { enablesRunning, speedMultiplier } from './speed'
import { expireTimedItems } from './timed-items'
import { takePortal } from './travel'

/** 復原紀錄的剩餘時間隨遊戲時間遞減；到期的移除並通知。 */
function expireRecords(s: Session, state: CharacterState): CharacterState {
  const aged = tickRecords(state, STEP_MS)
  for (const recordId of aged.expired) emit(s, { type: 'recovery-expired', recordId })
  return aged.state
}

/** 玩家這一步要做的事：撿取、互動、追擊出手，或沿路徑走；被暈眩、束縛、冰凍或睡眠時什麼都不做。 */
function playerAct(s: Session, state: CharacterState): CharacterState {
  if (isControlled(s.playerStatus) || (s.hitReactions && s.timeMs <= s.hitReactions.player.until)) return state
  if (s.pendingSkill?.waitFor === 'recovery') return castPending(s, state, s.pendingSkill.skillId)
  const target = s.pendingSkill?.monsterId ?? s.target
  const monster = s.monsters.find(other => other.id === target)
  const distance = () => {
    const walkStepMs = classOf(s, state).walkStepMs
    const running = s.buffs.some(({ effect }) => enablesRunning(effect.group))
    const baseSpeed = walkStepMs && !running ? 1000 / walkStepMs : WALK_SPEED
    return distancePerStep(baseSpeed * speedMultiplier(playerStats(s, state).moveSpeed - 100))
  }
  const wanted = s.ground.find(item => item.id === s.pickupTarget)
  if (!monster && wanted) {
    if (canStrike(s.map, s.player, wanted.tile)) pickUp(s, wanted, state)
    else s.player = chase(s.pathfinder, s.player, wanted.tile, distance())
    return state
  }
  const npc = s.map.npcs.find(other => other.id === s.interactTarget)
  if (!monster && npc) {
    if (canStrike(s.map, s.player, npc.at)) {
      s.interactTarget = null
      emit(s, { type: 'npc-interacted', npcId: npc.id, role: npc.role })
    } else {
      s.player = chase(s.pathfinder, s.player, npc.at, distance())
    }
    return state
  }
  if (!monster) {
    s.player = walk(s.player, distance())
    return state
  }
  return pursue(s, state, monster, distance)
}

function regen(s: Session, state: CharacterState): CharacterState {
  if (s.timeMs < s.nextRegenAt || s.load !== 'normal' || isLowSatiety(state.satiety)) return state
  s.nextRegenAt = s.timeMs + regenRules.intervalMs
  return regenerate(state, playerStats(s, state), inSafeZone(s.map, s.player.position) ? regenRules.safeZoneMultiplier : 1)
}

/** 推進一個固定步長：先結算狀態（持續傷害、到期），玩家動，同伴依編號行動，增益的持續回復（每整秒），再重生、怪物依序行動、自然回復、過場景切換點，最後找下樓口。 */
export function step(s: Session) {
  s.timeMs += STEP_MS
  // 保留到期前的增益，最後一秒仍會回復，但到期的能力加成不再影響本步行動。
  const { buffs, companions } = s
  const initialCapacity = s.character && playerStats(s, s.character).carryCapacity
  expireBuffs(s)
  expireGround(s)
  if (!s.character) return
  const packSize = s.inventory.pack.length
  expireTimedItems(s)
  const aged = s.inventory
  s.character = tickStatuses(s, expireRecords(s, s.character))
  // playerStats 已快取。限時道具每步都換參照，只有移除、入袋或上限改變才重算負重。
  const beforeAct = playerStats(s, s.character).carryCapacity
  const held = s.inventory
  if (packSize !== aged.pack.length || aged !== held || initialCapacity !== beforeAct) reportLoad(s)
  const moved = playerAct(s, s.character)
  // 依每格毫秒數步行時，跨步中途加速也會帶著浮點尾差。切區、存檔與互動須判成同一格。
  if (s.player.route.length && classOf(s, moved).walkStepMs !== undefined) s.player = settleTimedStep(s.player)
  if (s.world.overland) syncZone(s)
  let state = regenFromBuffs(s, companionsAct(s, moved), buffs, companions)
  respawnDue(s)
  respawnBossesDue(s)
  const here = s.mapId
  for (const [index, { id }] of s.monsters.entries()) {
    if (s.mapId !== here) break
    const hinted = s.monsters[index]
    const monster = hinted?.id === id ? hinted : s.monsters.find(other => other.id === id)
    if (!monster) continue
    // 只有完全閒置的怪可略過偵測。隱身偵測以格心計算，邊界多留一格。
    if (s.world.overland && monster.mode === 'idle' && monster.retryAt === undefined && !monster.casting && !monster.status.entries.length) {
      const range = Math.max(monster.kindData.sightRange, stealthRules.detectRange + 1)
      if (monster.kindData.behaviour === 'passive' || Math.abs(monster.position.y - s.player.position.y) > range || Math.abs(monster.position.x - s.player.position.x) > range) continue
    }
    state = monsterAct(s, state, monster)
  }
  // 先完成索敵與戰鬥，再一次更新仍在閒置的怪物。
  if (s.patrolExclusions && s.mapId === here) patrol(s)
  // 手撿、同伴擊殺與反擊也可能入袋，當步的自然回復要看結算後的負重。
  s.character = state
  const beforeRegen = playerStats(s, state).carryCapacity
  if (s.inventory !== held || beforeRegen !== beforeAct) reportLoad(s)
  s.character = regen(s, state)
  // HP 改變可能切換被動加成。
  if (s.character.hp !== state.hp && playerStats(s, s.character).carryCapacity !== beforeRegen) reportLoad(s)
  takePortal(s)
  if (!s.world.overland) syncZone(s)
  discoverStairs(s)
}
