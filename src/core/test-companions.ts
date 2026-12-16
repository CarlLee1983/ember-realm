import type { CompanionKind, CompanionKinds, CompanionRules, CompanionSlotRules } from '../data/companions'
import type { HireEntries, HireRules } from '../data/mercenaries'
import type { Skills } from '../data/skills'
import type { Game } from './game'
import type { GameMap } from './map'
import { createGameWithCharacter, createGameWithInventory, statusSkillIds, testSkills, type InventoryFixture, type TestGameOptions } from './test-support'
import type { World } from './world'

const base = {
  attack: 12,
  defense: 2,
  hit: 30,
  dodge: 0,
  attackIntervalMs: 1000,
  moveSpeed: 5,
  sightRange: 8,
  leashRange: 10,
  art: 'ash-beetle',
  slots: 1,
  onOwnerDeath: 'dismiss',
  growth: { hp: 2, attack: 1, defense: 0, hit: 0, dodge: 0 },
} as const

/** 測試用的同伴種類：護衛（1 級 HP 40、攻擊 13、近戰）、弓衛（射程 4）、壯衛（佔 2 格）、傭衛（玩家死亡保留）、蝸衛（移動速度 1）。 */
export const testCompanionKinds: CompanionKinds = {
  guard: { ...base, name: '護衛', maxHp: 38 },
  archer: { ...base, name: '弓衛', maxHp: 28, range: 4 },
  brute: { ...base, name: '壯衛', maxHp: 58, slots: 2 },
  hireling: { ...base, name: '傭衛', maxHp: 38, onOwnerDeath: 'keep' },
  snail: { ...base, name: '蝸衛', maxHp: 38, moveSpeed: 1 },
  sellsword: { ...base, name: '傭劍', maxHp: 38, onOwnerDeath: 'keep' },
  bowhand: { ...base, name: '傭弓', maxHp: 28, range: 4, onOwnerDeath: 'keep' },
  veteran: { ...base, name: '老兵', maxHp: 88, onOwnerDeath: 'keep' },
} satisfies Record<string, CompanionKind>

export const testCompanionRules: CompanionRules = { followDistance: 2, teleportDistance: 8, spawnSearchRadius: 3, regenIntervalMs: 5000, regenPercent: 5 }

export const testHireRules: HireRules = { limit: 1 }

/** 傭劍 100 金幣 60 秒（1 級可雇）、傭弓 150 金幣 90 秒（遠程）、老兵 400 金幣 120 秒（5 級才能雇）。 */
export const testHireEntries: HireEntries = {
  blade: { kind: 'sellsword', stance: 'melee', tier: 1, minLevel: 1, price: 100, durationMs: 60_000 },
  bow: { kind: 'bowhand', stance: 'ranged', tier: 1, minLevel: 1, price: 150, durationMs: 90_000 },
  veteran: { kind: 'veteran', stance: 'melee', tier: 2, minLevel: 5, price: 400, durationMs: 120_000 },
}

/** 1 級 2 格、10 級 3 格、20 級 5 格，硬上限 6。 */
export const testSlotRules: CompanionSlotRules = {
  table: [
    { fromLevel: 1, slots: 2 },
    { fromLevel: 10, slots: 3 },
    { fromLevel: 20, slots: 5 },
  ],
  hardCap: 6,
}

const summonOf = (name: string, companionKind: string, count: number, durationMs: number, overrides: Partial<Skills[string]> = {}): Skills[string] => ({
  name,
  description: name,
  mpCost: 5,
  cooldownMs: 0,
  spell: true,
  effect: { kind: 'summon', companionKind, count, durationMs, power: 'caster-level' },
  ...overrides,
})

/** 召喚技能：召護衛（60 秒）、召三護衛（佔 3 格）、召壯衛（佔 2 格）、召弓衛、召傭衛、召蝸衛、召三傭衛（佔 3 格）、短暫護衛（3 秒）。 */
export const summonSkills: Skills = {
  conjure: summonOf('召護衛', 'guard', 1, 60_000),
  legion: summonOf('召三護衛', 'guard', 3, 60_000),
  titan: summonOf('召壯衛', 'brute', 1, 60_000),
  bowman: summonOf('召弓衛', 'archer', 1, 60_000),
  mercenary: summonOf('召傭衛', 'hireling', 1, 60_000),
  slowpoke: summonOf('召蝸衛', 'snail', 1, 60_000),
  warband: summonOf('召傭兵團', 'hireling', 3, 60_000),
  brief: summonOf('短暫護衛', 'guard', 1, 3000),
}

/** 帶同伴資料與召喚技能（已學會）的遊戲；給 inventory 就經存檔讀入背包與裝備。 */
export function createCompanionGame(place: GameMap | World, options: TestGameOptions = {}, inventory?: InventoryFixture): Game {
  const merged: TestGameOptions = {
    companionKinds: testCompanionKinds,
    companionRules: testCompanionRules,
    companionSlotRules: testSlotRules,
    hireEntries: testHireEntries,
    hireRules: testHireRules,
    ...options,
    skills: { ...testSkills, ...summonSkills, ...options.skills },
    learned: [...Object.keys(summonSkills), ...statusSkillIds, ...(options.learned ?? [])],
  }
  return inventory ? createGameWithInventory(place, inventory, merged) : createGameWithCharacter(place, merged)
}

/** 把技能放上快捷欄第 slot 格再使用。 */
export function cast(game: Game, skillId: string, slot = 0) {
  game.dispatch({ type: 'set-hotbar', slot, entry: { kind: 'skill', skillId } })
  return game.dispatch({ type: 'use-hotbar', slot })
}
