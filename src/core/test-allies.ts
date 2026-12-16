import type { Skills } from '../data/skills'
import type { Game } from './game'
import { parseMap, type GameMap } from './map'
import type { GameEvent } from './events'
import { cast, createCompanionGame } from './test-companions'
import { collectUntil, monsterKind, scriptedRandom, type InventoryFixture, type TestGameOptions } from './test-support'
import type { World } from './world'

const free = { mpCost: 1, cooldownMs: 0 } as const

/**
 * 友方技能、號令、喚歸、嘲諷與可堆疊狀態的測試技能（MP 1、沒有冷卻）：敷藥（單體治療）、鼓舞（單體增益）、護罩（單體護盾）、
 * 庇護（友方圓：半徑 3、最多 3 個）、雙庇護（最多 2 個）、護罩圈（友方圓護盾）、號令（令同伴攻擊並加攻擊 50%）、喚歸、增幅（同伴強化 +50%，3 秒）、
 * 引火（半徑 5、2 秒）、泥沼（減速 60）、疾風（出手速度 +100）、烈風（出手速度 +150）、疊緩（減速每層 10%、最多 3 層）。
 */
export const allySkills: Skills = {
  salve: { name: '敷藥', description: '單體治療', ...free, beneficiary: 'ally', effect: { kind: 'heal', amount: 20 } },
  fervor: { name: '鼓舞', description: '單體增益', ...free, beneficiary: 'ally', effect: { kind: 'buff', durationMs: 5000, meleeDamagePercent: 50 } },
  shieldOne: { name: '護罩', description: '單體護盾', ...free, beneficiary: 'ally', effect: { kind: 'shield', durationMs: 5000, amount: 12 } },
  bastion: { name: '庇護', description: '友方圓：防禦 +4、減傷 +8', ...free, beneficiary: 'ally', shape: { kind: 'self-circle', radius: 3, maxTargets: 3 }, effect: { kind: 'buff', durationMs: 5000, bonuses: { defense: 4, damageReduction: 8 } } },
  bastionPair: { name: '雙庇護', description: '友方圓，最多兩個', ...free, beneficiary: 'ally', shape: { kind: 'self-circle', radius: 3, maxTargets: 2 }, effect: { kind: 'buff', durationMs: 5000, bonuses: { defense: 4 } } },
  shieldRing: { name: '護罩圈', description: '友方圓護盾', ...free, beneficiary: 'ally', shape: { kind: 'self-circle', radius: 3, maxTargets: 5 }, effect: { kind: 'shield', durationMs: 5000, amount: 12 } },
  warcry: { name: '號令', description: '全部同伴攻擊鎖定的目標', ...free, effect: { kind: 'rally', buff: { kind: 'buff', durationMs: 10_000, meleeDamagePercent: 50 } } },
  regroup: { name: '喚歸', description: '全部同伴回到身邊', ...free, effect: { kind: 'recall' } },
  empower: { name: '增幅', description: '同伴強化 +50%', ...free, effect: { kind: 'buff', durationMs: 3000, bonuses: { companionPowerPct: 50 } } },
  taunt: { name: '引火', description: '半徑 5 的嘲諷', ...free, range: 6, shape: { kind: 'self-circle', radius: 5, maxTargets: 8 }, effect: { kind: 'status', status: 'taunt', target: 'enemy', durationMs: 2000, successPercent: 100 } },
  haste100: { name: '疾風', description: '出手速度 +100', ...free, effect: { kind: 'buff', durationMs: 60_000, bonuses: { attackSpeed: 100 } } },
  haste150: { name: '烈風', description: '出手速度 +150（超過上限）', ...free, effect: { kind: 'buff', durationMs: 60_000, bonuses: { attackSpeed: 150 } } },
  bog: { name: '泥沼', description: '減速 60，持續 20 秒', ...free, range: 6, effect: { kind: 'status', status: 'slow', target: 'enemy', durationMs: 20_000, strength: 60, successPercent: 100 } },
  stackSlow: { name: '疊緩', description: '減速每層 10%，最多 3 層', ...free, range: 6, effect: { kind: 'status', status: 'slow', target: 'enemy', durationMs: 4000, strength: 10, successPercent: 100, maxStacks: 3 } },
}

/** 帶同伴資料、召喚技能與友方技能（都已學會）的遊戲；1 級就有 5 格名額，方便一次召多隻。 */
export function createAllyGame(place: GameMap | World, options: TestGameOptions = {}, inventory?: InventoryFixture): Game {
  return createCompanionGame(place, { companionSlotRules: { table: [{ fromLevel: 1, slots: 5 }], hardCap: 6 }, ...options, skills: { ...allySkills, ...options.skills }, learned: [...Object.keys(allySkills), ...(options.learned ?? [])] }, inventory)
}

/** 把技能放上快捷欄第 slot 格再使用；ally 是友方技能指定的對象（同伴編號或 'self'）。 */
export function castOn(game: Game, skillId: string, ally?: number | 'self', slot = 0) {
  game.dispatch({ type: 'set-hotbar', slot, entry: { kind: 'skill', skillId } })
  return game.dispatch({ type: 'use-hotbar', slot, ...(ally === undefined ? {} : { ally }) })
}

const companionHits = (events: readonly GameEvent[]) => events.flatMap(event => (event.type === 'attack' && event.attacker.kind === 'companion' && event.hit ? [event.damage] : []))

/**
 * 召一隻護衛去打一隻打不死、幾乎不出手的木樁（防禦 0），跑到護衛第一次命中並回傳傷害；prepare 在護衛出現之後、下令之前執行。
 */
export function firstCompanionHit(prepare: (game: Game) => void): number | undefined {
  const dummy = monsterKind({ maxHp: 9000, attackIntervalMs: 600_000, defense: 0 })
  const game = createAllyGame(parseMap(['.'.repeat(6)], { x: 0, y: 0 }, [{ kind: 'dummy', at: { x: 3, y: 0 } }]), { monsterKinds: { dummy }, random: scriptedRandom(0.5) })
  cast(game, 'conjure', 5)
  prepare(game)
  game.dispatch({ type: 'companion-command', companionId: 1, order: { kind: 'attack', monsterId: 1 } })
  return companionHits(collectUntil(game, found => companionHits(found).length > 0))[0]
}
