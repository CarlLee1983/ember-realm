import { stealthRules } from '../data/status'
import { calm, giveUp, leashRangeOf, provoke, type MonsterState } from './monsters'
import { inSafeZone, tileOf, type GameMap, type Point } from './map'
import { canFire, canStrike, chase, chaseInRange, travel } from './movement'
import type { Pathfinder } from './pathfinding'
import { canSee, chebyshev } from './sight'

/** 怪物這一步決策時看得到的東西。 */
interface Surroundings {
  /** 受擊期間仍索敵與放棄追擊，但暫停移動與出手。 */
  readonly held?: boolean
  readonly map: GameMap
  /** 怪物用的尋路（不穿過安全區）。 */
  readonly pathfinder: Pathfinder
  readonly player: Point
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
}

const distanceBetween = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * 怪物的一步：idle 的主動怪看到玩家就追（玩家隱身時只看得到貼身的）；追擊中離生成點太遠、玩家進了安全區，
 * 或玩家隱身而且拉開了距離就放棄；放棄後走回生成點、補滿 HP。
 * 近戰怪走到相鄰；遠程怪（kindData.range 大於 1）走到射程內而且看得到的第一格就停下，在射程邊緣出手。
 */
export function monsterTurn(monster: MonsterState, { map, pathfinder, player, target, timeMs, stepDistance, playerHidden, held }: Surroundings): MonsterTurn {
  const { kindData, mode } = monster
  const stay = (next: MonsterState): MonsterTurn => ({ monster: next, attack: false })
  const playerSafe = inSafeZone(map, player)
  const seenHidden = chebyshev(monster.position, player) <= stealthRules.detectRange
  if (mode === 'idle') {
    const sees = kindData.behaviour === 'aggressive' && !playerSafe && (playerHidden ? seenHidden : distanceBetween(monster.position, player) <= kindData.sightRange)
    return stay(sees ? provoke(monster, timeMs) : monster)
  }
  if (mode === 'returning') {
    if (held) return stay(monster)
    const walking = { ...monster, ...travel(pathfinder, monster, monster.home, stepDistance(kindData.moveSpeed)) }
    return stay(walking.route.length > 0 ? walking : { ...calm(walking), hp: kindData.maxHp })
  }
  const targetSeen = chebyshev(monster.position, target) <= stealthRules.detectRange
  if (inSafeZone(map, target) || distanceBetween(monster.position, monster.home) > leashRangeOf(kindData) || (playerHidden && !targetSeen)) return stay(giveUp(monster))
  if (held) return stay(monster)
  const range = kindData.range ?? 1
  if (range <= 1 ? canStrike(map, monster, target) : canFire(map, monster, target, range)) return { monster, attack: timeMs >= monster.nextAttackAt }
  const step = stepDistance(kindData.moveSpeed)
  if (range <= 1) return stay({ ...monster, ...chase(pathfinder, monster, tileOf(target), step) })
  const approach = chaseInRange(pathfinder, monster, tileOf(target), step, tile => canSee(map, tile, target, range))
  return stay({ ...monster, ...(approach.reachable ? approach.mover : chase(pathfinder, monster, tileOf(target), step)) })
}
