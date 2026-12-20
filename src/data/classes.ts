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
  /** 冒險採力量、體質共同決定負重及專用階段，不寫進存檔。 */
  readonly expeditionCarry?: true
  /** 未使用加速組或職業加速組時，直走一格所需毫秒。省略時沿用基本步速。 */
  readonly walkStepMs?: number
  readonly name: string
  /** 一句話定位（建角的職業清單顯示）。 */
  readonly role: string
  /** 玩法標籤（建角畫面顯示用，不參與規則）。 */
  readonly tags: readonly string[]
  /** 一兩句簡介（建角的職業詳情顯示）。 */
  readonly summary: string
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
  /** 能用的武器類型（WeaponTypes 的鍵）；第一個是這個職業的主要武器。 */
  readonly weaponTypes: readonly string[]
  /** 能穿的防具材質。 */
  readonly armorMaterials: readonly ArmorMaterial[]
  /** 能學的技能，依階數由低到高排列（起手技能在前，最低學習等級不遞減）。 */
  readonly skills: readonly ClassSkill[]
  /** 建角時才發的起始配備與預設快捷欄；快捷欄的技能格只能放起手技能。 */
  readonly starterKit: StarterKit
  /** 同伴名額的職業加成（見 GLOSSARY「名額」）；沒給是 0。 */
  readonly companionSlotBonus?: number
}

export type Classes = Readonly<Record<string, ClassDef>>

/**
 * 職業資料；鍵是角色狀態與存檔引用的職業 id。五個職業的基礎屬性總和都是 40，建角點數補足差距（總和落在 50 到 58，見 classes-content.test.ts）；
 * HP／MP 數值依定位：守爐衛 HP 最高、MP 最低，焰語者 HP 最低、MP 最高，獵燼者居中，煙行者 HP 偏高、MP 偏低，刃舞者 HP 中低、MP 中等。
 */
