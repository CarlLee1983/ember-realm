import { regenRules } from '../data/combat'
import type { AmmoOnHit } from '../data/items'
import { grantExperience, levelCap, pointsForReaching, type CharacterState, type DerivedStats } from './character'
import { meleeStats, rollAttack, type CombatStats } from './combat'
import type { DamageClass } from '../data/weapons'
import { applyHit, resolveIncoming } from './defense'
import { weaponProfile } from './equipment'
import { dropLoot } from './ground-items'
import { attacked, damaged, freeTileNear, provoke, spawnMonster, speedFactor, type MonsterState } from './monsters'
import { monsterTurn } from './monster-ai'
import { tileOf } from './map'
import { scaledExp } from './rates'
import { classOf, emit, playerStats, replaceMonster, type Session } from './session'
import { inflictOnMonster, wakeMonster } from './status-effects'
import { isControlled } from './status'
import { distancePerStep, STEP_MS } from './timing'
import { die } from './travel'

/** 出手（無論命中）都算戰鬥，自然回復從此刻起重新等待。 */
export function enterCombat(s: Session) {
  s.nextRegenAt = s.timeMs + regenRules.delayMs
}

function gainExperience(s: Session, state: CharacterState, amount: number): CharacterState {
  const gain = grantExperience(state, amount, classOf(s, state))
  if (gain.credited > 0) emit(s, { type: 'exp-gained', amount: gain.credited })
  for (const newLevel of gain.levelsReached) emit(s, { type: 'level-up', newLevel, pointsGained: pointsForReaching(newLevel, state.highestLevel) })
  if (gain.levelsReached.includes(levelCap)) emit(s, { type: 'level-cap-reached' })
  if (gain.levelsReached.length > 0) emit(s, { type: 'save-due' })
  return gain.state
}

export function kill(s: Session, monster: MonsterState, state: CharacterState): CharacterState {
  s.monsters = s.monsters.filter(other => other.id !== monster.id)
  s.respawns = [...s.respawns, { id: monster.id, at: s.timeMs + monster.kindData.respawnMs }]
  if (s.target === monster.id) s.target = null
  emit(s, { type: 'killed', monsterId: monster.id })
  const gained = gainExperience(s, state, scaledExp(monster.kindData.exp, s.rates))
  dropLoot(s, monster)
  return gained
}

/** 玩家出手（普攻與重擊類技能）的戰鬥數值：手上武器的傷害類別決定用近戰或遠程那一組，徒手是近戰。 */
export function offenseStats(damageClass: DamageClass, stats: DerivedStats): CombatStats {
  return damageClass === 'ranged' ? { attack: stats.rangedDamage, defense: stats.defense, hit: stats.rangedHit, dodge: stats.dodge } : meleeStats(stats)
}

/** 現在手上武器的傷害類別對應的出手數值。 */
export function playerOffense(s: Session, state: CharacterState): CombatStats {
  return offenseStats(weaponProfile(s.inventory, s.gear).damageClass, playerStats(s, state))
}

/** 一次出手的附帶：遠程武器（事件據此帶 ranged 標記）、彈藥命中後依機率附帶的狀態。 */
export interface Shot {
  readonly ranged?: boolean
  readonly onHit?: AmmoOnHit
}

/** 彈藥附帶的狀態：不吃魔法抗性，免疫的怪物不取機率亂數。 */
function applyAmmoStatus(s: Session, monster: MonsterState, onHit: AmmoOnHit): MonsterState {
  if (monster.kindData.statusImmune?.includes(onHit.status) || s.random() >= onHit.chance) return monster
  return inflictOnMonster(s, monster, onHit.status, onHit.strength ?? 0, onHit.durationMs)
}

/**
 * 玩家對怪物出一次手（普攻或技能）：算命中與傷害，傷害再乘 damageMultiplier；怪物被激怒，打倒時結算。
 * 受傷的怪物睡眠解除；打中而且沒死時，彈藥的附帶狀態依機率生效（亂數在命中與傷害浮動之後取）。
 */
export function hitMonster(s: Session, state: CharacterState, monster: MonsterState, attacker: CombatStats, damageMultiplier = 1, shot: Shot = {}): CharacterState {
  enterCombat(s)
  const roll = rollAttack(s.random, attacker, monster.kindData)
  const damage = Math.round(roll.damage * damageMultiplier)
  emit(s, { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: monster.id }, hit: roll.hit, damage, ...(shot.ranged ? { ranged: true as const } : {}) })
  const hurt = damage > 0 ? wakeMonster(s, damaged(provoke(monster, s.timeMs), damage)) : provoke(monster, s.timeMs)
  if (hurt.hp <= 0) return kill(s, hurt, state)
  replaceMonster(s, roll.hit && shot.onHit ? applyAmmoStatus(s, hurt, shot.onHit) : hurt)
  return state
}

/** 反擊：玩家迴避了近戰攻擊並還擊；打死怪物照常結算。 */
function counterStrike(s: Session, state: CharacterState, monsterId: number, damage: number): CharacterState {
  emit(s, { type: 'counter-struck', monsterId, damage })
  const monster = s.monsters.find(other => other.id === monsterId)
  if (!monster) return state
  const hurt = damaged(monster, damage)
  if (hurt.hp <= 0) return kill(s, hurt, state)
  replaceMonster(s, hurt)
  return state
}

function monsterAttack(s: Session, state: CharacterState, monster: MonsterState): CharacterState {
  replaceMonster(s, attacked(monster, s.timeMs))
  enterCombat(s)
  const result = resolveIncoming(s, state, { kind: 'physical', attacker: monster.kindData, melee: true })
  emit(s, { type: 'attack', attacker: { kind: 'monster', id: monster.id }, target: { kind: 'player' }, hit: result.hit, damage: result.damage })
  const hurt = applyHit(s, state, result)
  if (hurt.hp === 0) return die(s, hurt)
  return result.counter === null ? hurt : counterStrike(s, hurt, monster.id, result.counter)
}

/** 怪物的一步：無法行動就原地不動、出手計時跟著暫停；減速的怪物移動與出手間隔都變慢。 */
export function monsterAct(s: Session, state: CharacterState, monster: MonsterState): CharacterState {
  if (isControlled(monster.status)) {
    replaceMonster(s, { ...monster, nextAttackAt: monster.nextAttackAt + STEP_MS })
    return state
  }
  const speed = speedFactor(monster)
  const turn = monsterTurn(monster, { map: s.map, pathfinder: s.monsterPathfinder, player: s.player.position, timeMs: s.timeMs, stepDistance: base => distancePerStep(base * speed) })
  if (turn.attack) return monsterAttack(s, state, turn.monster)
  replaceMonster(s, turn.monster)
  return state
}

/** 重生時間到的怪物回到生成點；生成點被佔住就找附近最近的空格，半徑內都沒有就下一步再試。 */
export function respawnDue(s: Session) {
  for (const entry of s.respawns.filter(({ at }) => s.timeMs >= at)) {
    const spawn = s.map.monsterSpawns[entry.id - 1]
    const occupied = [...s.monsters.map(monster => tileOf(monster.position)), tileOf(s.player.position)]
    const at = spawn && freeTileNear(s.map, spawn.at, occupied)
    if (!at) continue
    s.monsters = [...s.monsters, spawnMonster(s.map, s.monsterKinds, entry.id - 1, at)].sort((a, b) => a.id - b.id)
    s.respawns = s.respawns.filter(other => other !== entry)
    emit(s, { type: 'monster-respawned', monsterId: entry.id })
  }
}
