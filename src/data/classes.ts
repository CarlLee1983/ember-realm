import type { AttributeKey, Attributes, Breakpoints, DerivedStatKey } from './character'
import type { ArmorMaterial } from './equipment'
import type { StarterKit } from './starter-kit'

/** 職業技能清單的一項：這個職業學這個技能要到幾級；同一個技能在不同職業可以有不同的最低學習等級。 */
export interface ClassSkill {
  readonly skillId: string
  /** 最低學習等級；技能書達到這一級才學得會。 */
  readonly minLevel: number
  /** 起手技能：建角時直接學會，不需要技能書。 */
  readonly starter?: true
}

/** 職業（見 GLOSSARY「職業」）：成長、裝備限制、可學技能與起始配備。 */
export interface ClassDef {
  readonly name: string
  /** 各衍生數值的基礎值（尚未加屬性階梯、等級與裝備）。 */
  readonly base: Readonly<Record<DerivedStatKey, number>>
  /** 近戰與遠程命中每升一級增加的量。 */
  readonly hitPerLevel: number
  /** 各屬性的基礎值；建角點數與重置都加在它上面。 */
  readonly attributes: Attributes
  readonly creation: {
    /** 建角時可分配的點數。 */
    readonly points: number
    /** 建角分配後單項屬性的上限；capOverrides 覆寫個別屬性。 */
    readonly cap: number
    readonly capOverrides: Readonly<Partial<Record<AttributeKey, number>>>
  }
  /** 每級 HP 成長：[體質, 每級成長]，查表規則同階梯斷點表。 */
  readonly hpGrowth: Breakpoints
  /** 每級 MP 成長：[精神, 每級成長]。 */
  readonly mpGrowth: Breakpoints
  /** 能用的武器類型（WeaponTypes 的鍵）。 */
  readonly weaponTypes: readonly string[]
  /** 能穿的防具材質。 */
  readonly armorMaterials: readonly ArmorMaterial[]
  /** 能學的技能，依階數由低到高排列（起手技能在前，最低學習等級不遞減）。 */
  readonly skills: readonly ClassSkill[]
  /** 建角時才發的起始配備與預設快捷欄；快捷欄的技能格只能放起手技能。 */
  readonly starterKit: StarterKit
}

export type Classes = Readonly<Record<string, ClassDef>>

/** 職業資料；鍵是角色狀態與存檔引用的職業 id。 */
export const classes: Classes = {
  warden: {
    name: '守爐衛',
    base: {
      meleeDamage: 14,
      meleeHit: 19,
      rangedDamage: 10,
      rangedHit: 10,
      dodge: 10,
      defense: 5,
      hpMax: 110,
      hpRegen: 5,
      magicDamage: 0,
      mpMax: 34,
      mpRegen: 4,
      magicResist: 0,
      attackSpeed: 100,
      moveSpeed: 100,
      damageReduction: 0,
      carryCapacity: 60,
    },
    hitPerLevel: 1,
    attributes: { str: 8, dex: 8, con: 8, int: 8, spi: 8 },
    creation: { points: 12, cap: 16, capOverrides: { str: 18, con: 18 } },
    hpGrowth: [[0, 10], [14, 12], [22, 14], [30, 16]],
    mpGrowth: [[0, 3], [14, 4], [22, 5], [30, 6]],
    weaponTypes: ['one-handed-blade', 'two-handed-blade', 'blunt'],
    armorMaterials: ['light', 'medium', 'heavy'],
    skills: [
      { skillId: 'flame-strike', minLevel: 1, starter: true },
      { skillId: 'ash-ward', minLevel: 1, starter: true },
      { skillId: 'battle-fervor', minLevel: 5 },
    ],
    starterKit: {
      gold: 0,
      items: [
        { itemId: 'hp-potion', quantity: 2 },
        { itemId: 'mp-potion', quantity: 1 },
        { itemId: 'return-scroll', quantity: 1 },
      ],
      hotbar: [
        { kind: 'skill', skillId: 'flame-strike' },
        { kind: 'skill', skillId: 'ash-ward' },
        null,
        { kind: 'item', itemId: 'hp-potion' },
        { kind: 'item', itemId: 'mp-potion' },
        { kind: 'item', itemId: 'return-scroll' },
        null,
        null,
      ],
    },
  },
}
