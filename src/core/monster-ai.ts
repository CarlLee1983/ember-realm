import { stealthRules } from '../data/status'
import type { CompanionState } from './companions'
import { calm, freeTilesNear, giveUp, leashRangeOf, occupiedByMonster, provoke, type MonsterState } from './monsters'
import { inSafeZone, tileOf, type GameMap, type Point, type Tile } from './map'
import { canFire, canStrike, chase, chaseInRange, reachTile, travel, walk, type CheckRoute, type Mover } from './movement'
import type { Pathfinder } from './pathfinding'
import { canSee, chebyshev } from './sight'

/** 怪物這一步決策時看得到的東西。 */
interface Surroundings {
  /** 受擊期間仍索敵與放棄追擊，但暫停移動與出手。 */
  readonly held?: boolean
  readonly map: GameMap
  readonly monsters: readonly MonsterState[]
  readonly companions: readonly CompanionState[]
  /** 怪物用的尋路（不穿過安全區）。 */
  readonly pathfinder: Pathfinder
  readonly player: Mover
  /** 追擊的對象位置：玩家，或怪物鎖定的同伴（見 monster-target.ts）；閒置時的偵測只看玩家。 */
  readonly target: Point
  readonly timeMs: number
  /** 以速度（格／秒）走一個步長的距離。 */
  readonly stepDistance: (speed: number) => number
  /** 玩家隱身而且這隻怪物看不穿：視野縮成貼身，追擊中拉開距離就放棄。 */
  readonly playerHidden: boolean
}

interface MonsterTurn {
  readonly monster: MonsterState
  /** 這一步該出手了（已在射程內、站定而且看得到，出手間隔到了）。 */
  readonly attack: boolean
  /** 回巢路上無法繞過的閒置怪，在它自己的回合確認是否還需要讓路。 */
  readonly makeWay?: MonsterState
}

const retryDelayMs = 150
const samePosition = (a: Point, b: Point) => a.x === b.x && a.y === b.y
const distanceBetween = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

// 同伴追擊時可能因落點被占而停在兩格之間；等它停步後，按所在格讓位。
function companionAt(around: Surroundings, tile: Tile): boolean {
  return around.companions.some(ally => ally.placed && !ally.route.length && chebyshev(tile, ally.position) === 0)
}

/** 回家後讓位時，選格與落地複查都要顧及玩家、同伴的所在格、下一步及終點。 */
function partyTiles({ player, companions }: Surroundings, reserveRoute: boolean): Tile[] {
  const tiles: Tile[] = []
  function occupy({ position, route }: Mover) {
    tiles.push(tileOf(position))
    if (reserveRoute && route.length) tiles.push(route[0], route[route.length - 1])
  }
  occupy(player)
  for (const ally of companions) if (ally.placed) occupy(ally)
  return tiles
}

