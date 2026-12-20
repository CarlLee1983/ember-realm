import type { MonsterSpell } from '../data/monsters'
import type { MagicDamageEffect, SkillDef, StrikeEffect } from '../data/skills'
import type { CharacterState } from './character'
import { rollMagicDamage } from './combat'
import { applyOnCompanion, resolveOnCompanion } from './companion-defense'
import { applyHit, resolveIncoming } from './defense'
import type { Actor } from './events'
import type { IncomingHit } from './hit'
import { areaTiles, centerOf, membersOf, singleShape } from './area'
import { blocksSightAt, inSafeZone, tileOf, type GameMap, type Point, type Tile } from './map'
import { attacked, type Casting, type MonsterState } from './monsters'
import { emit, enterCombat, playerStats, replaceMonster, type Session } from './session'
import { canSee, lineTiles } from './sight'
import { hasStatus, successChance } from './status'
import { inflictOnPlayer } from './status-effects'
import { die } from './travel'

const playerActor: Actor = { kind: 'player' }
/** 範圍選取裡玩家的編號；同伴用自己的編號（從 1 起），所以一樣近時玩家排在前面。 */
const playerId = 0

/** 施放的射程（格）：沒給就是自身圓的半徑（目標進了圈子才放）。 */
function castRange(skill: SkillDef): number {
  return skill.range ?? (skill.shape?.kind === 'self-circle' ? skill.shape.radius : 1)
}

/** 這個法術現在放得出來：冷卻好了、沒被沉默擋住（法術才擋）、目標（玩家或鎖定的同伴）在射程內而且看得到。 */
function castable(s: Session, monster: MonsterState, spell: MonsterSpell, index: number, target: Point): boolean {
  const { skill } = spell
  if (s.timeMs < (monster.spellReadyAt[index] ?? 0)) return false
  if (skill.spell && hasStatus(monster.status, 'silence')) return false
  return canSee(s.map, monster.position, target, castRange(skill))
}

function incomingOf(s: Session, monster: MonsterState, effect: MagicDamageEffect | StrikeEffect, magicResist: number): IncomingHit {
  if (effect.kind === 'magic-damage') return { kind: 'magic', damage: rollMagicDamage(s.random, effect.power, 0, magicResist) }
  const { attack, defense, hit, dodge } = monster.kindData
  return { kind: 'physical', attacker: { attack, defense, hit: hit + effect.hitBonus, dodge }, melee: false, damageMultiplier: effect.damageMultiplier }
}

/**
 * 結算一個法術或技能：依「當時」的位置判斷玩家與同伴（已出現的）是否在形狀裡（aim 是開始施放時鎖定的目標所在格）；不在就落空，不取亂數。
 * 物理（重擊）走命中、迴避與防禦，魔法傷害走魔法抗性（同伴沒有魔法抗性）、必中、不吃防禦，依到中心的距離（一樣近玩家先）逐一結算；
 * 狀態只看玩家的魔法抗性，同伴不吃控制與持續傷害。
 * 發一則 monster-spell（targets 只有命中或中招的對象，落空為空陣列），傷害與狀態另有 attack、status-applied；怪物沒有 MP，也不受冷卻以外的限制。
 */
