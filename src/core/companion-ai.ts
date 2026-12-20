import { rollAttack } from './combat'
import { damageMonster } from './fight'
import { brandedDamage, defenderOf } from './marks'
import { inSafeZone, tileOf, type Tile } from './map'
import { freeTilesNear, type MonsterState } from './monsters'
import { emit, replaceMonster, type Session } from './session'
import { canFire, canStrike, chaseInRange, reachTile, walk, type CheckRoute, type Mover } from './movement'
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

const atCenter = ({ position }: Mover) => Number.isInteger(position.x) && Number.isInteger(position.y)
const settled = (mover: Mover) => !mover.route.length && atCenter(mover)
// 共格盡快分開，一般排隊則留兩步的時間讓前方單位先走。
const sharedWaitMs = 150

function crowded(s: Session, companion: CompanionState): boolean {
  const tile = tileOf(companion.position)
  const here = (other: Mover) => other.position.x === tile.x && other.position.y === tile.y && !other.route.length
  return here(s.player) || s.monsters.some(here) || s.companions.some(ally => ally.id !== companion.id && ally.placed && here(ally))
}

/** 讓位只採用空格，避免和其他同伴搶落點、在斜步中間撞上移動中的角色。 */
function obstacles(s: Session, companion: CompanionState, from: Tile) {
  const occupied = occupiedTiles(s, companion.id)
  const claimed = new Set<string>()
  function avoidCrossing({ position, route }: Mover) {
    const next = route[0]
    if (!next || next.x === position.x || next.y === position.y) return
    const x = next.x + Math.sign(position.x - next.x)
    const y = next.y + Math.sign(position.y - next.y)
    if (from.x === x && from.y === next.y) occupied.push({ x: next.x, y })
    if (from.x === next.x && from.y === y) occupied.push({ x, y: next.y })
  }
  for (const ally of s.companions) {
    if (ally.id === companion.id || !ally.placed || !ally.route.length) continue
    occupied.push(ally.route[0], ally.route[ally.route.length - 1])
    avoidCrossing(ally)
  }
  for (const other of s.monsters) {
    const end = other.route.at(-1)
    if (end && other.mode === 'aggro') claimed.add(keyOf(end))
    avoidCrossing(other)
  }
  return { occupied, claimed }
}

/** 往射程內最近的合法空位繞行；跟隨待機時只挪到相鄰空格。 */
function alternateRoute(s: Session, companion: CompanionState, from: Tile, monster?: MonsterState) {
  const { occupied, claimed } = obstacles(s, companion, from)
  const range = companion.kindData.range ?? 1
  const canStop = monster ? reachTile(s.map, monster.position, range) :
    (tile: Tile) => chebyshev(tile, s.player.position) <= s.companionRules.followDistance
  const center = monster ? tileOf(monster.position) : from
  const sides = freeTilesNear(s.map, center, occupied, { radius: monster ? range : 1, safeZone: true })
    .filter(tile => canStop(tile) && !claimed.has(keyOf(tile)))
  return s.companionPathfinder.detour(from, sides, occupied)
}

function detourState(companion: CompanionState, goal: Tile, retryAt: number) {
  return { mode: companion.mode, target: companion.target, goal, retryAt }
}

/** 先等正在離開的角色走完；已可出手時，最多讓兩步，且須趕得上下次攻擊。 */
function alternateStep(s: Session, companion: CompanionState, monster?: MonsterState): CompanionState {
  const detour = companion.detour
  if (detour && s.timeMs < detour.retryAt) return companion
  const goal = tileOf(monster?.position ?? s.player.position)
  const wait = crowded(s, companion) ? sharedWaitMs : 2000 / companion.kindData.moveSpeed
  const retry = () => ({ ...companion, detour: detourState(companion, goal, s.timeMs + wait) })
  if (!detour) return retry()
  const from = tileOf(companion.position)
  const route = alternateRoute(s, companion, from, monster)
  if (!route || (!monster && route.length !== 1)) return retry()
  if (monster && strikeable(s, companion, monster)) {
    if (route.length > 2) return retry()
    let distance = 0, previous = from
    for (const next of route) {
      distance += Math.hypot(next.x - previous.x, next.y - previous.y)
      previous = next
    }
    const walkMs = distance * 1000 / companion.kindData.moveSpeed
    if (s.timeMs + walkMs >= companion.nextAttackAt) return { ...companion, detour: { ...detour, retryAt: companion.nextAttackAt } }
  }
  const moved = walk({ ...companion, route: [from, ...route], chaseGoal: goal }, stepOf(companion))
  return { ...companion, ...moved, detour: moved.route.length ? detour : undefined }
}

