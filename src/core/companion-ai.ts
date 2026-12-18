import { rollAttack } from './combat'
import { damageMonster } from './fight'
import { brandedDamage, defenderOf } from './marks'
import { inSafeZone, tileOf, type Tile } from './map'
import type { MonsterState } from './monsters'
import { emit, replaceMonster, type Session } from './session'
import { canFire, canStrike, chaseInRange, reachTile, walk } from './movement'
import { distancePerStep } from './timing'
import { companionRef, occupiedTiles, removeCompanion, replaceCompanion, saveIfHired, settleNear, type CompanionState } from './companions'
import { effectiveStats } from './companion-stats'
import { expire } from './status'
import type { CharacterState } from './character'
import { chebyshev } from './sight'

const keyOf = (tile: Tile) => `${tile.x},${tile.y}`

/** 其他單位占著的格子（玩家、怪物、別的同伴）；同伴停下來的格子不能是這些。 */
function takenKeys(s: Session, companion: CompanionState): ReadonlySet<string> {
  return new Set(occupiedTiles(s, companion.id).map(keyOf))
}

const monsterOf = (s: Session, id: number | null): MonsterState | undefined => (id === null ? undefined : s.monsters.find(monster => monster.id === id))

/** 怪物可以當目標：不在安全區、離玩家沒有超過這隻同伴的追擊上限。 */
const huntable = (s: Session, companion: CompanionState, monster: MonsterState) => !inSafeZone(s.map, monster.position) && chebyshev(s.player.position, monster.position) <= companion.kindData.leashRange

/** 這一步打得到怪物（站定，近戰相鄰、遠程射程內看得到）。 */
function strikeable(s: Session, companion: CompanionState, monster: MonsterState): boolean {
  const range = companion.kindData.range ?? 1
  return range <= 1 ? canStrike(s.map, companion, monster.position) : canFire(s.map, companion, monster.position, range)
}

/** 跟隨時的目標：玩家鎖定的怪，其次是還在打的上一個目標，再來是視野內正在打玩家或同伴的最近一隻；溫馴生物除非被鎖定不算。 */
function followTarget(s: Session, companion: CompanionState): MonsterState | undefined {
  const locked = monsterOf(s, s.target)
  if (locked && huntable(s, companion, locked)) return locked
  const sticky = monsterOf(s, companion.target)
  if (sticky && sticky.mode === 'aggro' && sticky.kindData.tame !== true && huntable(s, companion, sticky)) return sticky
  const engaged = s.monsters.filter(monster => monster.mode === 'aggro' && monster.kindData.tame !== true && huntable(s, companion, monster) && chebyshev(companion.position, monster.position) <= companion.kindData.sightRange)
  return engaged.sort((a, b) => chebyshev(companion.position, a.position) - chebyshev(companion.position, b.position) || a.id - b.id)[0]
}

/** 這一步的目標：攻擊指令看指令給的怪（死亡、進安全區、離太遠就沒有了）；待命只反擊正在打自己、打得到的怪；跟隨見 followTarget。 */
function pickTarget(s: Session, companion: CompanionState): MonsterState | undefined {
  if (companion.mode === 'attack') {
    const ordered = monsterOf(s, companion.target)
    return ordered && huntable(s, companion, ordered) ? ordered : undefined
  }
  if (companion.mode === 'hold') return s.monsters.filter(monster => monster.mode === 'aggro' && monster.target === companion.id && strikeable(s, companion, monster))[0]
  return followTarget(s, companion)
}

/** 到期的增益與護盾移除（護盾到期發 status-ended）。 */
function lapsed(s: Session, companion: CompanionState): CompanionState {
  const buffs = companion.buffs.filter(buff => s.timeMs < buff.endsAt)
  const shield = expire(companion.status, s.timeMs)
  for (const status of shield.ended) emit(s, { type: 'status-ended', target: { kind: 'companion', id: companion.id }, status })
  return buffs.length === companion.buffs.length && shield.ended.length === 0 ? companion : { ...companion, buffs, status: shield.state }
}

/**
 * 在安全區內每隔一段時間回復最大 HP 的一個百分比；不在安全區就重新計時。最大 HP 是含同伴強化的實際值，
 * 目前 HP 超過它（強化降低、載入）就夾回。
 */
function recovered(s: Session, companion: CompanionState): CompanionState {
  const { regenIntervalMs, regenPercent } = s.companionRules
  const { maxHp } = effectiveStats(s, companion)
  const clamped = companion.hp > maxHp ? { ...companion, hp: maxHp } : companion
  if (!inSafeZone(s.map, companion.position)) return { ...clamped, regenAt: s.timeMs + regenIntervalMs }
  if (s.timeMs < companion.regenAt) return clamped
  const heal = Math.max(1, Math.floor((maxHp * regenPercent) / 100))
  return { ...clamped, hp: Math.min(maxHp, clamped.hp + heal), regenAt: s.timeMs + regenIntervalMs }
}

