import type { TargetShape } from '../data/skills'
import { inSafeZone, tileOf, type GameMap, type Point, type Tile } from './map'
import { chebyshev } from './sight'

/** 範圍選取看的對象：id 與所在位置（MonsterSnapshot 本身就符合；怪物的敵方目標見 monster-spells.ts）。 */
export type AreaMonster = Point & { readonly id: number; /** 溫馴生物：除非被明確選為目標，否則不被範圍波及。 */ readonly tame?: boolean }

/** 直線的寬度判斷容許的浮點誤差。 */
const epsilon = 1e-9

/** 單體的形狀；沒有 shape 的技能用它。 */
export const singleShape: TargetShape = { kind: 'single' }

/** 範圍的中心格：以目標為中心的圓與單體是 aim（開始施放時鎖定的目標所在格），其餘（自身圓、直線）是施放者。 */
export function centerOf(shape: TargetShape, caster: Point, aim: Point): Tile {
  return tileOf(shape.kind === 'target-circle' || shape.kind === 'single' ? aim : caster)
}

/** 這個點在形狀裡：單體只有 aim 那一格；直線從施放者朝 aim 延伸。怪物的範圍選取與友方範圍（見 allies.ts）共用。 */
export function inShape(shape: TargetShape, caster: Point, aim: Point, point: Point): boolean {
  switch (shape.kind) {
    case 'single':
      return chebyshev(aim, point) === 0
    case 'line':
      return onLine(caster, aim, point, shape.length, shape.width)
    case 'target-circle':
      return chebyshev(aim, point) <= shape.radius
    case 'self-circle':
      return chebyshev(caster, point) <= shape.radius
  }
}

/**
 * 形狀裡的對象（id，依到中心的距離由近到遠、等距再依 id 由小到大，超過單次上限就截掉）；不在安全區才算。
 * aim 是目標圓的中心與直線的方向（單體是那一格）。純函式，玩家出手、怪物施法的結算共用。
 */
export function membersOf(map: GameMap, candidates: readonly AreaMonster[], caster: Point, aim: Point, shape: TargetShape): readonly number[] {
  const center = centerOf(shape, caster, aim)
  const limit = shape.kind === 'single' ? 1 : shape.maxTargets
  return candidates
    .filter(candidate => !inSafeZone(map, candidate) && inShape(shape, caster, aim, candidate))
    .map(candidate => ({ id: candidate.id, distance: chebyshev(center, candidate) }))
    .sort((a, b) => a.distance - b.distance || a.id - b.id)
    .slice(0, limit)
    .map(({ id }) => id)
}

/**
 * 範圍技能影響到哪些怪物（怪物 id，順序與上限見 membersOf）。
 * 只算敵對、活著、不在安全區的怪物（溫馴生物只有被明確選為目標時才算）；中心是施放者（自身圓、直線）或目標所在格（以目標為中心的圓）。
 * 單體只有目標本身；需要目標的形狀在沒有目標時回傳空清單。視線由出手檢查負責，這裡不做遮擋。
 * 純函式，核心結算與畫面的範圍預覽共用。
 */
export function affectedMonsters(map: GameMap, monsters: readonly AreaMonster[], caster: Point, shape: TargetShape, targetId: number | null): readonly number[] {
  const target = monsters.find(monster => monster.id === targetId)
  if (shape.kind === 'single') return target ? [target.id] : []
  if (shape.kind !== 'self-circle' && !target) return []
  return membersOf(map, monsters.filter(monster => !monster.tame || monster.id === targetId), caster, target ?? caster, shape)
}

/** 形狀蓋住的格子（地圖內、不含安全區），由上到下、由左到右；怪物前搖時給畫面標預警用。 */
export function areaTiles(map: GameMap, shape: TargetShape, caster: Point, aim: Point): readonly Tile[] {
  const tiles: Tile[] = []
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const tile = { x, y }
      if (!inSafeZone(map, tile) && inShape(shape, caster, aim, tile)) tiles.push(tile)
    }
  }
  return tiles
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
