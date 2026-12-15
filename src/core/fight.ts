import { regenRules } from '../data/combat'
import { grantExperience, levelCap, pointsForReaching, type CharacterState, type DerivedStats } from './character'
import { rollAttack, type CombatStats } from './combat'
import type { DamageClass } from '../data/weapons'
import { weaponProfile } from './equipment'
import { dropLoot } from './ground-items'
import { attacked, damaged, freeTileNear, provoke, spawnMonster, type MonsterState } from './monsters'
import { monsterTurn } from './monster-ai'
import { tileOf } from './map'
import { scaledExp } from './rates'
import { classOf, emit, playerStats, replaceMonster, type Session } from './session'
import { distancePerStep } from './timing'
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

function kill(s: Session, monster: MonsterState, state: CharacterState): CharacterState {
  s.monsters = s.monsters.filter(other => other.id !== monster.id)
  s.respawns = [...s.respawns, { id: monster.id, at: s.timeMs + monster.kindData.respawnMs }]
  s.target = null
  emit(s, { type: 'killed', monsterId: monster.id })
  const gained = gainExperience(s, state, scaledExp(monster.kindData.exp, s.rates))
  dropLoot(s, monster)
  return gained
}

/** 玩家的近戰出手與受擊用的戰鬥數值。 */
export function meleeStats(stats: DerivedStats): CombatStats {
  return { attack: stats.meleeDamage, defense: stats.defense, hit: stats.meleeHit, dodge: stats.dodge }
}

/** 玩家出手（普攻與重擊類技能）的戰鬥數值：手上武器的傷害類別決定用近戰或遠程那一組，徒手是近戰。 */
export function offenseStats(damageClass: DamageClass, stats: DerivedStats): CombatStats {
  return damageClass === 'ranged' ? { attack: stats.rangedDamage, defense: stats.defense, hit: stats.rangedHit, dodge: stats.dodge } : meleeStats(stats)
}

/** 現在手上武器的傷害類別對應的出手數值。 */
export function playerOffense(s: Session, state: CharacterState): CombatStats {
  return offenseStats(weaponProfile(s.inventory, s.gear).damageClass, playerStats(s, state))
}

/** 玩家對怪物出一次手（普攻或技能）：算命中與傷害，傷害再乘 damageMultiplier；怪物被激怒，打倒時結算。 */
export function hitMonster(s: Session, state: CharacterState, monster: MonsterState, attacker: CombatStats, damageMultiplier = 1): CharacterState {
  enterCombat(s)
  const roll = rollAttack(s.random, attacker, monster.kindData)
  const damage = Math.round(roll.damage * damageMultiplier)
  emit(s, { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: monster.id }, hit: roll.hit, damage })
  const hurt = damaged(provoke(monster, s.timeMs), damage)
  if (hurt.hp <= 0) return kill(s, hurt, state)
  replaceMonster(s, hurt)
  return state
}

export function playerAttack(s: Session, state: CharacterState, monster: MonsterState): CharacterState {
  const stats = playerStats(s, state)
  const profile = weaponProfile(s.inventory, s.gear)
  s.nextAttackAt = s.timeMs + Math.round((profile.intervalMs * 100) / stats.attackSpeed)
  return hitMonster(s, state, monster, offenseStats(profile.damageClass, stats))
}

function monsterAttack(s: Session, state: CharacterState, monster: MonsterState): CharacterState {
  replaceMonster(s, attacked(monster, s.timeMs))
  enterCombat(s)
  const { hit, damage } = rollAttack(s.random, monster.kindData, meleeStats(playerStats(s, state)))
  emit(s, { type: 'attack', attacker: { kind: 'monster', id: monster.id }, target: { kind: 'player' }, hit, damage })
  const hurt = { ...state, hp: Math.max(0, state.hp - damage) }
  return hurt.hp === 0 ? die(s, hurt) : hurt
}

export function monsterAct(s: Session, state: CharacterState, monster: MonsterState): CharacterState {
  const turn = monsterTurn(monster, { map: s.map, pathfinder: s.monsterPathfinder, player: s.player.position, timeMs: s.timeMs, stepDistance: distancePerStep })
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