const stepOf = (companion: CompanionState) => distancePerStep(companion.kindData.moveSpeed)

/** 沒有目標：待命原地不動（走到一半的路走完），跟隨靠近玩家到跟隨距離以內；太遠或走不到就直接出現在玩家旁。 */
function follow(s: Session, companion: CompanionState): CompanionState {
  const owner = s.player.position
  const { followDistance, teleportDistance } = s.companionRules
  const finishing = companion.route.length > 0 ? { ...companion, ...walk(companion, stepOf(companion)) } : companion
  if (companion.mode === 'hold' || chebyshev(companion.position, owner) <= followDistance) return finishing
  if (chebyshev(companion.position, owner) > teleportDistance) return settleNear(s, companion)
  const taken = takenKeys(s, companion)
  const approach = chaseInRange(s.companionPathfinder, companion, tileOf(owner), stepOf(companion), tile => chebyshev(tile, owner) <= followDistance && !taken.has(keyOf(tile)))
  return approach.reachable ? { ...companion, ...approach.mover } : settleNear(s, companion)
}

/** 出手一次：與怪物同一組命中與傷害公式（亂數先命中、再傷害浮動），打倒時經驗、掉寶、聲望與任務擊殺都算給玩家；打中的怪物記下是誰打的。 */
function strike(s: Session, state: CharacterState, companion: CompanionState, monster: MonsterState): CharacterState {
  const ranged = (companion.kindData.range ?? 1) > 1
  const roll = rollAttack(s.random, effectiveStats(s, companion), defenderOf(monster))
  const damage = brandedDamage(monster, roll.damage)
  replaceCompanion(s, { ...companion, nextAttackAt: s.timeMs + companion.kindData.attackIntervalMs })
  emit(s, { type: 'attack', attacker: { kind: 'companion', id: companion.id }, target: { kind: 'monster', id: monster.id }, hit: roll.hit, damage, ...(ranged ? { ranged: true as const } : {}) })
  const result = damageMonster(s, state, monster, damage)
  if (result.monster) replaceMonster(s, { ...result.monster, hitBy: companion.id })
  return result.state
}

/** 有目標：打得到就等出手時間到了出手，否則走到第一個能出手而且沒被占住的格子（走不到就原地等）；待命的同伴不走。 */
function engage(s: Session, state: CharacterState, companion: CompanionState, monster: MonsterState): CharacterState {
  if (strikeable(s, companion, monster)) {
    replaceCompanion(s, companion)
    return s.timeMs >= companion.nextAttackAt ? strike(s, state, companion, monster) : state
  }
  if (companion.mode === 'hold') {
    replaceCompanion(s, companion)
    return state
  }
  const taken = takenKeys(s, companion)
  const inReach = reachTile(s.map, monster.position, companion.kindData.range ?? 1)
  const approach = chaseInRange(s.companionPathfinder, companion, tileOf(monster.position), stepOf(companion), tile => inReach(tile) && !taken.has(keyOf(tile)))
  replaceCompanion(s, { ...companion, ...approach.mover })
  return state
}

function act(s: Session, state: CharacterState, companion: CompanionState): CharacterState {
  if (companion.expiresAt !== null && s.timeMs >= companion.expiresAt) {
    removeCompanion(s, companion.id)
    emit(s, { type: 'companion-expired', ...companionRef(companion) })
    saveIfHired(s, companion)
    return state
  }
  if (!companion.placed) {
    replaceCompanion(s, settleNear(s, companion))
    return state
  }
  const rested = recovered(s, lapsed(s, companion))
  if (s.timeMs <= (s.hitReactions?.companions.get(companion.id)?.until ?? -1)) {
    replaceCompanion(s, rested)
    return state
  }
  const monster = pickTarget(s, rested)
  const current: CompanionState = { ...rested, target: monster?.id ?? null, mode: rested.mode === 'attack' && !monster ? 'follow' : rested.mode }
  if (!monster) {
    replaceCompanion(s, follow(s, current))
    return state
  }
  return engage(s, state, current, monster)
}

/** 同伴這一步的行動（依編號由小到大）：到期移除、待生成補位、回復、打怪或跟隨；玩家先動、怪物後動（見 tick.ts）。 */
export function companionsAct(s: Session, state: CharacterState): CharacterState {
  let current = state
  for (const { id } of s.companions) {
    const companion = s.companions.find(other => other.id === id)
    if (companion) current = act(s, current, companion)
  }
  return current
}