function resolveSpell(s: Session, state: CharacterState, monster: MonsterState, spell: MonsterSpell, aim: Tile, tiles?: readonly Tile[]): CharacterState {
  const { effect, name } = spell.skill
  const shape = spell.skill.shape ?? singleShape
  const bodies = [{ id: playerId, ...s.player.position }, ...s.companions.filter(companion => companion.placed).map(companion => ({ id: companion.id, ...companion.position }))]
  const contacts = tiles && new Map<number, { step: number; length: number }>()
  const exposed = tiles && contacts ? bodies.filter(body => {
    const at = tileOf(body)
    const index = tiles.findIndex(tile => tile.x === at.x && tile.y === at.y)
    if (index < 0) return false
    contacts.set(body.id, { step: index + 1, length: tiles.length })
    return true
  }) : bodies
  const caught = membersOf(s.map, exposed, monster.position, aim, shape)
  const announce = (targets: readonly { readonly target: Actor; readonly damage: number }[]) => emit(s, { type: 'monster-spell', monsterId: monster.id, name, center: centerOf(shape, monster.position, aim), targets, ...(tiles && { tiles }) })
  if (monster.target === null) enterCombat(s)
  const { magicResist } = playerStats(s, state)
  if (effect.kind === 'status') {
    const landed = caught.includes(playerId) && s.random() < successChance(effect.successPercent, magicResist, 0)
    announce(landed ? [{ target: playerActor, damage: 0 }] : [])
    if (landed) inflictOnPlayer(s, effect.status, effect.strength ?? 0, effect.durationMs)
    return state
  }
  if (effect.kind !== 'strike' && effect.kind !== 'magic-damage') throw new Error(`怪物的法術效果不支援（開局已檢查）：${name}`)
  const struck = caught.flatMap(id => {
    const companion = id === playerId ? undefined : s.companions.find(other => other.id === id)
    if (id === playerId) return [{ actor: playerActor, companion, result: resolveIncoming(s, state, incomingOf(s, monster, effect, magicResist)) }]
    return companion ? [{ actor: { kind: 'companion', id } satisfies Actor, companion, result: resolveOnCompanion(s, companion, incomingOf(s, monster, effect, 0)) }] : []
  })
  announce(struck.filter(({ result }) => result.hit).map(({ actor, result }) => ({ target: actor, damage: result.damage })))
  let current = state
  for (const { actor, companion, result } of struck) {
    const lineHit = contacts?.get(companion?.id ?? playerId)
    emit(s, { type: 'attack', attacker: { kind: 'monster', id: monster.id }, target: actor, hit: result.hit, damage: result.damage,
      ...(effect.kind === 'magic-damage' ? { magic: true as const } : {}), ...(lineHit && { lineHit }) }, result.absorbed)
    if (companion) applyOnCompanion(s, companion, result)
    else current = applyHit(s, current, result)
  }
  return current.hp === 0 ? die(s, current) : current
}

/** 一格寬的魔法吐息沿視線格線延伸，遇牆、邊界或安全區就停。物理穿刺仍用一般範圍規則。 */
function breathLine(skill: SkillDef) {
  const { shape } = skill
  return skill.effect.kind === 'magic-damage' && shape?.kind === 'line' && shape.width === 1 ? shape : undefined
}

function breathTiles(map: GameMap, from: Tile, aim: Tile, length: number): readonly Tile[] {
  const end = { x: from.x + (aim.x - from.x) * length, y: from.y + (aim.y - from.y) * length }
  const ray = lineTiles(from, end).slice(0, length)
  const stop = ray.findIndex(tile => blocksSightAt(map, tile) || inSafeZone(map, tile))
  return stop < 0 ? ray : ray.slice(0, stop)
}

/**
 * 出手時間到的追擊怪的施法：符合條件的法術（castable）依序各抽一次機率，第一個成功的施放，之後照一般出手間隔等下一輪。
 * 有 castMs 的技能先進前搖（發 monster-spell-started、怪物原地等到時間），沒有就當場結算。
 * 都沒成功而這一步沒有普通攻擊可打（還在走近）時，也等到下一個出手間隔再抽，避免每一步都重抽。
 * 回傳 null 表示這一步沒有施法也沒有等待，由呼叫端照一般流程處理（打普通攻擊或移動）；怪物狀態已放回場上時回傳玩家狀態。
 */
export function monsterCast(s: Session, state: CharacterState, monster: MonsterState, canStrikeNow: boolean, target: Point, opening = false): CharacterState | null {
  const spells = monster.kindData.spells ?? []
  if (monster.mode !== 'aggro' || (!opening && s.timeMs < monster.nextAttackAt)) return null
  const aim = tileOf(target)
  const options = spells.flatMap((spell, index) => {
    if ((opening && !spell.opening) || !castable(s, monster, spell, index, target)) return []
    const line = breathLine(spell.skill)
    const tiles = line && breathTiles(s.map, tileOf(monster.position), aim, line.length)
    return tiles?.length === 0 ? [] : [{ spell, index, tiles }]
  })
  if (options.length === 0) return null
  const chosen = options.find(({ spell }) => s.random() < spell.chance)
  if (!chosen) {
    if (opening || canStrikeNow) return null
    replaceMonster(s, attacked(monster, s.timeMs))
    return state
  }
  const { skill } = chosen.spell
  const ready = spells.map((_, index) => (index === chosen.index ? s.timeMs + chosen.spell.cooldownMs : (monster.spellReadyAt[index] ?? 0)))
  const spent = { ...attacked(monster, s.timeMs), spellReadyAt: ready }
  if (skill.castMs === undefined) {
    replaceMonster(s, spent)
    return resolveSpell(s, state, spent, chosen.spell, aim, chosen.tiles)
  }
  const shape = skill.shape ?? singleShape
  const tiles = chosen.tiles ?? areaTiles(s.map, shape, monster.position, aim)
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
  return resolveSpell(s, state, done, spell, casting.aim, breathLine(spell.skill) ? casting.tiles : undefined)
}
