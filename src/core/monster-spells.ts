import type { MonsterSpell } from '../data/monsters'
import type { MagicDamageEffect, SkillDef, StrikeEffect } from '../data/skills'
import type { CharacterState } from './character'
import { rollMagicDamage } from './combat'
import { applyHit, resolveIncoming } from './defense'
import type { Actor } from './events'
import type { IncomingHit } from './hit'
import { areaTiles, centerOf, membersOf, singleShape, type AreaMonster } from './area'
import { tileOf, type Tile } from './map'
import { attacked, type Casting, type MonsterState } from './monsters'
import { emit, enterCombat, playerStats, replaceMonster, type Session } from './session'
import { canSee } from './sight'
import { hasStatus, successChance } from './status'
import { inflictOnPlayer } from './status-effects'
import { die } from './travel'

/** 怪物的敵方目標：範圍選取與結算的對象；id 在敵方內唯一（玩家是 0，同伴階段的同伴用自己的正整數 id）。 */
interface Foe extends AreaMonster {
  readonly actor: Actor
}

/** 怪物的敵方目標，依結算順序（先玩家、再同伴依 id 由小到大）。目前只有玩家；同伴階段在這裡加進同伴，施法規則不變。 */
function enemyTargets(s: Session): readonly Foe[] {
  return [{ id: 0, x: s.player.position.x, y: s.player.position.y, actor: { kind: 'player' } }]
}

/** 施放的射程（格）：沒給就是自身圓的半徑（目標進了圈子才放）。 */
function castRange(skill: SkillDef): number {
  return skill.range ?? (skill.shape?.kind === 'self-circle' ? skill.shape.radius : 1)
}

/** 這個法術現在放得出來：冷卻好了、沒被沉默擋住（法術才擋）、玩家在射程內而且看得到。 */
function castable(s: Session, monster: MonsterState, spell: MonsterSpell, index: number): boolean {
  const { skill } = spell
  if (s.timeMs < (monster.spellReadyAt[index] ?? 0)) return false
  if (skill.spell && hasStatus(monster.status, 'silence')) return false
  return canSee(s.map, monster.position, s.player.position, castRange(skill))
}

function incomingOf(s: Session, monster: MonsterState, effect: MagicDamageEffect | StrikeEffect, magicResist: number): IncomingHit {
  if (effect.kind === 'magic-damage') return { kind: 'magic', damage: rollMagicDamage(s.random, effect.power, 0, magicResist) }
  const { attack, defense, hit, dodge } = monster.kindData
  return { kind: 'physical', attacker: { attack, defense, hit: hit + effect.hitBonus, dodge }, melee: false, damageMultiplier: effect.damageMultiplier }
}

/**
 * 結算一個法術或技能：依「當時」的位置在形狀裡選出敵方目標（aim 是開始施放時鎖定的目標所在格），先玩家再同伴依 id 逐一取亂數。
 * 物理（重擊）走命中、迴避與防禦，魔法傷害走魔法抗性、必中、不吃防禦；狀態看玩家的魔法抗性。
 * 發一則 monster-spell（多目標都在裡面），傷害與狀態另有 attack、status-applied；怪物沒有 MP，也不受冷卻以外的限制。
 */
function resolveSpell(s: Session, state: CharacterState, monster: MonsterState, spell: MonsterSpell, aim: Tile): CharacterState {
  const { effect, name } = spell.skill
  const foes = enemyTargets(s)
  const inside = membersOf(s.map, foes, monster.position, aim, spell.skill.shape ?? singleShape)
  const victims = foes.filter(foe => inside.includes(foe.id))
  const announce = (targets: readonly { readonly target: Actor; readonly damage: number }[]) =>
    emit(s, { type: 'monster-spell', monsterId: monster.id, name, center: centerOf(spell.skill.shape ?? singleShape, monster.position, aim), targets })
  enterCombat(s)
  const { magicResist } = playerStats(s, state)
  if (effect.kind === 'status') {
    const landed = victims.filter(() => s.random() < successChance(effect.successPercent, magicResist, 0))
    announce(landed.map(foe => ({ target: foe.actor, damage: 0 })))
    if (landed.length > 0) inflictOnPlayer(s, effect.status, effect.strength ?? 0, effect.durationMs)
    return state
  }
  if (effect.kind !== 'strike' && effect.kind !== 'magic-damage') throw new Error(`怪物的法術效果不支援（開局已檢查）：${name}`)
  const settled = victims.map(foe => ({ foe, result: resolveIncoming(s, state, incomingOf(s, monster, effect, magicResist)) }))
  announce(settled.filter(({ result }) => result.hit).map(({ foe, result }) => ({ target: foe.actor, damage: result.damage })))
  let current = state
  for (const { foe, result } of settled) {
    emit(s, { type: 'attack', attacker: { kind: 'monster', id: monster.id }, target: foe.actor, hit: result.hit, damage: result.damage, ...(effect.kind === 'magic-damage' ? { magic: true as const } : {}) })
    const hurt = applyHit(s, current, result)
    if (hurt.hp === 0) return die(s, hurt)
    current = hurt
  }
  return current
}

/**
 * 出手時間到的追擊怪的施法：符合條件的法術（castable）依序各抽一次機率，第一個成功的施放，之後照一般出手間隔等下一輪。
 * 有 castMs 的技能先進前搖（發 monster-spell-started、怪物原地等到時間），沒有就當場結算。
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
  const { skill } = chosen.spell
  const ready = spells.map((_, index) => (index === chosen.index ? s.timeMs + chosen.spell.cooldownMs : (monster.spellReadyAt[index] ?? 0)))
  const spent = { ...attacked(monster, s.timeMs), spellReadyAt: ready }
  const aim = tileOf(s.player.position)
  if (skill.castMs === undefined) {
    replaceMonster(s, spent)
    return resolveSpell(s, state, spent, chosen.spell, aim)
  }
  const shape = skill.shape ?? singleShape
  const tiles = areaTiles(s.map, shape, monster.position, aim)
  replaceMonster(s, { ...spent, casting: { spellIndex: chosen.index, endsAt: s.timeMs + skill.castMs, aim, tiles } })
  emit(s, { type: 'monster-spell-started', monsterId: monster.id, name: skill.name, castMs: skill.castMs, shape: { ...shape }, center: centerOf(shape, monster.position, aim), tiles: tiles.map(tile => ({ ...tile })) })
  return state
}

/**
 * 前搖中的一步（monster 帶著 casting，next 是這一步照一般流程算出的怪物，只看它有沒有放棄追擊）：
 * 放棄追擊（玩家進安全區、離太遠）或被沉默（只擋法術）就取消，時間到才結算，其餘時間原地不動。取消不退冷卻。
 */
export function continueCast(s: Session, state: CharacterState, monster: MonsterState, casting: Casting, next: MonsterState): CharacterState {
  const spell = monster.kindData.spells?.[casting.spellIndex]
  if (next.mode !== 'aggro') {
    replaceMonster(s, { ...next, casting: null })
    return state
  }
  if (!spell || (spell.skill.spell && hasStatus(monster.status, 'silence'))) {
    replaceMonster(s, { ...monster, casting: null })
    return state
  }
  if (s.timeMs < casting.endsAt) return state
  const done = { ...attacked(monster, s.timeMs), casting: null }
  replaceMonster(s, done)
  return resolveSpell(s, state, done, spell, casting.aim)
}
