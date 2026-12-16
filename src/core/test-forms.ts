import type { FormDef, FormRules, Forms } from '../data/forms'
import type { Items } from '../data/items'
import type { Skills } from '../data/skills'
import type { Game } from './game'
import type { GameMap } from './map'
import { createGameWithInventory, noGear, testItems, testSkills, type InventoryFixture, type PackFixture, type TestGameOptions } from './test-support'
import type { World } from './world'

const base = { art: 'ash-wolf', weaponClasses: ['melee'], skillRule: { kind: 'block' } } as const satisfies Partial<FormDef>

/**
 * 測試用的形態：猛獸（階 1，攻擊 +20%、攻速 +30）、迅獸（階 1，防禦 +4、最大 HP +40、移動速度 +20、迴避 +5、命中 +3，近戰與遠程武器都能用）、
 * 巨獸（階 2）、神射（階 1，沒有修正、只能用遠程武器）、覺醒（沒有階、保留職業技能，攻擊 +15%、攻速 +25、移動速度 +15、迴避 +10）、
 * 擬態（沒有階、替換：快捷欄第 0 格改放護身）。
 */
export const testForms: Forms = {
  beast: { ...base, name: '猛獸', tier: 1, modifiers: { attackPercent: 20, attackSpeed: 30 } },
  runner: { ...base, name: '迅獸', tier: 1, art: 'ember-moth', modifiers: { defense: 4, hpMax: 40, moveSpeed: 20, dodge: 5, hit: 3 }, weaponClasses: ['melee', 'ranged'] },
  titan: { ...base, name: '巨獸', tier: 2, art: 'cinder-giant', modifiers: { attackPercent: 30, attackSpeed: 40 } },
  marksman: { ...base, name: '神射', tier: 1, modifiers: {}, weaponClasses: ['ranged'] },
  awakened: { ...base, name: '覺醒', modifiers: { attackPercent: 15, attackSpeed: 25, moveSpeed: 15, dodge: 10 }, skillRule: { kind: 'keep' } },
  mimic: { ...base, name: '擬態', modifiers: {}, skillRule: { kind: 'replace', skillIds: ['guard'] } },
}

/** 階 1 任何等級、階 2 要 5 級、階 3 要 10 級、階 4 要 20 級。 */
export const testFormRules: FormRules = { tierMinLevels: [1, 5, 10, 20] }

/** 測試用的變身卷軸（持續 60 秒）：一階、二階，以及不是變身用的回城卷軸沿用 testItems。 */
export const formItems: Items = {
  ...testItems,
  scrollOne: { name: '一階變身卷軸', kind: 'consumable', rarity: 'common', weight: 0.1, price: 20, use: { kind: 'transform', tier: 1, durationMs: 60_000 } },
  scrollTwo: { name: '二階變身卷軸', kind: 'consumable', rarity: 'uncommon', weight: 0.1, price: 40, use: { kind: 'transform', tier: 2, durationMs: 60_000 } },
}

/** 進入覺醒形態的職業技能（MP 1、持續 30 秒）；搭配護身（防禦）、重擊與激勵等測試技能一起用。 */
export const formSkills: Skills = {
  ...testSkills,
  awaken: { name: '覺醒', description: '進入覺醒形態', mpCost: 1, cooldownMs: 0, effect: { kind: 'enter-form', formId: 'awakened', durationMs: 30_000 } },
  mask: { name: '擬態術', description: '進入擬態形態', mpCost: 1, cooldownMs: 0, effect: { kind: 'enter-form', formId: 'mimic', durationMs: 30_000 } },
}

/** 背包裡預設有的東西：兩張一階卷軸、一張二階卷軸、兩瓶傷藥。 */
const defaultPack: readonly PackFixture[] = [
  { itemId: 'scrollOne', quantity: 2 },
  { itemId: 'scrollTwo', quantity: 1 },
  { itemId: 'tonic', quantity: 2 },
]

/** 帶測試形態、變身卷軸與進入形態技能（已學會）的遊戲；pack 與身上裝備可以替換。 */
export function createFormGame(place: GameMap | World, options: TestGameOptions = {}, inventory: { readonly pack?: readonly PackFixture[]; readonly worn?: Pick<InventoryFixture, 'equipment' | 'ammo'> } = {}): Game {
  const merged: TestGameOptions = { forms: testForms, formRules: testFormRules, items: formItems, ...options, skills: { ...formSkills, ...options.skills }, learned: ['awaken', 'mask', ...(options.learned ?? [])] }
  return createGameWithInventory(place, { gold: 0, pack: inventory.pack ?? defaultPack, ...(inventory.worn ?? noGear) }, merged)
}

/** 用卷軸進入形態：回傳指令結果。 */
export function transform(game: Game, scroll: string, formId?: string) {
  return game.dispatch({ type: 'use-item', itemId: scroll, ...(formId === undefined ? {} : { formId }) })
}
