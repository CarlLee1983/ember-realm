import { syncZone } from './places'
import type { DashEffect, SkillDef } from '../data/skills'
import { isWalkable, portalAt, tileOf, type Tile } from './map'
import type { MonsterState } from './monsters'
import { emit, type Session } from './session'
import { chebyshev, lineTiles } from './sight'

const isSame = (a: Tile, b: Tile) => a.x === b.x && a.y === b.y

/** 這一步從 from 走到 to 站得上去：可走、沒被怪物或 NPC 占住，斜走時兩側的正交格也要可走（與尋路不切角一致）。 */
function canStandOn(s: Session, from: Tile, to: Tile): boolean {
  if (!isWalkable(s.map, to)) return false
  if (s.world.overland && portalAt(s.map, to)) return false
  if (s.monsters.some(monster => isSame(tileOf(monster.position), to)) || s.map.npcs.some(npc => isSame(npc.at, to))) return false
  const diagonal = from.x !== to.x && from.y !== to.y
  return !diagonal || (isWalkable(s.map, { x: to.x, y: from.y }) && isWalkable(s.map, { x: from.x, y: to.y }))
}

/** 朝目標所在格衝最多 distance 格（沿格線，同視線的取樣）：遇到牆或被占的格子就停在前一格，回傳終點（一定站得上去，一步都動不了就是起點）。 */
function dashEnd(s: Session, effect: DashEffect, target: MonsterState): Tile {
  const start = tileOf(s.player.position)
  let at = start
  for (const tile of lineTiles(start, target.position).slice(0, effect.distance)) {
    if (!canStandOn(s, at, tile)) break
    at = tile
  }
  return at
}

/**
 * 位移需要已鎖定的目標，而且在技能射程內（沒給射程就不限）；不看視線，路上的牆本來就會擋住衝刺。
 * needsRoom 的位移在目標不相鄰而一步都動不了時拒絕（dash-blocked）。
 */
export function checkDash(s: Session, skill: SkillDef, effect: DashEffect, target: MonsterState | undefined): 'no-target-in-range' | 'dash-blocked' | null {
  if (!target) return 'no-target-in-range'
  if (skill.range !== undefined && chebyshev(s.player.position, target.position) > skill.range) return 'no-target-in-range'
  return effect.needsRoom && chebyshev(s.player.position, target.position) > 1 && isSame(dashEnd(s, effect, target), tileOf(s.player.position)) ? 'dash-blocked' : null
}

/** 衝刺是瞬間的位移，不是攻擊，不解除隱身。呼叫前須通過 checkDash。 */
export function castDash(s: Session, effect: DashEffect, target: MonsterState) {
  const start = tileOf(s.player.position)
  const at = dashEnd(s, effect, target)
  if (isSame(at, start)) return
  s.player = { position: { x: at.x, y: at.y }, route: [], chaseGoal: null }
  emit(s, { type: 'dashed', from: start, to: at })
  if (s.world.overland) syncZone(s)
}