/** 在格心決定下一段；沒有原路徑時表示需要讓位。 */
function availableRoute(monster: MonsterState, around: Surroundings, from: Tile, route: readonly Tile[]): readonly Tile[] | null {
  const { monsters, map, target, pathfinder } = around
  const { mode } = monster
  const range = monster.kindData.range ?? 1
  const next = route[0]
  const reachable = reachTile(map, target, range)
  // 一步可能經過格心；繞路途中已有射程就收步，不再等原先的攻擊格。
  if (next && mode === 'aggro' && reachable(from) && chebyshev(from, target) > 0) return []
  let movingBlocker = false
  const claimed: Tile[] = []
  const occupied = partyTiles(around, mode === 'idle')
  const partySize = occupied.length
  for (const other of monsters) {
    if (other.id === monster.id) continue
    const end = other.route.at(-1)
    // 預計攻擊的格子只影響選位，不擋別人通過。
    if (end && other.mode === 'aggro') claimed.push(end)
    const [a, b] = occupiedByMonster(other)
    occupied.push(a)
    if (!b) continue
    occupied.push(b)
    if (next && (samePosition(a, next) || samePosition(b, next))) movingBlocker = true
    // 斜步交叉時，即使四個端點都不同也會在中點相撞。
    if (a.x !== b.x && a.y !== b.y) {
      if (from.x === a.x && from.y === b.y) occupied.push({ x: b.x, y: a.y })
      if (from.x === b.x && from.y === a.y) occupied.push({ x: a.x, y: b.y })
    }
  }
  const stepAside = () => pathfinder.detour(from, freeTilesNear(map, from, occupied, { radius: 1 }), occupied)
  const end = route.at(-1)
  const clear = next && !occupied.some(tile => samePosition(tile, next))
  if (clear && (mode === 'returning' || !end || !claimed.some(tile => samePosition(tile, end)))) return route
  if (mode === 'idle') {
    // 讓位後將停在該格，不能堵住還在路上的其他怪物。
    for (const other of monsters) {
      if (other.id === monster.id) continue
      occupied.push(other.home)
      if (other.mode === 'returning') occupied.push(...other.route)
    }
    const side = stepAside()
    return side?.length === 1 ? side : []
  }
  const goals = mode === 'returning' ? [monster.home] : freeTilesNear(map, tileOf(target), [...occupied, ...claimed], { radius: range })
    .filter(reachable).sort((a, b) => distanceBetween(a, from) - distanceBetween(b, from))
  const homeTaken = mode === 'returning' && occupied.some(tile => samePosition(tile, monster.home))
  const detour = homeTaken ? null : pathfinder.detour(from, goals, occupied)
  // 前排正在讓路時，稍等比掉頭繞過整群怪物快。
  if (detour && (!movingBlocker || detour.length <= route.length + 2)) return detour
  // 回巢無法繞路，等過一輪後可穿過玩家或同伴，避免被永久堵住。怪物之間照常排隊。
  if (mode === 'returning' && monster.retryAt && !occupied.some((tile, i) => i >= partySize && samePosition(tile, next))) return route
  // 站在別隻怪物的生成點、雙方又都等著回家時，先讓出這一格。
  if (mode === 'returning' && monster.retryAt && !movingBlocker &&
      monsters.some(other => other.mode === 'returning' && other.id !== monster.id && samePosition(other.home, from))) {
    const side = stepAside()?.[0]
    if (side) return [side, ...pathfinder.findNearest(side, monster.home)]
  }
  return clear ? route : null
}

function sharedAfterReturn(around: Surroundings, tile: Tile): boolean {
  return partyTiles(around, true).some(other => samePosition(other, tile))
}

/** 到家就恢復閒置，照常索敵與受激。出口暫時被堵時限頻重試，不重複補血。 */
function stepAsideAfterReturn(monster: MonsterState, around: Surroundings): MonsterState {
  if (around.held || around.timeMs < (monster.retryAt ?? 0)) return monster
  let route = monster.route
  if (!route.length) {
    // 讓位途中玩家或同伴可能走進落點，每次停步都從目前的格心重新確認。
    const { position } = monster
    const blocksReturn = around.monsters.some(other => other.mode === 'returning' && other.retryAt !== undefined &&
      other.route[0] && samePosition(other.route[0], position))
    const shared = sharedAfterReturn(around, position)
    if (!blocksReturn && !shared) return calm(monster)
    route = availableRoute(monster, around, position, []) ?? []
    // 單純擋路時由回巢者稍後再通知；清掉自己的等待，才能照常巡邏到岔口。
    if (!route.length) return shared ? { ...monster, retryAt: around.timeMs + retryDelayMs } : calm(monster)
  }
  return { ...monster, ...walk({ ...monster, route }, around.stepDistance(monster.kindData.moveSpeed)) }
}

/**
 * 怪物的一步：idle 的主動怪看到玩家就追（玩家隱身時只看得到貼身的）；追擊中離生成點太遠、玩家進了安全區，
 * 或玩家隱身而且拉開了距離就放棄；放棄後走回生成點、補滿 HP。
 * 近戰怪走到相鄰；遠程怪（kindData.range 大於 1）走到射程內而且看得到的第一格就停下，在射程邊緣出手。
 */
