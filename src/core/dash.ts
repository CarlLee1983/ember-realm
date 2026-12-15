import type { DashEffect, SkillDef } from '../data/skills'
import { isWalkable, tileOf, type Tile } from './map'
import type { MonsterState } from './monsters'
import { emit, type Session } from './session'
import { chebyshev, lineTiles } from './sight'

/** 位移需要已鎖定的目標，而且在技能射程內（沒給射程就不限）；不看視線，路上的牆本來就會擋住衝刺。 */
export function checkDash(s: Session, skill: SkillDef, target: MonsterState | undefined): 'no-target-in-range' | null {
  if (!target) return 'no-target-in-range'
  return skill.range !== undefined && chebyshev(s.player.position, target.position) > skill.range ? 'no-target-in-range' : null
}

const isSame = (a: Tile, b: Tile) => a.x === b.x && a.y === b.y

/** 這一步從 from 走到 to 站得上去：可走、沒被怪物或 NPC 占住，斜走時兩側的正交格也要可走（與尋路不切角一致）。 */
function canStandOn(s: Session, from: Tile, to: Tile): boolean {
  if (!isWalkable(s.map, to)) return false
  if (s.monsters.some(monster => isSame(tileOf(monster.position), to)) || s.map.npcs.some(npc => isSame(npc.at, to))) return false
  const diagonal = from.x !== to.x && from.y !== to.y
  return !diagonal || (isWalkable(s.map, { x: to.x, y: from.y }) && isWalkable(s.map, { x: from.x, y: to.y }))
}

/**
 * 朝目標所在格衝最多 distance 格（沿格線，同視線的取樣）：遇到牆或被占的格子就停在前一格，終點一定站得上去；
 * 衝刺是瞬間的位移，不是攻擊，不解除隱身。呼叫前須通過 checkDash。
 */
export function castDash(s: Session, effect: DashEffect, target: MonsterState) {
  const start = tileOf(s.player.position)
  let at = start
  for (const tile of lineTiles(start, target.position).slice(0, effect.distance)) {
    if (!canStandOn(s, at, tile)) break
    at = tile
  }
  if (isSame(at, start)) return
  s.player = { position: { x: at.x, y: at.y }, route: [], chaseGoal: null }
  emit(s, { type: 'dashed', from: start, to: at })
}
