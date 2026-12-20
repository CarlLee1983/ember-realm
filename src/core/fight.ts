import type { MarkGain } from '../data/skills'
import type { OnHitStatus } from '../data/status'
import { grantExperience, levelCap, pointsForReaching, type CharacterState, type DerivedStats } from './character'
import { meleeStats, rollAttack, type CombatStats } from './combat'
import type { DamageClass } from '../data/weapons'
import { applyHit, resolveIncoming } from './defense'
import { playerWeapon } from './form-gear'
import { activePassives, learnedPassives, type ActivePassives } from './passives'
import { dropLoot } from './ground-items'
import { attacked, damaged, freeTileNear, provoke, seesThroughStealthOf, spawnMonster, speedFactor, type MonsterState } from './monsters'
import { startBossTimer, startMonsterTimer } from './bosses'
import { applyOnCompanion, resolveOnCompanion } from './companion-defense'
import { occupiedTiles, type CompanionState } from './companions'
import { applyMarks, brandedDamage, defenderOf } from './marks'
import { monsterTurn } from './monster-ai'
import { aimOf, chooseTarget } from './monster-target'
import { continueCast, monsterCast } from './monster-spells'
import { adjustReputation } from './reputation'
import { scaledExp } from './rates'
import { recordKill } from './quests'
import { classOf, clearPendingSkill, emit, enterCombat, playerStats, replaceMonster, type Session } from './session'
import { applyOnHit, inflictOnMonster, statusLands, wakeMonster } from './status-effects'
import { hasStatus, isControlled } from './status'
import { distancePerStep, STEP_MS } from './timing'
import { die } from './travel'

const noPassives: ActivePassives = { reactionChanceBonus: 0, damagePercent: 0, onHit: [], doubleDamageChances: [], comboWindowMs: 0, comboMaxStacks: 0 }

/** 擊殺的聲望加減（與擊殺經驗同一個歸屬判定；不受倍率影響）；數值確實改變才發事件。 */
function gainReputation(s: Session, state: CharacterState, amount: number): CharacterState {
  const { state: next, change } = adjustReputation(state, s.reputationRules, amount)
  if (change) emit(s, { type: 'reputation-changed', ...change })
  return next
}

/** 經驗入帳：升級發 level-up（含給點）與 save-due；announce 為 false 時不發 exp-gained（祭司復原有自己的事件）。 */
export function gainExperience(s: Session, state: CharacterState, amount: number, announce = true): CharacterState {
  const gain = grantExperience(state, amount, classOf(s, state))
  if (announce && gain.credited > 0) emit(s, { type: 'exp-gained', amount: gain.credited })
  for (const newLevel of gain.levelsReached) emit(s, { type: 'level-up', newLevel, pointsGained: pointsForReaching(newLevel, state.highestLevel) })
  if (gain.levelsReached.includes(levelCap)) emit(s, { type: 'level-cap-reached' })
  if (gain.levelsReached.length > 0) emit(s, { type: 'save-due' })
  return gain.state
}

export function kill(s: Session, monster: MonsterState, state: CharacterState): CharacterState {
  s.hitReactions?.monsters.delete(monster.id)
  s.monsters = s.monsters.filter(other => other.id !== monster.id)
  const { kindData } = monster
  if (s.pendingSkill?.monsterId === monster.id) clearPendingSkill(s)
  if (s.target === monster.id) s.target = null
  emit(s, { type: 'killed', monsterId: monster.id })
  recordKill(s, monster.kind)
  if (kindData.boss) startBossTimer(s, monster, kindData.boss)
  else startMonsterTimer(s, monster, kindData.respawnMs)
  const gained = gainExperience(s, state, scaledExp(monster.kindData.exp, s.rates))
  dropLoot(s, monster, gained)
  return gainReputation(s, gained, monster.kindData.reputation)
}

/** 玩家出手（普攻與重擊類技能）的戰鬥數值：手上武器的傷害類別決定用近戰或遠程那一組，徒手是近戰。 */
export function offenseStats(damageClass: DamageClass, stats: DerivedStats): CombatStats {
  return damageClass === 'ranged' ? { attack: stats.rangedDamage, defense: stats.defense, hit: stats.rangedHit, dodge: stats.dodge } : meleeStats(stats)
}

/** 現在手上武器的傷害類別對應的出手數值。 */
export function playerOffense(s: Session, state: CharacterState): CombatStats {
  return offenseStats(playerWeapon(s).damageClass, playerStats(s, state))
}