export const classes: Classes = {
  warden: {
    name: '守爐衛',
    role: '重裝近戰',
    tags: ['近戰', '減傷', '反擊'],
    summary: '守著最後的爐火站在最前線，穿得起最重的甲，拿得動最沉的兵器；站得越久，越難被打倒。',
    base: { meleeDamage: 14, meleeHit: 19, rangedDamage: 10, rangedHit: 10, dodge: 10, defense: 5, hpMax: 110, hpRegen: 5, magicDamage: 0, mpMax: 34, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 60 },
    hitPerLevel: 1,
    attributes: { str: 10, dex: 8, con: 10, int: 6, spi: 6 },
    creation: { points: 12, cap: 16, capOverrides: { str: 18, con: 18 } },
    hpGrowth: [[0, 10], [14, 12], [22, 14], [30, 16]],
    mpGrowth: [[0, 3], [14, 4], [22, 5], [30, 6]],
    weaponTypes: ['one-handed-blade', 'two-handed-blade', 'blunt'],
    armorMaterials: ['light', 'medium', 'heavy'],
    skills: [
      { skillId: 'flame-strike', minLevel: 1, starter: true },
      { skillId: 'ash-ward', minLevel: 1, starter: true },
      { skillId: 'giant-strength', minLevel: 3 },
      { skillId: 'battle-fervor', minLevel: 5 },
      { skillId: 'stone-skin', minLevel: 6 },
      { skillId: 'blade-blessing', minLevel: 9 },
      { skillId: 'draw-flame', minLevel: 12 },
      { skillId: 'hearth-quake', minLevel: 20 },
      { skillId: 'hearth-wall', minLevel: 30 },
      { skillId: 'undying-ember', minLevel: 35 },
      { skillId: 'riposte-stance', minLevel: 45 },
    ],
    starterKit: {
      gold: 0,
      items: [
        { itemId: 'hp-potion', quantity: 2 },
        { itemId: 'hearth-cake', quantity: 3 },
        { itemId: 'mp-potion', quantity: 1 },
        { itemId: 'return-scroll', quantity: 1 },
        { itemId: 'ember-waymark', quantity: 1 },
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
  ashhunter: {
    name: '獵燼者',
    role: '遠程射手',
    tags: ['遠程', '箭矢', '控場'],
    summary: '在灰燼野地用弓追獵，靠敏捷拉開距離，一箭一箭把獵物磨倒；箭要自己補，沒箭就只是拿著弓的人。',
    base: { meleeDamage: 12, meleeHit: 17, rangedDamage: 20, rangedHit: 19, dodge: 12, defense: 4, hpMax: 95, hpRegen: 4, magicDamage: 0, mpMax: 44, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 90 },
    hitPerLevel: 1,
    attributes: { str: 7, dex: 12, con: 8, int: 6, spi: 7 },
    creation: { points: 12, cap: 16, capOverrides: { dex: 18 } },
    hpGrowth: [[0, 8], [14, 10], [22, 12], [30, 14]],
    mpGrowth: [[0, 4], [14, 5], [22, 6], [30, 7]],
    weaponTypes: ['bow', 'one-handed-blade'],
    armorMaterials: ['light', 'medium'],
    skills: [
      { skillId: 'precise-shot', minLevel: 1, starter: true },
      { skillId: 'cinder-arrow', minLevel: 1, starter: true },
      { skillId: 'cats-grace', minLevel: 3 },
      { skillId: 'swift-wind', minLevel: 5 },
      { skillId: 'ember-sight', minLevel: 6 },
      { skillId: 'blade-blessing', minLevel: 9 },
      { skillId: 'ash-stride', minLevel: 10 },
      { skillId: 'multishot', minLevel: 18 },
      { skillId: 'pierce-shot', minLevel: 24 },
      { skillId: 'blood-for-mana', minLevel: 28 },
      { skillId: 'arrow-rain', minLevel: 40 },
    ],
    starterKit: {
      gold: 0,
      items: [
        { itemId: 'hp-potion', quantity: 3 },
        { itemId: 'hearth-cake', quantity: 3 },
        { itemId: 'mp-potion', quantity: 1 },
        { itemId: 'return-scroll', quantity: 1 },
        { itemId: 'ember-waymark', quantity: 1 },
      ],
      equipped: ['ash-bow'],
      ammo: { itemId: 'ash-arrow', quantity: 100 },
      hotbar: [
        { kind: 'skill', skillId: 'precise-shot' },
        { kind: 'skill', skillId: 'cinder-arrow' },
        null,
        { kind: 'item', itemId: 'hp-potion' },
        { kind: 'item', itemId: 'mp-potion' },
        { kind: 'item', itemId: 'return-scroll' },
        null,
        null,
      ],
    },
  },
  flamespeaker: {
    name: '焰語者',
    role: '法術與控場',
    tags: ['法術', '範圍', '控場'],
    summary: '向餘燼借火的施法者，智力與精神決定一切；MP 是命脈，身子骨薄，只穿得了輕便的衣袍。',
    base: { meleeDamage: 8, meleeHit: 14, rangedDamage: 8, rangedHit: 12, dodge: 8, defense: 20, hpMax: 70, hpRegen: 3, magicDamage: 2, mpMax: 70, mpRegen: 5, magicResist: 2, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 58 },
    hitPerLevel: 1,
    attributes: { str: 5, dex: 7, con: 6, int: 11, spi: 11 },
    creation: { points: 16, cap: 16, capOverrides: { int: 20, spi: 20 } },
    hpGrowth: [[0, 6], [14, 8], [22, 10], [30, 12]],
    mpGrowth: [[0, 5], [14, 7], [22, 9], [30, 11]],
    weaponTypes: ['staff', 'one-handed-blade'],
    armorMaterials: ['light'],
    companionSlotBonus: 3,
    skills: [
      { skillId: 'firebolt', minLevel: 1, starter: true },
      { skillId: 'mend', minLevel: 1, starter: true },
      { skillId: 'clear-mind', minLevel: 3 },
      { skillId: 'swift-wind', minLevel: 4 },
      { skillId: 'stone-skin', minLevel: 6 },
      { skillId: 'fireball', minLevel: 8 },
      { skillId: 'arcane-fire', minLevel: 8 },
      { skillId: 'lull', minLevel: 10 },
      { skillId: 'life-bloom', minLevel: 10 },
      { skillId: 'call-cinder-wisp', minLevel: 12 },
      { skillId: 'frostbind', minLevel: 16 },
      { skillId: 'ward-of-ash', minLevel: 20 },
      { skillId: 'hush', minLevel: 24 },
      { skillId: 'call-ash-thralls', minLevel: 26 },
      { skillId: 'smoke-shroud', minLevel: 28 },
      { skillId: 'firestorm', minLevel: 34 },
      { skillId: 'call-forge-wraith', minLevel: 38 },
      { skillId: 'ember-fall', minLevel: 46 },
    ],
    starterKit: {
      gold: 0,
      items: [
        { itemId: 'hp-potion', quantity: 2 },
        { itemId: 'hearth-cake', quantity: 3 },
        { itemId: 'mp-potion', quantity: 3 },
        { itemId: 'return-scroll', quantity: 1 },
        { itemId: 'ember-waymark', quantity: 1 },
      ],
      equipped: ['ember-staff'],
      hotbar: [
        { kind: 'skill', skillId: 'firebolt' },
        { kind: 'skill', skillId: 'mend' },
        null,
        { kind: 'item', itemId: 'hp-potion' },
        { kind: 'item', itemId: 'mp-potion' },
        { kind: 'item', itemId: 'return-scroll' },
        null,
        null,
      ],
    },
  },
  smokewalker: {
    name: '煙行者',
    role: '隱身突襲',
    tags: ['近戰', '隱身', '耗血'],
    summary: '藏身煙霧裡的刺客，先隱身再突襲，用自己的血換更狠的一擊；藥水是命，壓血與回血就是節奏。',
    base: { meleeDamage: 15, meleeHit: 19, rangedDamage: 11, rangedHit: 13, dodge: 12, defense: 4, hpMax: 100, hpRegen: 4, magicDamage: 0, mpMax: 36, mpRegen: 3, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 60 },
    hitPerLevel: 1,
    attributes: { str: 11, dex: 10, con: 8, int: 5, spi: 6 },
    creation: { points: 14, cap: 16, capOverrides: { str: 18, dex: 18 } },
    hpGrowth: [[0, 9], [14, 11], [22, 13], [30, 15]],
    mpGrowth: [[0, 3], [14, 4], [22, 5], [30, 6]],
    weaponTypes: ['dual-daggers', 'one-handed-blade'],
    armorMaterials: ['light', 'medium'],
    skills: [
      { skillId: 'smoke-veil', minLevel: 1, starter: true },
      { skillId: 'ambush', minLevel: 1, starter: true },
      { skillId: 'cats-grace', minLevel: 3 },
      { skillId: 'swift-wind', minLevel: 5 },
      { skillId: 'envenom', minLevel: 6 },
      { skillId: 'giant-strength', minLevel: 8 },
      { skillId: 'shadow-step', minLevel: 10 },
      { skillId: 'ember-surge', minLevel: 18 },
      { skillId: 'twin-fang', minLevel: 22 },
      { skillId: 'desperation', minLevel: 26 },
      { skillId: 'blood-strike', minLevel: 35 },
    ],
    starterKit: {
      gold: 0,
      items: [
        { itemId: 'hp-potion', quantity: 5 },
        { itemId: 'hearth-cake', quantity: 3 },
        { itemId: 'mp-potion', quantity: 1 },
        { itemId: 'return-scroll', quantity: 1 },
        { itemId: 'ember-waymark', quantity: 1 },
      ],
      equipped: ['twin-daggers'],
      hotbar: [
        { kind: 'skill', skillId: 'smoke-veil' },
        { kind: 'skill', skillId: 'ambush' },
        null,
        { kind: 'item', itemId: 'hp-potion' },
        { kind: 'item', itemId: 'mp-potion' },
        { kind: 'item', itemId: 'return-scroll' },
        null,
        null,
      ],
    },
  },
  bladedancer: {
    name: '刃舞者',
    role: '連擊近戰',
    tags: ['近戰', '連擊', '引爆'],
    summary: '以迴旋刃快打的近戰舞者，連續出手疊起連擊與烙痕，再用終幕舞一次引爆；節奏不能斷，斷了層數就歸零。',
    base: { meleeDamage: 14, meleeHit: 19, rangedDamage: 10, rangedHit: 11, dodge: 12, defense: 4, hpMax: 92, hpRegen: 4, magicDamage: 0, mpMax: 46, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 58 },
    hitPerLevel: 1,
    attributes: { str: 11, dex: 10, con: 9, int: 5, spi: 5 },
    creation: { points: 14, cap: 16, capOverrides: { str: 18, dex: 18 } },
    hpGrowth: [[0, 8], [14, 10], [22, 12], [30, 14]],
    mpGrowth: [[0, 4], [14, 5], [22, 6], [30, 7]],
    weaponTypes: ['whirl-blade', 'one-handed-blade'],
    armorMaterials: ['light', 'medium'],
    skills: [
      { skillId: 'swift-cut', minLevel: 1, starter: true },
      { skillId: 'whirl-slash', minLevel: 1, starter: true },
      { skillId: 'cats-grace', minLevel: 3 },
      { skillId: 'blade-blessing', minLevel: 5 },
      { skillId: 'triple-edge', minLevel: 6 },
      { skillId: 'swift-wind', minLevel: 8 },
      { skillId: 'phantom-step', minLevel: 10 },
      { skillId: 'opening', minLevel: 18 },
      { skillId: 'dance-flow', minLevel: 22 },
      { skillId: 'blade-frenzy', minLevel: 26 },
      { skillId: 'ember-dance-awakening', minLevel: 28 },
      { skillId: 'finale', minLevel: 41 },
    ],
    starterKit: {
      gold: 0,
      items: [
        { itemId: 'hp-potion', quantity: 4 },
        { itemId: 'hearth-cake', quantity: 3 },
        { itemId: 'mp-potion', quantity: 1 },
        { itemId: 'return-scroll', quantity: 1 },
        { itemId: 'ember-waymark', quantity: 1 },
      ],
      equipped: ['ash-whirlblade', 'leather-vest'],
      hotbar: [
        { kind: 'skill', skillId: 'swift-cut' },
        { kind: 'skill', skillId: 'whirl-slash' },
        null,
        { kind: 'item', itemId: 'hp-potion' },
        { kind: 'item', itemId: 'mp-potion' },
        { kind: 'item', itemId: 'return-scroll' },
        null,
        null,
      ],
    },
  },
  lampbearer: {
    name: '執燈者',
    role: '領袖輔助',
    tags: ['輔助', '同伴', '治癒'],
    summary: '提著燈走在隊伍中間的帶隊者，自己出手不重，靠燈火替身邊的同伴加防、加攻與治療，再把號令與喚歸交給同伴去打；帶得動多少人，取決於同伴強不強。',
    base: { meleeDamage: 18, meleeHit: 19, rangedDamage: 8, rangedHit: 11, dodge: 9, defense: 30, hpMax: 84, hpRegen: 3, magicDamage: 1, mpMax: 58, mpRegen: 5, magicResist: 1, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 70 },
    hitPerLevel: 1,
    attributes: { str: 7, dex: 6, con: 8, int: 9, spi: 10 },
    creation: { points: 15, cap: 16, capOverrides: { int: 18, spi: 20 } },
    hpGrowth: [[0, 7], [14, 9], [22, 11], [30, 13]],
    mpGrowth: [[0, 4], [14, 6], [22, 8], [30, 10]],
    weaponTypes: ['lamp-staff', 'one-handed-blade', 'blunt'],
    armorMaterials: ['light', 'medium'],
    companionSlotBonus: 1,
    skills: [
      { skillId: 'lamp-ward', minLevel: 1, starter: true },
      { skillId: 'lamp-mend', minLevel: 1, starter: true },
      { skillId: 'clear-mind', minLevel: 3 },
      { skillId: 'life-bloom', minLevel: 4 },
      { skillId: 'lamp-valor', minLevel: 5 },
      { skillId: 'stone-skin', minLevel: 6 },
      { skillId: 'blade-blessing', minLevel: 8 },
      { skillId: 'rally-command', minLevel: 9 },
      { skillId: 'swift-wind', minLevel: 10 },
      { skillId: 'recall-companions', minLevel: 12 },
      { skillId: 'lamp-wisp', minLevel: 16 },
      { skillId: 'mass-mend', minLevel: 20 },
      { skillId: 'ember-aegis', minLevel: 24 },
      { skillId: 'dominion', minLevel: 30 },
      { skillId: 'all-lamps', minLevel: 41 },
    ],
    starterKit: {
      gold: 0,
      items: [
        { itemId: 'hp-potion', quantity: 3 },
        { itemId: 'hearth-cake', quantity: 3 },
        { itemId: 'mp-potion', quantity: 2 },
        { itemId: 'return-scroll', quantity: 1 },
        { itemId: 'ember-waymark', quantity: 1 },
      ],
      equipped: ['ash-lampstaff', 'leather-vest'],
      hotbar: [
        { kind: 'skill', skillId: 'lamp-ward' },
        { kind: 'skill', skillId: 'lamp-mend' },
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
