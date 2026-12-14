import { calm, giveUp, provoke, type MonsterState } from './monsters'
import { inSafeZone, tileOf, type GameMap, type Point } from './map'
import { canStrike, chase, travel } from './movement'
import type { Pathfinder } from './pathfinding'

/** 怪物這一步決策時看得到的東西。 */
interface Surroundings {
  readonly map: GameMap
  /** 怪物用的尋路（不穿過安全區）。 */
  readonly pathfinder: Pathfinder
  readonly player: Point
  readonly timeMs: number
  /** 以速度（格／秒）走一個步長的距離。 */
  readonly stepDistance: (speed: number) => number
}

interface MonsterTurn {
  readonly monster: MonsterState
  /** 這一步該出手了（已在玩家身旁且出手間隔到了）。 */
  readonly attack: boolean
}

const distanceBetween = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** 怪物的一步：idle 的主動怪看到玩家就追；追擊中離生成點太遠或玩家進了安全區就放棄；放棄後走回生成點、補滿 HP。 */
export function monsterTurn(monster: MonsterState, { map, pathfinder, player, timeMs, stepDistance }: Surroundings): MonsterTurn {
  const { kindData, mode } = monster
  const stay = (next: MonsterState): MonsterTurn => ({ monster: next, attack: false })
  const playerSafe = inSafeZone(map, player)
  if (mode === 'idle') {
    const sees = kindData.behaviour === 'aggressive' && !playerSafe && distanceBetween(monster.position, player) <= kindData.sightRange
    return stay(sees ? provoke(monster, timeMs) : monster)
  }
  if (mode === 'returning') {
    const walking = { ...monster, ...travel(pathfinder, monster, monster.home, stepDistance(kindData.moveSpeed)) }
    return stay(walking.route.length > 0 ? walking : { ...calm(walking), hp: kindData.maxHp })
  }
  if (playerSafe || distanceBetween(monster.position, monster.home) > kindData.leashRange) return stay(giveUp(monster))
  if (canStrike(map, monster, player)) return { monster, attack: timeMs >= monster.nextAttackAt }
  return stay({ ...monster, ...chase(pathfinder, monster, tileOf(player), stepDistance(kindData.moveSpeed)) })
}
