import type { Classes } from '../data/classes'
import type { Forms } from '../data/forms'
import type { Items } from '../data/items'
import type { MarkGain, Skills } from '../data/skills'
import type { Game } from './game'
import type { GameMap } from './map'
import { createGameWithInventory, noGear, testClasses, testItems, testSkills, wearing, type TestGameOptions } from './test-support'
import type { World } from './world'

const markBrand: MarkGain = { status: 'brand', strength: 5, durationMs: 8000, maxStacks: 5 }
const combo = { status: 'combo', multiplier: 1, perStack: 0.06 } as const
const free = { mpCost: 1, cooldownMs: 0 } as const

/**
 * 連擊與烙痕的測試技能（MP 1、沒有冷卻）：點刺（單體 1 倍、一層連擊、一層烙痕、連擊傷害每層 +6%）、旋斬（自身圓半徑 1、最多 4 隻、整次一層連擊、每個命中的怪一層烙痕）、
 * 三連（三擊各 0.7 倍、三層連擊、每一擊一層烙痕）、突進（位移最多 6 格、被擋住就拒絕、一層連擊）、破綻（0.5 倍、兩層烙痕加減防 20% 六秒、一層連擊）、
 * 連綿（被動：窗口 +2 秒、層數上限 +1）、狂熱（攻速 +20、迴避 +10）、覺醒（進入 40 秒的舞燼形態）、
 * 終曲（要手持迴旋刃與至少三層連擊，1.5 倍加每層烙痕 0.4，舞燼形態中再乘 1.3）。
 */
export const comboSkills: Skills = {
  ...testSkills,
  jab: { name: '點刺', description: '單體連擊技', ...free, statusBonus: combo, comboGain: 1, effect: { kind: 'strike', damageMultiplier: 1, hitBonus: 100, marks: [markBrand] } },
  spin: { name: '旋斬', description: '自身圓連擊技', ...free, shape: { kind: 'self-circle', radius: 1, maxTargets: 4 }, statusBonus: combo, comboGain: 1, effect: { kind: 'strike', damageMultiplier: 0.8, hitBonus: 100, marks: [markBrand] } },
  triple: { name: '三連', description: '三擊', ...free, statusBonus: combo, comboGain: 3, effect: { kind: 'strike', damageMultiplier: 0.7, hitBonus: 100, hits: 3, marks: [markBrand] } },
  lunge: { name: '突進', description: '位移到目標旁', ...free, range: 6, comboGain: 1, effect: { kind: 'dash', distance: 6, needsRoom: true } },
  flaw: { name: '破綻', description: '兩層烙痕加減防', ...free, statusBonus: combo, comboGain: 1, effect: { kind: 'strike', damageMultiplier: 0.5, hitBonus: 100, marks: [{ ...markBrand, stacks: 2 }, { status: 'defense-down', strength: 20, durationMs: 6000 }] } },
  flow: { name: '連綿', description: '被動：連擊窗口加長、層數上限加高', mpCost: 0, cooldownMs: 0, effect: { kind: 'passive', comboWindowMs: 2000, comboMaxStacks: 1 } },
  frenzy: { name: '狂熱', description: '攻速與迴避', mpCost: 1, cooldownMs: 0, effect: { kind: 'buff', durationMs: 20_000, bonuses: { attackSpeed: 20, dodge: 10 } } },
  awaken: { name: '覺醒', description: '進入舞燼形態', ...free, effect: { kind: 'enter-form', formId: 'dancer', durationMs: 40_000 } },
  finale: { name: '終曲', description: '引爆烙痕', ...free, requiresWeapon: ['whirl-blade'], requiresCombo: 3, statusBonus: { status: 'form', formId: 'dancer', multiplier: 1.3 }, effect: { kind: 'strike', damageMultiplier: 1.5, hitBonus: 100, detonate: { status: 'brand', perStackMultiplier: 0.4 } } },
}

/** 測試用的舞燼形態：攻擊 +15%、攻速 +25、移動速度 +15、迴避 +10，保留職業技能。 */
export const comboForms: Forms = {
  dancer: { name: '舞燼', art: 'ash-wolf', modifiers: { attackPercent: 15, attackSpeed: 25, moveSpeed: 15, dodge: 10 }, weaponClasses: ['melee'], skillRule: { kind: 'keep' } },
}

/** 迴旋刃（武器攻擊 4）加上測試道具。 */
export const comboItems: Items = {
  ...testItems,
  whirl: { name: '迴旋刃', kind: 'weapon', slot: 'weapon', weaponType: 'whirl-blade', rarity: 'common', weight: 3, price: 80, bonuses: { weaponAttack: 4 } },
}

const warden = testClasses.warden
/** 測試職業的守爐衛多一個可用的武器類型：迴旋刃。 */
export const comboClasses: Classes = warden ? { ...testClasses, warden: { ...warden, weaponTypes: [...warden.weaponTypes, 'whirl-blade'] } } : testClasses

/** 手持迴旋刃的守爐衛，已學會連擊測試技能（連綿除外，要個別學）。 */
export function createComboGame(place: GameMap | World, options: TestGameOptions = {}, worn: string | null = 'whirl'): Game {
  const learned = Object.keys(comboSkills).filter(id => !(id in testSkills) && id !== 'flow')
  const merged: TestGameOptions = { items: comboItems, classes: comboClasses, forms: comboForms, ...options, skills: { ...comboSkills, ...options.skills }, learned: [...learned, ...(options.learned ?? [])] }
  return createGameWithInventory(place, { gold: 0, pack: [], ...(worn === null ? noGear : wearing({ weapon: worn })) }, merged)
}
