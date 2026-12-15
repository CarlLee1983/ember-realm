import type { MonsterSpell } from '../data/monsters'
import type { CharacterState } from './character'
import { rollMagicDamage } from './combat'
import { applyHit, resolveIncoming } from './defense'
import { attacked, type MonsterState } from './monsters'
import { emit, enterCombat, playerStats, replaceMonster, type Session } from './session'
import { canSee } from './sight'
import { hasStatus, successChance } from './status'
import { inflictOnPlayer } from './status-effects'
import { die } from './travel'

/** 這個法術現在放得出來：冷卻好了、沒被沉默擋住（法術才擋）、玩家在射程內而且看得到。 */
function castable(s: Session, monster: MonsterState, spell: MonsterSpell, index: number): boolean {
  const { skill } = spell
  if (s.timeMs < (monster.spellReadyAt[index] ?? 0)) return false
  if (skill.spell && hasStatus(monster.status, 'silence')) return false
  return canSee(s.map, monster.position, s.player.position, skill.range ?? 1)
}

/** 施放一個法術：魔法傷害走受擊結算（魔法抗性先減免，再吃百分比減傷與護盾），狀態看玩家的魔法抗性；怪物沒有 MP，也不受冷卻以外的限制。 */
function resolveSpell(s: Session, state: CharacterState, monster: MonsterState, spell: MonsterSpell): CharacterState {
  const { effect, name } = spell.skill
  emit(s, { type: 'monster-spell', monsterId: monster.id, name })
  enterCombat(s)
  const { magicResist } = playerStats(s, state)
  if (effect.kind === 'magic-damage') {
    const result = resolveIncoming(s, state, { kind: 'magic', damage: rollMagicDamage(s.random, effect.power, 0, magicResist) })
    emit(s, { type: 'attack', attacker: { kind: 'monster', id: monster.id }, target: { kind: 'player' }, hit: true, damage: result.damage, magic: true })
    const hurt = applyHit(s, state, result)
    return hurt.hp === 0 ? die(s, hurt) : hurt
  }
  if (effect.kind === 'status' && s.random() < successChance(effect.successPercent, magicResist, 0)) inflictOnPlayer(s, effect.status, effect.strength ?? 0, effect.durationMs)
  return state
}

/**
 * 出手時間到的追擊怪的施法：符合條件的法術（castable）依序各抽一次機率，第一個成功的施放，之後照一般出手間隔等下一輪。
 * 都沒成功而這一步沒有普通攻擊可打（還在走近）時，也等到下一個出手間隔再抽，避免每一步都重抽。
 * 回傳 null 表示這一步沒有施法也沒有等待，由呼叫端照一般流程處理（打普通攻擊或移動）；怪物狀態已放回場上時回傳玩家狀態。
 */
export function monsterCast(s: Session, state: CharacterState, monster: MonsterState, canStrikeNow: boolean): CharacterState | null {
  const spells = monster.kindData.spells ?? []
  if (monster.mode !== 'aggro' || s.timeMs < monster.nextAttackAt) return null
  const options = spells.flatMap((spell, index) => (castable(s, monster, spell, index) ? [{ spell, index }] : []))
  if (options.length === 0) return null
  const chosen = options.find(({ spell }) => s.random() < spell.chance)
  if (!chosen) {
    if (canStrikeNow) return null
    replaceMonster(s, attacked(monster, s.timeMs))
    return state
  }
  const ready = spells.map((_, index) => (index === chosen.index ? s.timeMs + chosen.spell.cooldownMs : (monster.spellReadyAt[index] ?? 0)))
  replaceMonster(s, { ...attacked(monster, s.timeMs), spellReadyAt: ready })
  return resolveSpell(s, state, monster, chosen.spell)
}
