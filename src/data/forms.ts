import type { DamageClass } from './weapons'

/**
 * 形態的技能集規則（見 GLOSSARY「形態」）：block 封鎖職業技能（變身卷軸的形態用），keep 保留（職業覺醒形態用），
 * replace 替換：快捷欄第 n 格改放 skillIds 的第 n 個技能，存檔的快捷欄不動，解除就還原。
 */
export type FormSkillRule =
  | { readonly kind: 'block' }
  | { readonly kind: 'keep' }
  | { readonly kind: 'replace'; readonly skillIds: readonly string[] }

/**
 * 形態給的修正：attackPercent 與增益的近戰傷害百分比同一池相加（以含裝備的傷害算，近戰與遠程都適用）；
 * defense、hpMax、hit（近戰與遠程命中）、dodge 是固定值；attackSpeed、moveSpeed 是速度通道上的百分點（見 speedRules）。
 */
export interface FormModifiers {
  readonly attackPercent?: number
  readonly defense?: number
  readonly hpMax?: number
  readonly hit?: number
  readonly dodge?: number
  readonly attackSpeed?: number
  readonly moveSpeed?: number
}

/** 形態（見 GLOSSARY「形態」）；邏輯以英文 id 為鍵，名稱只放這裡。 */
export interface FormDef {
  readonly name: string
  /** 變身階：道具來源的形態有（變身卷軸只列階不高於它的形態）；職業覺醒形態沒有，不出現在卷軸的選單。 */
  readonly tier?: number
  /** 美術借用的怪物種類 id（src/data/art.ts 的 monsterArt 鍵）。 */
  readonly art: string
  readonly modifiers: FormModifiers
  /** 可用的武器類別：手上武器的傷害類別不在清單裡，武器加成不算、出手視為徒手（防具照算）。 */
  readonly weaponClasses: readonly DamageClass[]
  readonly skillRule: FormSkillRule
}

export type Forms = Readonly<Record<string, FormDef>>

/** 形態的規則表。 */
export interface FormRules {
  /** 各變身階要的最低角色等級，第 n 個是階 n（效率只看形態資料，不隨角色等級縮放；等級只決定選不選得到）。 */
  readonly tierMinLevels: readonly number[]
}

export const formRules: FormRules = {
  tierMinLevels: [1, 15, 27, 41],
}

const combat = ['melee'] as const
const both = ['melee', 'ranged'] as const

/**
 * 變身卷軸的形態：階 1 到 4，每階兩個（偏攻擊與偏機動）；偏機動的可用武器類別含遠程，讓遠程職業每階都有形態可選。道具形態一律封鎖職業技能。
 * 封技期間靠普攻，所以兩類都有攻擊、攻速。燼爪形犧牲防禦換取爆發與追擊速度，第二階起增加防禦與命中，適合貼身迎戰主動怪。
 * 各階修正依平衡回歸校準，寫在形態本身，不隨使用者的等級或職業變動。
 * 職業覺醒形態（舞燼形）沒有變身階、保留職業技能，只由職業技能進入，不出現在卷軸的選單。
 */
export const forms: Forms = {
  'ember-claw': { name: '燼爪形', tier: 1, art: 'ash-wolf', modifiers: { attackPercent: 80, attackSpeed: 25, hit: 8, moveSpeed: 30, defense: -8 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'ash-moth': { name: '灰蛾形', tier: 1, art: 'ember-moth', modifiers: { defense: 4, hpMax: 40, moveSpeed: 40, dodge: 5, attackPercent: 18, attackSpeed: 15, hit: 5 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'scorch-fang': { name: '焦牙形', tier: 2, art: 'cinder-boar', modifiers: { attackPercent: 50, attackSpeed: 30, hit: 10, defense: 15 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'cinder-crow': { name: '燼鴉形', tier: 2, art: 'ember-crow', modifiers: { defense: 6, hpMax: 60, moveSpeed: 25, dodge: 7, attackPercent: 15, attackSpeed: 10 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'rust-talon': { name: '鏽爪形', tier: 3, art: 'rust-claw', modifiers: { attackPercent: 50, attackSpeed: 30, hit: 12, defense: 18 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'ember-gazelle': { name: '焦羚形', tier: 3, art: 'scorch-gazelle', modifiers: { defense: 8, hpMax: 80, moveSpeed: 30, dodge: 9, attackPercent: 15, attackSpeed: 10 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'cinder-titan': { name: '燼巨形', tier: 4, art: 'cinder-giant', modifiers: { attackPercent: 70, attackSpeed: 40, hit: 14, defense: 25 }, weaponClasses: combat, skillRule: { kind: 'block' } },
  'gale-vulture': { name: '風鷲形', tier: 4, art: 'canyon-vulture', modifiers: { defense: 10, hpMax: 100, moveSpeed: 35, dodge: 11, attackPercent: 16, attackSpeed: 20 }, weaponClasses: both, skillRule: { kind: 'block' } },
  'ember-dance': { name: '舞燼形', art: 'glare-bat', modifiers: { attackPercent: 15, attackSpeed: 25, moveSpeed: 15, dodge: 10 }, weaponClasses: combat, skillRule: { kind: 'keep' } },
}