/** 只在繞行途中到達格心才複查下一格和落腳點，受阻先停步，讓下一回合重試正常追擊。 */
function continueDetour(s: Session, companion: CompanionState): CompanionState {
  const moved = walk(companion, stepOf(companion), (from, route) => {
    if (chebyshev(from, route[0]) === 0) return route
    const { occupied, claimed } = obstacles(s, companion, from)
    const end = route[route.length - 1]
    return claimed.has(keyOf(end)) || occupied.some(tile => chebyshev(tile, route[0]) === 0 || chebyshev(tile, end) === 0) ? [] : route
  })
  return { ...companion, ...moved, detour: moved.route.length ? companion.detour : undefined }
}

/** 有目標：打得到就等出手時間到了出手，否則走到第一個能出手而且沒被占住的格子（走不到就原地等）；待命的同伴不走。 */
function engage(s: Session, state: CharacterState, companion: CompanionState, monster: MonsterState): CharacterState {
  // 怪物等前排讓路時仍有追擊路徑；只要持續停在同一格心，就能開始繞行。
  const canYield = companion.mode !== 'hold' && settled(s.player) && atCenter(monster)
  if (strikeable(s, companion, monster)) {
    const ready = s.timeMs >= companion.nextAttackAt
    const move = !ready && canYield && crowded(s, companion)
    replaceCompanion(s, move ? alternateStep(s, companion, monster) : companion)
    return ready ? strike(s, state, companion, monster) : state
  }
  // 已確認直路受阻時，等到重試時間再尋路；換目標或玩家、目標移動會先清除等待。
  if (companion.mode === 'hold' || (companion.detour && s.timeMs < companion.detour.retryAt)) {
    replaceCompanion(s, companion)
    return state
  }
  const taken = takenKeys(s, companion)
  const inReach = reachTile(s.map, monster.position, companion.kindData.range ?? 1)
  const goal = tileOf(monster.position)
  let blocked = false
  let rerouted = false
  // 出手格是空的，途中仍可能有靜止怪物；沒有側路時保留原本的通行能力。
  const check: CheckRoute = (from, route) => {
    const next = route[0]
    if (route.length < 2 || chebyshev(from, next) === 0 || !s.monsters.some(other =>
      other.id !== monster.id && atCenter(other) && chebyshev(other.position, next) === 0)) return route
    const side = alternateRoute(s, companion, from, monster)
    if (!side) return route
    rerouted = true
    return side
  }
  const approach = chaseInRange(s.companionPathfinder, companion, goal, stepOf(companion), tile => {
    if (!inReach(tile)) return false
    if (!taken.has(keyOf(tile))) return true
    if (tile.x !== goal.x || tile.y !== goal.y) blocked = true
    return false
  }, canYield ? check : undefined)
  const moved = { ...companion, ...approach.mover }
  const bypass = !approach.reachable && canYield && (blocked || crowded(s, companion))
  const detour = rerouted && moved.route.length ? detourState(companion, goal, s.timeMs) : undefined
  replaceCompanion(s, bypass ? alternateStep(s, moved, monster) : { ...moved, detour })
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
  let current: CompanionState = { ...rested, target: monster?.id ?? null, mode: rested.mode === 'attack' && !monster ? 'follow' : rested.mode }
  const detour = current.detour
  if (detour && (detour.target !== current.target || detour.mode !== current.mode || !settled(s.player) ||
      (monster && !atCenter(monster)) || chebyshev(monster?.position ?? s.player.position, detour.goal) !== 0)) {
    current = { ...current, detour: undefined, route: current.route.slice(0, 1), chaseGoal: null }
  }
  if (current.detour && current.route.length) {
    replaceCompanion(s, continueDetour(s, current))
    return state
  }
  if (!monster) {
    const move = current.mode === 'follow' && !current.route.length && settled(s.player) &&
      chebyshev(current.position, s.player.position) <= s.companionRules.followDistance && crowded(s, current)
    replaceCompanion(s, move ? alternateStep(s, current) : follow(s, current.detour ? { ...current, detour: undefined } : current))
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
