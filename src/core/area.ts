import type { TargetShape } from '../data/skills'
import { inSafeZone, tileOf, type GameMap, type Point } from './map'
import { chebyshev } from './sight'

/** 範圍選取看的怪物：id 與所在位置（MonsterSnapshot 本身就符合）。 */
export type AreaMonster = Point & { readonly id: number; /** 溫馴生物：除非被明確選為目標，否則不被範圍波及。 */ readonly tame?: boolean }

/** 直線的寬度判斷容許的浮點誤差。 */
const epsilon = 1e-9

/**
 * 範圍技能影響到哪些怪物（怪物 id，依到中心的距離由近到遠、等距再依 id 由小到大，超過單次上限就截掉）。
 * 只算敵對、活著、不在安全區的怪物（溫馴生物只有被明確選為目標時才算）；中心是施放者（自身圓、直線）或目標所在格（以目標為中心的圓）。
 * 單體只有目標本身；需要目標的形狀在沒有目標時回傳空清單。視線由出手檢查負責，這裡不做遮擋。
 * 純函式，核心結算與畫面的範圍預覽共用。
 */
export function affectedMonsters(map: GameMap, monsters: readonly AreaMonster[], caster: Point, shape: TargetShape, targetId: number | null): readonly number[] {
  const target = monsters.find(monster => monster.id === targetId)
  if (shape.kind === 'single') return target ? [target.id] : []
  if (shape.kind !== 'self-circle' && !target) return []
  const center = shape.kind === 'target-circle' && target ? target : caster
  const inside = (monster: AreaMonster) => (shape.kind === 'line' ? target !== undefined && onLine(caster, target, monster, shape.length, shape.width) : chebyshev(center, monster) <= shape.radius)
  return monsters
    .filter(monster => !inSafeZone(map, monster) && (!monster.tame || monster.id === targetId) && inside(monster))
    .map(monster => ({ id: monster.id, distance: chebyshev(center, monster) }))
    .sort((a, b) => a.distance - b.distance || a.id - b.id)
    .slice(0, shape.maxTargets)
    .map(({ id }) => id)
}

/** 在施放者朝目標方向的直線上：前方、距離（切比雪夫）不超過 length，與直線的垂直距離不超過寬度的一半。 */
function onLine(caster: Point, target: Point, monster: Point, length: number, width: number): boolean {
  const from = tileOf(caster)
  const to = tileOf(target)
  const at = tileOf(monster)
  const dx = to.x - from.x
  const dy = to.y - from.y
  const norm = Math.hypot(dx, dy)
  if (norm === 0) return false
  const ahead = ((at.x - from.x) * dx + (at.y - from.y) * dy) / norm
  const aside = Math.abs((at.x - from.x) * dy - (at.y - from.y) * dx) / norm
  return ahead > 0 && chebyshev(from, at) <= length && aside <= width / 2 + epsilon
}
