import { isWalkable, tileOf, type GameMap, type Point, type Tile } from './map'
import type { Pathfinder } from './pathfinding'
import { canSee, chebyshev } from './sight'

/** 會走路的東西（玩家、怪物）共用的移動狀態。 */
export interface Mover {
  readonly position: Point
  readonly route: readonly Tile[]
  /** 追擊路徑規劃時對準的格子；目標換格才重新規劃。 */
  readonly chaseGoal: Tile | null
}

/** 所在格相同或相鄰；斜角相鄰時兩側的正交格都要可通行，與尋路不切角一致。 */
function isAdjacent(map: GameMap, a: Point, b: Point): boolean {
  const from = tileOf(a)
  const to = tileOf(b)
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.max(Math.abs(dx), Math.abs(dy)) > 1) return false
  if (dx === 0 || dy === 0) return true
  return isWalkable(map, { x: from.x + dx, y: from.y }) && isWalkable(map, { x: from.x, y: from.y + dy })
}

/** 站定在某格的格心上（沒有剩餘路徑）。出手要在格心上，畫面上才會貼著目標。 */
function isSettled({ position, route }: Mover): boolean {
  return route.length === 0 && Number.isInteger(position.x) && Number.isInteger(position.y)
}

/** 斜角相鄰兩格的格心距離；目標走到格子之間時，離得比這遠就還不能出手。 */
const strikeRange = Math.SQRT2 + 1e-9

/** 與目標所在格相鄰、且實際距離在範圍內（不要求站定）；商店與倉庫的互動範圍。 */
export function withinReach(map: GameMap, position: Point, target: Point): boolean {
  return Math.hypot(target.x - position.x, target.y - position.y) <= strikeRange && isAdjacent(map, position, target)
}

/** 站定且在互動範圍內，可以出手。 */
export function canStrike(map: GameMap, mover: Mover, target: Point): boolean {
  return isSettled(mover) && withinReach(map, mover.position, target)
}

/** 目標在射程內：射程 1 要相鄰（斜角不切牆角），更遠的看切比雪夫距離；視線另外檢查。 */
export function inRange(map: GameMap, position: Point, target: Point, range: number): boolean {
  return range <= 1 ? withinReach(map, position, target) : chebyshev(position, target) <= range
}

/** 站定、目標在遠程射程內而且看得到，可以出手；相鄰時也射得到。 */
export function canFire(map: GameMap, mover: Mover, target: Point, range: number): boolean {
  return isSettled(mover) && canSee(map, mover.position, target, range)
}

/** 能出手的格子：射程 1 是目標旁邊（不切牆角），更遠是射程內而且看得到；追擊走過去與走不走得到共用它。 */
export function reachTile(map: GameMap, target: Point, range: number): (tile: Tile) => boolean {
  return range <= 1 ? tile => withinReach(map, tile, target) : tile => canSee(map, tile, target, range)
}

/** 從目前位置規劃到目的格的路徑；先回到所在格的中心再接新路徑，避免從兩格之間直線切過建築角落。 */
export function planRoute(pathfinder: Pathfinder, position: Point, to: Tile): Tile[] {
  const from = tileOf(position)
  const backToCenter = position.x === from.x && position.y === from.y ? [] : [from]
  return [...backToCenter, ...pathfinder.findNearest(from, to)]
}

/** 往 goal 的路徑上有沒有 inReach 成立的格子；沒有就是走不到能出手的位置。 */
export function canApproach(pathfinder: Pathfinder, position: Point, goal: Tile, inReach: (tile: Tile) => boolean): boolean {
  return planRoute(pathfinder, position, goal).some(inReach)
}

// 只消除累加至格心或半格判定線的浮點尾差，其餘位置保留原值。
function snapStepCoordinate(value: number): number {
  const boundary = Math.round(value * 2) / 2
  return Math.abs(value - boundary) < 1e-10 ? boundary : value
}

/** 定時步行在格心要同時走完該路徑節點，否則出手會多等一幀。 */
export function settleTimedStep(mover: Mover): Mover {
  const { position, route } = mover
  const x = snapStepCoordinate(position.x), y = snapStepCoordinate(position.y)
  const arrived = route[0]?.x === x && route[0].y === y
  if (!arrived && x === position.x && y === position.y) return mover
  return { ...mover, position: { x, y }, route: arrived ? route.slice(1) : route }
}

/** 格心起步時才能改道或等待，已經踏出的那一段要走完。 */
export type CheckRoute = (from: Tile, route: readonly Tile[]) => readonly Tile[] | null

/** 沿路徑前進 distance 格。 */
export function walk(mover: Mover, distance: number, check?: CheckRoute): Mover {
  let { position } = mover
  let route = mover.route
  let budget = distance
  while (budget > 0) {
    if (check && route.length && Number.isInteger(position.x) && Number.isInteger(position.y)) {
      const checked = check(position, route)
      if (!checked) break
      route = checked
    }
    const next = route[0]
    if (!next) break
    const dx = next.x - position.x
    const dy = next.y - position.y
    const remaining = Math.hypot(dx, dy)
    if (remaining <= budget) {
      position = next
      route = route.slice(1)
      budget -= remaining
    } else {
      position = { x: position.x + (dx / remaining) * budget, y: position.y + (dy / remaining) * budget }
      budget = 0
    }
  }
  return { ...mover, position, route }
}

/** 走到 goal 格本身；目標格不變就沿用已規劃的路徑。 */
export function travel(pathfinder: Pathfinder, mover: Mover, goal: Tile, distance: number, check?: CheckRoute): Mover {
  if (mover.chaseGoal?.x === goal.x && mover.chaseGoal.y === goal.y) return walk(mover, distance, check)
  return walk({ ...mover, route: planRoute(pathfinder, mover.position, goal), chaseGoal: goal }, distance, check)
}

/**
 * 朝 goal 格上的目標前進，走到路徑上第一個 inReach 成立的格子（遠程：射程內而且有視線）就停；
 * 路徑上沒有這樣的格子（目標走不到）時 reachable 為 false，不移動。
 */
export function chaseInRange(pathfinder: Pathfinder, mover: Mover, goal: Tile, distance: number, inReach: (tile: Tile) => boolean, check?: CheckRoute): { readonly mover: Mover; readonly reachable: boolean } {
  if (mover.chaseGoal?.x === goal.x && mover.chaseGoal.y === goal.y && mover.route.length > 0) return { mover: walk(mover, distance, check), reachable: true }
  const full = planRoute(pathfinder, mover.position, goal)
  const at = full.findIndex(inReach)
  if (at < 0) return { mover: { ...mover, route: [], chaseGoal: null }, reachable: false }
  return { mover: walk({ ...mover, route: full.slice(0, at + 1), chaseGoal: goal }, distance, check), reachable: true }
}

/** 朝 goal 格上的目標前進 distance 格，走到它旁邊的格子為止（不踩上目標所在格）。 */
export function chase(pathfinder: Pathfinder, mover: Mover, goal: Tile, distance: number, check?: CheckRoute): Mover {
  if (mover.chaseGoal?.x === goal.x && mover.chaseGoal.y === goal.y) return walk(mover, distance, check)
  const full = planRoute(pathfinder, mover.position, goal)
  const last = full.at(-1)
  // 已踏入目標格時，最後一步是回到所在格的格心，刪掉就無法站定出手。
  const from = tileOf(mover.position)
  const entersGoal = (from.x !== goal.x || from.y !== goal.y) && last?.x === goal.x && last.y === goal.y
  const route = entersGoal ? full.slice(0, -1) : full
  return walk({ ...mover, route, chaseGoal: goal }, distance, check)
}