/** 一次出手的附帶：遠程武器（事件據此帶 ranged 標記）、彈藥命中後依機率附帶的狀態、耗血重擊加在傷害上的固定值、命中後必掛的標記（烙痕、減防）。 */
export interface Shot {
  readonly skillId?: string
  readonly ranged?: boolean
  readonly onHit?: OnHitStatus
  readonly flatDamage?: number
  readonly marks?: readonly MarkGain[]
}

/** 怪物受到一次傷害：被激怒、睡眠被叫醒；打倒時結算經驗與掉寶。回傳結算後的玩家狀態，與還活著的怪物（打倒了為 null，呼叫端負責放回場上）。 */
export function damageMonster(s: Session, state: CharacterState, monster: MonsterState, damage: number): { readonly state: CharacterState; readonly monster: MonsterState | null } {
  const hurt = damage > 0 ? wakeMonster(s, damaged(provoke(monster, s.timeMs), damage)) : provoke(monster, s.timeMs)
  return hurt.hp <= 0 ? { state: kill(s, hurt, state), monster: null } : { state, monster: hurt }
}

/** 目前條件成立的被動（亡命、附毒、雙持）；沒有學過被動就不查 HP 與武器。 */
function offensePassives(s: Session, state: CharacterState): ActivePassives {
  const passives = learnedPassives(s.skills, s.learned)
  if (passives.length === 0) return noPassives
  return activePassives(passives, { hp: state.hp, hpMax: playerStats(s, state).hpMax, weaponType: playerWeapon(s).typeId })
}

/**
 * 玩家對怪物出一次物理手（普攻或技能）：算命中與傷害，傷害乘 damageMultiplier、加耗血傷害；怪物被激怒，打倒時結算。
 * 亂數順序：命中、傷害浮動，命中後才取被動的附毒機率（免疫的不取）與雙倍傷害機率（沒有被動就不取），
 * 打中而且沒死時，彈藥的附帶狀態再依機率生效，標記（不取亂數）最後掛上。亡命與烙痕的傷害加成在雙倍之前算，減防算在怪物的防禦上。
 */