export function monsterTurn(monster: MonsterState, around: Surroundings): MonsterTurn {
  const { map, pathfinder, target, timeMs, stepDistance, playerHidden, held } = around
  const player = around.player.position
  const { kindData, mode } = monster
  let blocked = false
  const stay = (next: MonsterState): MonsterTurn => ({ monster: blocked ? { ...next, retryAt: timeMs + retryDelayMs } : next, attack: false })
  const playerSafe = inSafeZone(map, player)
  const seenHidden = chebyshev(monster.position, player) <= stealthRules.detectRange
  if (mode === 'idle') {
    const sees = kindData.behaviour === 'aggressive' && !playerSafe && (playerHidden ? seenHidden : distanceBetween(monster.position, player) <= kindData.sightRange)
    if (sees) return stay(provoke(monster, timeMs))
    return stay(monster.retryAt !== undefined ? stepAsideAfterReturn(monster, around) : monster)
  }
  const range = kindData.range ?? 1
  const check: CheckRoute = (from, route) => {
    const checked = availableRoute(monster, around, from, route)
    blocked = !checked
    return checked
  }
  const waiting = (monster.retryAt ?? 0) > timeMs
  if (mode === 'returning') {
    if (held || waiting) return stay(monster)
    const { home } = monster
    const walking = { ...monster, ...travel(pathfinder, monster, home, stepDistance(kindData.moveSpeed), check), retryAt: undefined }
    if (!samePosition(walking.position, home)) {
      const next = walking.route[0]
      if (!blocked || !monster.retryAt || !next) return stay(walking)
      // 其他怪物可能先讓位、停穩後才擋住回程。等過一輪仍無法繞路，只通知離開原位的普通閒置怪。
      const blocker = around.monsters.find(other => other.mode === 'idle' && !other.kindData.boss &&
        !other.route.length && other.retryAt === undefined && samePosition(other.position, next) && !samePosition(other.position, other.home))
      return blocker ? { ...stay(walking), makeWay: { ...blocker, retryAt: timeMs } } : stay(walking)
    }
    const rested = { ...calm(walking), hp: kindData.maxHp }
    return stay(sharedAfterReturn(around, home) ? { ...rested, retryAt: timeMs } : rested)
  }
  const targetSeen = chebyshev(monster.position, target) <= stealthRules.detectRange
  if (inSafeZone(map, target) || distanceBetween(monster.position, monster.home) > leashRangeOf(kindData) || (playerHidden && !targetSeen)) return stay(giveUp(monster))
  if (held) return stay(monster)
  const step = stepDistance(kindData.moveSpeed)
  if (range <= 1 ? canStrike(map, monster, target) : canFire(map, monster, target, range)) {
    const { position } = monster
    if (!waiting && (samePosition(position, player) || companionAt(around, position))) {
      const route = availableRoute(monster, around, position, [])
      if (route) return stay({ ...monster, ...walk({ ...monster, route, chaseGoal: tileOf(target) }, step) })
      return { monster: { ...monster, retryAt: timeMs + retryDelayMs }, attack: timeMs >= monster.nextAttackAt }
    }
    return { monster, attack: timeMs >= monster.nextAttackAt }
  }
  const goal = tileOf(target)
  const retarget = monster.chaseGoal && !samePosition(goal, monster.chaseGoal)
  if (waiting && !retarget) return stay(monster)
  // 只在玩家跑遠且怪物走到兩格之間時，先看正常追擊規劃，保留近戰落點與遠程射程。
  const next = monster.route[0]
  const inspect = monster.target === null && next && retarget &&
    (!Number.isInteger(monster.position.x) || !Number.isInteger(monster.position.y)) &&
    distanceBetween(monster.position, goal) > distanceBetween(monster.position, monster.chaseGoal)
  const distance = inspect ? 0 : step
  const approach = range > 1 ? chaseInRange(pathfinder, monster, goal, distance, tile => canSee(map, tile, target, range), check) : null
  const planned = approach?.reachable ? approach.mover : chase(pathfinder, monster, goal, distance, check)
  if (!inspect) return stay({ ...monster, ...planned })
  // 若路線先折回格心、立刻又沿原路踏出同一步，只刪掉這段折返。
  const [first, second] = planned.route
  const doublesBack = second && samePosition(first, tileOf(monster.position)) && samePosition(second, next)
  const mover = doublesBack ? { ...planned, route: planned.route.slice(1) } : planned
  return stay({ ...monster, ...walk(mover, step, check) })
}