export function hitMonster(s: Session, state: CharacterState, monster: MonsterState, attacker: CombatStats, damageMultiplier = 1, shot: Shot = {}): CharacterState {
  enterCombat(s)
  const passives = offensePassives(s, state)
  const roll = rollAttack(s.random, attacker, defenderOf(monster))
  const poisons = roll.hit ? passives.onHit.filter(onHit => statusLands(s, monster, onHit.status, onHit.chance * 100)) : []
  const doubled = roll.hit && passives.doubleDamageChances.map(chance => s.random() < chance).includes(true)
  const struck = roll.hit ? Math.round(roll.damage * damageMultiplier) + (shot.flatDamage ?? 0) : 0
  const boosted = Math.round((struck * (100 + passives.damagePercent)) / 100)
  const branded = brandedDamage(monster, boosted)
  const damage = doubled ? branded * 2 : branded
  emit(s, { type: 'attack', attacker: { kind: 'player' }, target: { kind: 'monster', id: monster.id }, hit: roll.hit, damage, ...(shot.skillId !== undefined ? { skillId: shot.skillId } : {}), ...(shot.ranged ? { ranged: true as const } : {}) })
  const result = damageMonster(s, state, monster, damage)
  if (!result.monster) return result.state
  const afflicted = poisons.reduce((current, onHit) => inflictOnMonster(s, current, onHit.status, onHit.strength ?? 0, onHit.durationMs), result.monster)
  const marked = roll.hit && shot.onHit ? applyOnHit(s, afflicted, shot.onHit) : afflicted
  replaceMonster(s, roll.hit && shot.marks ? applyMarks(s, marked, shot.marks) : marked)
  return result.state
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

/** 怪物打同伴：與打玩家同一個受擊結算（命中、迴避、防禦、護盾），事件的對象是同伴；不算玩家的戰鬥。 */
function monsterAttackCompanion(s: Session, monster: MonsterState, companion: CompanionState) {
  replaceMonster(s, attacked(monster, s.timeMs))
  const ranged = (monster.kindData.range ?? 1) > 1
  const result = resolveOnCompanion(s, companion, { kind: 'physical', attacker: monster.kindData, melee: !ranged })
  emit(s, { type: 'attack', attacker: { kind: 'monster', id: monster.id }, target: { kind: 'companion', id: companion.id }, hit: result.hit, damage: result.damage, ...(ranged ? { ranged: true as const } : {}) }, result.absorbed)
  applyOnCompanion(s, companion, result)
}

/** 怪物的普通攻擊：近戰貼身，遠程（kindData.range 大於 1）從射程邊緣出手；遠程不觸發反應效果（反擊只對近戰），事件帶 ranged。 */
function monsterAttack(s: Session, state: CharacterState, monster: MonsterState): CharacterState {
  replaceMonster(s, attacked(monster, s.timeMs))
  enterCombat(s)
  const ranged = (monster.kindData.range ?? 1) > 1
  const result = resolveIncoming(s, state, { kind: 'physical', attacker: monster.kindData, melee: !ranged })
  emit(s, { type: 'attack', attacker: { kind: 'monster', id: monster.id }, target: { kind: 'player' }, hit: result.hit, damage: result.damage, ...(ranged ? { ranged: true as const } : {}) }, result.absorbed)
  const hurt = applyHit(s, state, result)
  if (hurt.hp === 0) return die(s, hurt)
  return result.counter === null ? hurt : counterStrike(s, hurt, monster.id, result.counter)
}

/**
 * 怪物的一步：無法行動就原地不動、出手計時跟著暫停；減速的怪物移動與出手間隔都變慢。
 * 前搖中的怪物只等結算或取消（見 continueCast）；追擊中出手時間到了，會施法的怪先看法術（見 monsterCast），沒有施法才打普通攻擊或移動。無法行動也取消前搖。
 * 追擊的對象是玩家或同伴（見 chooseTarget）；隱身只對以玩家為對象的追擊有用。
 */
export function monsterAct(s: Session, state: CharacterState, current: MonsterState): CharacterState {
  if (isControlled(current.status)) {
    replaceMonster(s, { ...current, casting: null, nextAttackAt: current.nextAttackAt + STEP_MS })
    return state
  }
  const monster = chooseTarget(s, current)
  const held = s.timeMs <= (s.hitReactions?.monsters.get(monster.id)?.until ?? -1)
  const aim = aimOf(s, monster)
  const speed = speedFactor(monster)
  const playerHidden = aim.companion === null && hasStatus(s.playerStatus, 'stealth') && !seesThroughStealthOf(monster.kindData)
  const turn = monsterTurn(monster, {
    held: held || monster.casting !== null, monsters: s.monsters, companions: s.companions,
    map: s.map, pathfinder: s.monsterPathfinder, player: s.player, target: aim.point,
    timeMs: s.timeMs, stepDistance: base => distancePerStep(base * speed), playerHidden,
  })
  if (turn.makeWay) replaceMonster(s, turn.makeWay)
  if (monster.casting) return continueCast(s, state, monster, monster.casting, turn.monster)
  if (held) {
    replaceMonster(s, turn.monster)
    return state
  }
  if (monster.openingReady && turn.monster.mode === 'aggro') {
    // 玩家或同伴先出手時，這一步的追擊可能已算出位移。開場技仍從移動前的位置起手。
    const opener = { ...turn.monster, openingReady: false, position: monster.position, route: [], chaseGoal: null }
    const cast = monsterCast(s, state, opener, false, aim.point, true)
    if (cast) return cast
    replaceMonster(s, { ...turn.monster, openingReady: false })
    return state
  }
  const cast = monster.kindData.spells ? monsterCast(s, state, turn.monster, turn.attack, aim.point) : null
  if (cast) return cast
  if (turn.attack && aim.companion) {
    monsterAttackCompanion(s, turn.monster, aim.companion)
    return state
  }
  if (turn.attack) return monsterAttack(s, state, turn.monster)
  replaceMonster(s, turn.monster)
  return state
}

/** 重生時間到的怪物回到生成點；生成點被佔住就找附近最近的空格，半徑內都沒有就下一步再試。 */
export function respawnDue(s: Session) {
  for (const entry of s.respawns.filter(({ at }) => s.timeMs >= at)) {
    const spawn = s.map.monsterSpawns[entry.id - 1]
    const at = spawn && freeTileNear(s.map, spawn.at, occupiedTiles(s), s.monsterPathfinder)
    if (!at) continue
    s.monsters = [...s.monsters, spawnMonster(s.map, s.monsterKinds, entry.id - 1, at)].sort((a, b) => a.id - b.id)
    s.respawns = s.respawns.filter(other => other !== entry)
    emit(s, { type: 'monster-respawned', monsterId: entry.id })
  }
}
