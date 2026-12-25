import type { Classes } from '../data/classes'
import type { DeathRules } from '../data/death'
import type { ReputationRules } from '../data/reputation'
import type { Quests } from '../data/quests'
import { enhancementData } from '../data/enhancement'
import type { EnhancementData } from '../data/enhancement'
import { equipmentSlots } from '../data/equipment'
import { weaponTypes } from '../data/weapons'
import type { Attributes } from './character'
import type { Items } from '../data/items'
import type { ReactionEffect, SkillDef, Skills } from '../data/skills'
import type { CompanionKinds, CompanionRules, CompanionSlotRules } from '../data/companions'
import type { HireEntries, HireRules } from '../data/mercenaries'
import type { FormRules, Forms } from '../data/forms'
import type { StarterKit } from '../data/starter-kit'
import type { BossMonsterKind, BossTraits, MonsterKinds, OrdinaryMonsterKind } from '../data/monsters'
import type { GameEvent } from './events'
import { createGame, STEP_MS, type Game, type GameOptions } from './game'
import { emptyEquipment } from './inventory'
import type { GameMap, NpcRole } from './map'
import { mulberry32, type Random } from './random'
import type { Rates } from './rates'
import type { SaveData } from './save'
import { asSettlement } from './test-worlds'
import { world as formalWorld } from '../data/world'
import type { World } from './world'

/**
 * 只有一張地圖的世界（id 為 main，起點與據點都在這張，沒有練功區）；單一地圖的測試用。
 * 地圖標成據點（見 asSettlement）：回城與重生都落在這張圖的出生點。
 */
export function singleMapWorld(map: GameMap): World {
  return { maps: { main: asSettlement(map) }, start: 'main', zones: [] }
}

/** 測試的地圖參數：給一張地圖就包成單圖世界，給 World 就原樣使用。 */
const worldOf = (place: GameMap | World): World => ('maps' in place ? place : singleMapWorld(place))

/** createGame 要的武器類型、裝備欄位與強化資料（用正式資料）；直接呼叫 createGame 的測試用 `...gearData` 帶入。 */
export const gearData = { weaponTypes, equipmentSlots, enhancement: enhancementData }

/** 守爐衛的初始配點：力 14、敏 10、體 12、智 8、精 8。 */
export const wardenPoints = { str: 6, dex: 2, con: 4, int: 0, spi: 0 } as const

/** 測試職業的起始配備：什麼都不給、快捷欄全空；要測起始配備的測試自己換一份職業資料。 */
export const noStarterKit: StarterKit = { gold: 0, items: [], hotbar: Array.from({ length: 8 }, () => null) }

/** 測試職業的基礎衍生數值（守爐衛與遊俠相同）。 */
const testBase = { meleeDamage: 14, meleeHit: 19, rangedDamage: 10, rangedHit: 10, dodge: 10, defense: 5, hpMax: 110, hpRegen: 5, magicDamage: 0, mpMax: 34, mpRegen: 4, magicResist: 0, attackSpeed: 100, moveSpeed: 100, damageReduction: 0, companionPowerPct: 0, healBonus: 0, carryCapacity: 60 } as const

/**
 * 測試用的小型職業表：守爐衛 1 級、屬性 14／10／12／8／8 時近戰傷害 15、近戰命中 21、迴避 10、防禦 6、HP 110、HP 回復 6、
 * MP 34、MP 回復 4、負重 90；每級 HP +10、MP +3（體質、精神到 14 以上為 +12、+4）；建角上限 16，精神只能加到 10。
 */
export const testClasses: Classes = {
  warden: {
    name: '守爐衛',
    role: '重裝近戰',
    tags: ['近戰'],
    summary: '測試用的守爐衛',
    base: testBase,
    hitPerLevel: 1,
    attributes: { str: 8, dex: 8, con: 8, int: 8, spi: 8 },
    creation: { points: 12, cap: 16, capOverrides: { str: 18, spi: 10 } },
    hpGrowth: [[0, 10], [14, 12]],
    mpGrowth: [[0, 3], [14, 4]],
    weaponTypes: ['one-handed-blade', 'two-handed-blade', 'blunt', 'bow', 'staff'],
    armorMaterials: ['light', 'medium', 'heavy'],
    skills: [
      { skillId: 'smash', minLevel: 1, starter: true },
      { skillId: 'rally', minLevel: 1, starter: true },
      { skillId: 'guard', minLevel: 3 },
    ],
    starterKit: noStarterKit,
  },
  /** 只能用雙短刃與單手刃、只能穿輕材質的職業；載入存檔時把 classId 改成它，就能測職業限制。 */
  rogue: {
    name: '遊俠',
    role: '輕裝',
    tags: ['雙刃'],
    summary: '測試用的遊俠',
    base: testBase,
    hitPerLevel: 1,
    attributes: { str: 8, dex: 8, con: 8, int: 8, spi: 8 },
    creation: { points: 12, cap: 16, capOverrides: {} },
    hpGrowth: [[0, 10]],
    mpGrowth: [[0, 3]],
    weaponTypes: ['dual-daggers', 'one-handed-blade'],
    armorMaterials: ['light'],
    skills: [{ skillId: 'guard', minLevel: 8 }],
    starterKit: noStarterKit,
  },
}

/** 沒穿任何裝備、彈藥欄是空的；背包存檔 fixture 用 `{ gold, pack, ...noGear }`。 */
export const noGear = { equipment: emptyEquipment(equipmentSlots), ammo: null } as const

/** 穿在身上的一格：道具 id（強化階 0），或帶強化階的實例。 */
type WornCell = string | { readonly itemId: string; readonly enhancement: number } | null

const cellOf = (cell: WornCell) => (typeof cell === 'string' ? { itemId: cell, enhancement: 0 } : cell && { ...cell })

/** 穿著指定裝備的存檔片段：欄位 id 對道具 id 或實例（戒指給兩格的陣列），其餘欄位是空的；ammo 是彈藥欄那一疊。 */
export function wearing(worn: Readonly<Record<string, WornCell | readonly WornCell[]>>, ammo: SaveData['inventory']['ammo'] = null): Pick<SaveData['inventory'], 'equipment' | 'ammo'> {
  const cells = Object.fromEntries(Object.entries(worn).map(([slot, value]) => [slot, Array.isArray(value) ? value.map(cellOf) : [cellOf(value as WornCell)]]))
  return { equipment: { ...emptyEquipment(equipmentSlots), ...cells }, ammo }
}

/** 測試寫存檔背包與倉庫時的一筆：強化階省略就是 0。 */
export interface PackFixture {
  readonly itemId: string
  readonly quantity: number
  readonly enhancement?: number
  /** 限時道具的剩餘毫秒；省略就是存檔沒帶（載入時算整段期限）。 */
  readonly remainingMs?: number
}

/** createGameWithInventory 的背包參數：和存檔的 inventory 相同，只是背包裡的強化階可以省略。 */
export type InventoryFixture = Omit<SaveData['inventory'], 'pack'> & { readonly pack: readonly PackFixture[] }

const packOf = (entries: readonly PackFixture[]): SaveData['storage'] => entries.map(entry => ({ ...entry, enhancement: entry.enhancement ?? 0 }))

/** 測試用的小型道具資料；數值直接寫在測試的期望值裡。 */
export const testItems: Items = {
  shell: { name: '甲殼', kind: 'misc', rarity: 'common', weight: 1, price: 2 },
  potion: { name: '藥水', kind: 'consumable', rarity: 'common', weight: 2, price: 5 },
  sword: { name: '短劍', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'common', weight: 4, price: 10, bonuses: { weaponAttack: 4 } },
  blade: { name: '長劍', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', rarity: 'rare', weight: 6, price: 90, bonuses: { weaponAttack: 9, weaponHit: 2 } },
  greatsword: { name: '巨劍', kind: 'weapon', slot: 'weapon', weaponType: 'two-handed-blade', rarity: 'uncommon', weight: 9, price: 120, bonuses: { weaponAttack: 10 } },
  bow: { name: '短弓', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'common', weight: 3, price: 80, bonuses: { weaponAttack: 5, weaponHit: 2 } },
  staff: { name: '法杖', kind: 'weapon', slot: 'weapon', weaponType: 'staff', rarity: 'common', weight: 3, price: 80, bonuses: { weaponAttack: 1, magicDamage: 3, mpRegen: 2 } },
  twins: { name: '雙刃', kind: 'weapon', slot: 'weapon', weaponType: 'dual-daggers', rarity: 'common', weight: 3, price: 80, bonuses: { weaponAttack: 3, attackSpeed: 25 } },
  slowblade: { name: '緩刃', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', intervalMs: 2000, rarity: 'common', weight: 4, price: 10, bonuses: { weaponAttack: 4 } },
  heirloom: { name: '家傳劍', kind: 'weapon', slot: 'weapon', weaponType: 'one-handed-blade', classRestriction: ['rogue'], rarity: 'epic', weight: 4, price: 500, bonuses: { weaponAttack: 20 } },
  vest: { name: '背心', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'uncommon', weight: 5, price: 12, bonuses: { defense: 3 } },
  crown: { name: '王冠', kind: 'armor', slot: 'body', armorMaterial: 'light', rarity: 'epic', weight: 3, price: 400, bonuses: { defense: 10, dodge: 5 } },
  plate: { name: '板甲', kind: 'armor', slot: 'body', armorMaterial: 'heavy', rarity: 'rare', weight: 12, price: 300, bonuses: { defense: 8 } },
  buckler: { name: '圓盾', kind: 'armor', slot: 'offhand', armorMaterial: 'light', rarity: 'common', weight: 3, price: 30, bonuses: { defense: 2 } },
  cap: { name: '皮帽', kind: 'armor', slot: 'head', armorMaterial: 'light', rarity: 'common', weight: 1, price: 20, bonuses: { defense: 1, magicResist: 1 } },
  helm: { name: '老兵盔', kind: 'armor', slot: 'head', armorMaterial: 'medium', rarity: 'uncommon', weight: 4, price: 60, minLevel: 5, bonuses: { defense: 3 } },
  gloves: { name: '手套', kind: 'armor', slot: 'hands', armorMaterial: 'light', rarity: 'common', weight: 1, price: 20, bonuses: { meleeHit: 1 } },
  boots: { name: '快靴', kind: 'armor', slot: 'feet', armorMaterial: 'light', rarity: 'common', weight: 2, price: 30, bonuses: { moveSpeed: 20 } },
  cloak: { name: '披風', kind: 'armor', slot: 'cloak', armorMaterial: 'light', rarity: 'common', weight: 2, price: 30, bonuses: { dodge: 2 } },
  runecloak: { name: '符文披風', kind: 'armor', slot: 'cloak', armorMaterial: 'light', rarity: 'rare', weight: 2, price: 200, bonuses: { magicResist: 8 } },
  charm: { name: '護符', kind: 'armor', slot: 'necklace', rarity: 'common', weight: 1, price: 40, bonuses: { hpRegen: 2, damageReduction: 3 } },
  vitalAmulet: { name: '活力護符', kind: 'armor', slot: 'necklace', rarity: 'uncommon', weight: 1, price: 90, bonuses: { hpMax: 20, mpMax: 10 } },
  ringA: { name: '銅戒', kind: 'armor', slot: 'ring', rarity: 'common', weight: 1, price: 40, bonuses: { dodge: 1 } },
  ringB: { name: '銀戒', kind: 'armor', slot: 'ring', rarity: 'uncommon', weight: 1, price: 80, bonuses: { defense: 1 } },
  arrow: { name: '箭', kind: 'ammo', rarity: 'common', weight: 0.1, price: 1, ammo: { category: 'arrow', damage: 0, stackLimit: 500 } },
  fineArrow: { name: '精製箭', kind: 'ammo', rarity: 'uncommon', weight: 0.1, price: 3, ammo: { category: 'arrow', damage: 2, stackLimit: 100, onHit: { status: 'slow', chance: 0.25, durationMs: 3000, strength: 30 } } },
  /** 限時傳送道具：綁定、期限 60 秒（正式資料是 6 遊戲小時，測試縮短好讓期限在測試內走完）。 */
  waystone: { name: '引路石', kind: 'consumable', rarity: 'rare', weight: 0.1, price: 100, bound: true, timed: { durationMs: 60_000 }, use: { kind: 'open-teleport' } },
  tonic: { name: '傷藥', kind: 'consumable', rarity: 'common', weight: 1, price: 5, use: { kind: 'restore', hp: 30 } },
  elixir: { name: '魔藥', kind: 'consumable', rarity: 'common', weight: 1, price: 5, use: { kind: 'restore', mp: 20 } },
  scroll: { name: '卷軸', kind: 'consumable', rarity: 'common', weight: 1, price: 20, use: { kind: 'return-to-settlement' } },
  guardBook: { name: '護身書', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 50, use: { kind: 'learn-skill', skillId: 'guard' } },
  rallyBook: { name: '激勵書', kind: 'consumable', rarity: 'uncommon', weight: 1, price: 50, use: { kind: 'learn-skill', skillId: 'rally' } },
  weaponScroll: { name: '武器強化卷軸', kind: 'consumable', rarity: 'uncommon', weight: 0.1, price: 150, use: { kind: 'enhance', enhanceClass: 'weapon' } },
  armorScroll: { name: '防具強化卷軸', kind: 'consumable', rarity: 'uncommon', weight: 0.1, price: 100, use: { kind: 'enhance', enhanceClass: 'armor' } },
  blazeWeaponScroll: { name: '熾燃武器卷軸', kind: 'consumable', rarity: 'rare', weight: 0.1, price: 400, use: { kind: 'enhance', enhanceClass: 'weapon', blaze: true } },
  blazeArmorScroll: { name: '熾燃防具卷軸', kind: 'consumable', rarity: 'rare', weight: 0.1, price: 300, use: { kind: 'enhance', enhanceClass: 'armor', blaze: true } },
}

/** parseSave 驗證 HP／MP 上限時要算進身上裝備加成，所以要帶道具、欄位、武器類型與強化資料（測試用的小型道具資料）。 */
export const saveGear = { items: testItems, slots: equipmentSlots, weaponTypes, enhancement: enhancementData, world: formalWorld }

/** 測試用的小型技能資料；守爐衛 1 級（力 14）近戰傷害 15、MP 34。 */
export const testSkills: Skills = {
  smash: { name: '重擊', description: '重擊目標', mpCost: 8, cooldownMs: 5000, effect: { kind: 'strike', damageMultiplier: 2, hitBonus: 20 } },
  rally: { name: '激勵', description: '近戰傷害提高', mpCost: 10, cooldownMs: 8000, effect: { kind: 'buff', durationMs: 3000, meleeDamagePercent: 50 } },
  guard: { name: '護身', description: '防禦增加', mpCost: 6, cooldownMs: 8000, effect: { kind: 'buff', durationMs: 3000, bonuses: { defense: 5 } } },
  shoot: { name: '精射', description: '用弓射擊', mpCost: 5, cooldownMs: 1000, range: 6, requiresWeapon: ['bow'], ammoCost: 1, effect: { kind: 'strike', damageMultiplier: 1.5, hitBonus: 10 } },
  volley: { name: '連射', description: '一次射三支箭', mpCost: 5, cooldownMs: 1000, range: 6, requiresWeapon: ['bow'], ammoCost: 3, effect: { kind: 'strike', damageMultiplier: 1, hitBonus: 0 } },
  pierce: { name: '貫穿', description: '沿直線打穿', mpCost: 6, cooldownMs: 1000, range: 6, shape: { kind: 'line', length: 5, width: 1, maxTargets: 3 }, effect: { kind: 'strike', damageMultiplier: 1, hitBonus: 0 } },
  blast: { name: '爆裂', description: '以目標為中心的圓', mpCost: 6, cooldownMs: 1000, range: 6, shape: { kind: 'target-circle', radius: 2, maxTargets: 3 }, effect: { kind: 'strike', damageMultiplier: 1, hitBonus: 0 } },
  quake: { name: '震地', description: '以自身為中心的圓', mpCost: 6, cooldownMs: 1000, shape: { kind: 'self-circle', radius: 2, maxTargets: 2 }, effect: { kind: 'strike', damageMultiplier: 1, hitBonus: 0 } },
  thump: { name: '震擊', description: '自身圓重擊，命中必定暈眩', mpCost: 1, cooldownMs: 0, shape: { kind: 'self-circle', radius: 2, maxTargets: 3 }, effect: { kind: 'strike', damageMultiplier: 1, hitBonus: 100, onHit: { status: 'stun', chance: 1, durationMs: 2000 } } },
  thumpMaybe: { name: '試探震擊', description: '自身圓重擊，命中有六成機率暈眩', mpCost: 1, cooldownMs: 0, shape: { kind: 'self-circle', radius: 2, maxTargets: 3 }, effect: { kind: 'strike', damageMultiplier: 1, hitBonus: 100, onHit: { status: 'stun', chance: 0.6, durationMs: 2000 } } },
  ...statusTestSkills(),
  ...spellTestSkills(),
}

/** 對敵人施加狀態的測試技能：射程 6、基礎成功率 100%、MP 1、沒有冷卻，讓狀態測試不被消耗與冷卻干擾。 */
function statusOn(name: string, status: 'stun' | 'bind' | 'freeze' | 'slow' | 'silence' | 'sleep' | 'dot', durationMs: number, strength = 0, target: 'enemy' | 'self' = 'enemy'): SkillDef {
  return { name, description: name, mpCost: 1, cooldownMs: 0, range: 6, effect: { kind: 'status', status, target, durationMs, strength, successPercent: 100 } }
}

/** 一次反擊的反應：被近戰命中前以 chance 的機率迴避並反擊，傷害乘 counterMultiplier。 */
function riposteBuff(name: string, reaction: Omit<ReactionEffect, 'trigger'>): SkillDef {
  return { name, description: name, mpCost: 1, cooldownMs: 0, effect: { kind: 'buff', durationMs: 10_000, reaction: { trigger: 'before-melee-hit', ...reaction } } }
}

/** 狀態、護盾、減傷、反擊與攻速的測試技能（技能 id 清單見 statusSkillIds）。 */
function statusTestSkills(): Skills {
  return {
    stun: statusOn('暈擊', 'stun', 3000),
    bind: statusOn('纏縛', 'bind', 3000),
    freeze: statusOn('冰封', 'freeze', 3000),
    sleep: statusOn('催眠', 'sleep', 3000),
    hush: statusOn('噤聲', 'silence', 3000),
    chill: statusOn('寒意', 'slow', 4000, 50),
    frost: statusOn('霜凍', 'slow', 3000, 60),
    venom: statusOn('劇毒', 'dot', 3000, 5),
    jinx: statusOn('咒縛', 'stun', 2000, 0, 'self'),
    drowse: statusOn('睏意', 'sleep', 5000, 0, 'self'),
    gag: statusOn('封口', 'silence', 3000, 0, 'self'),
    hobble: statusOn('絆腳', 'slow', 4000, 50, 'self'),
    rot: statusOn('腐蝕', 'dot', 3000, 6, 'self'),
    plague: statusOn('瘟疫', 'dot', 3000, 30, 'self'),
    bolt: { name: '火矢', description: '法術', mpCost: 1, cooldownMs: 0, spell: true, effect: { kind: 'strike', damageMultiplier: 1, hitBonus: 0 } },
    ward: { name: '護壁', description: '護盾', mpCost: 1, cooldownMs: 0, effect: { kind: 'shield', durationMs: 5000, amount: 10, maxHpPercent: 10 } },
    aegis: { name: '神盾', description: '大護盾', mpCost: 1, cooldownMs: 0, effect: { kind: 'shield', durationMs: 5000, amount: 30 } },
    sliver: { name: '薄盾', description: '小護盾', mpCost: 1, cooldownMs: 0, effect: { kind: 'shield', durationMs: 2000, amount: 5 } },
    ironhide: { name: '鐵膚', description: '減傷', mpCost: 1, cooldownMs: 0, effect: { kind: 'buff', durationMs: 10_000, bonuses: { damageReduction: 22 } } },
    bulwark: { name: '壁壘', description: '大幅減傷', mpCost: 1, cooldownMs: 0, effect: { kind: 'buff', durationMs: 10_000, bonuses: { damageReduction: 80 } } },
    haste: { name: '疾風', description: '加速', mpCost: 1, cooldownMs: 0, effect: { kind: 'buff', durationMs: 10_000, bonuses: { attackSpeed: 25, moveSpeed: 20 } } },
    riposte: riposteBuff('回擊', { chance: 1, counterMultiplier: 2 }),
    riposte2: riposteBuff('回擊二式', { chance: 1, counterMultiplier: 3 }),
    riposteMaybe: riposteBuff('回擊三成', { chance: 0.3, counterMultiplier: 2 }),
    riposteLow: riposteBuff('背水回擊', { chance: 1, hpBelow: 0.5, counterMultiplier: 2 }),
    riposteBlade: riposteBuff('刃上回擊', { chance: 1, weaponTypes: ['two-handed-blade'], counterMultiplier: 2 }),
  }
}

/** 魔法、治療、隱身、位移、耗 HP 與被動的測試技能（技能 id 清單見 spellSkillIds）；MP 與冷卻都壓低，讓測試不被消耗干擾。 */
function spellTestSkills(): Skills {
  const free = { mpCost: 0, cooldownMs: 0 }
  return {
    firebolt: { name: '火矢', description: '單體法術', mpCost: 5, cooldownMs: 0, range: 6, spell: true, effect: { kind: 'magic-damage', power: 20 } },
    inferno: { name: '烈焰', description: '小圓法術', mpCost: 5, cooldownMs: 0, range: 6, spell: true, shape: { kind: 'target-circle', radius: 2, maxTargets: 2 }, effect: { kind: 'magic-damage', power: 10 } },
    chant: { name: '詠唱', description: '要詠唱的法術', mpCost: 1, cooldownMs: 0, range: 6, spell: true, castMs: 2000, effect: { kind: 'magic-damage', power: 10 } },
    mend: { name: '癒光', description: '治療自己', mpCost: 3, cooldownMs: 0, spell: true, effect: { kind: 'heal', amount: 20 } },
    siphon: { name: '以血換魔', description: '耗 HP 回魔', mpCost: 0, cooldownMs: 0, hpCost: { amount: 10 }, effect: { kind: 'mp-restore', amount: 15 } },
    vanish: { name: '消影', description: '隱身', mpCost: 2, cooldownMs: 0, effect: { kind: 'stealth', durationMs: 5000, onBreak: { kind: 'buff', durationMs: 3000, bonuses: { attackSpeed: 50 } } } },
    ambush: { name: '突襲', description: '隱身中三倍傷害', mpCost: 1, cooldownMs: 0, statusBonus: { status: 'stealth', multiplier: 3 }, effect: { kind: 'strike', damageMultiplier: 1, hitBonus: 100 } },
    rush: { name: '衝刺', description: '朝目標位移三格', mpCost: 1, cooldownMs: 0, effect: { kind: 'dash', distance: 3 } },
    bloodstrike: { name: '耗血重擊', description: '耗最大 HP 的 20%', mpCost: 0, cooldownMs: 0, hpCost: { maxHpPercent: 20 }, hpDamageRatio: 2, effect: { kind: 'strike', damageMultiplier: 1, hitBonus: 100 } },
    might: { name: '蠻力', description: '力量 +10', ...free, effect: { kind: 'buff', durationMs: 5000, attributes: { str: 10 } } },
    grit: { name: '硬撐', description: 'HP 低時減傷 20%', ...free, effect: { kind: 'passive', when: { hpBelow: 0.5 }, bonuses: { damageReduction: 20 } } },
    desperate: { name: '亡命', description: 'HP 低時傷害 +50%', ...free, effect: { kind: 'passive', when: { hpBelow: 0.5 }, damagePercent: 50 } },
    echo: { name: '餘燼', description: 'HP 低時反應機率 +50%', ...free, effect: { kind: 'passive', when: { hpBelow: 0.5 }, reactionChanceBonus: 0.5 } },
    venomous: { name: '附毒', description: '命中時 50% 機率中毒', ...free, effect: { kind: 'passive', onHit: { status: 'dot', chance: 0.5, durationMs: 3000, strength: 5 } } },
    sureVenom: { name: '必毒', description: '命中時必定中毒', ...free, effect: { kind: 'passive', onHit: { status: 'dot', chance: 1, durationMs: 3000, strength: 5 } } },
    dualwield: { name: '雙持', description: '雙短刃命中時 50% 機率雙倍傷害', ...free, effect: { kind: 'passive', when: { weaponTypes: ['dual-daggers'] }, doubleDamageChance: 0.5 } },
    sureDouble: { name: '必雙', description: '雙短刃命中時必定雙倍傷害', ...free, effect: { kind: 'passive', when: { weaponTypes: ['dual-daggers'] }, doubleDamageChance: 1 } },
  }
}

/** spellTestSkills 的主動技能 id；測試用 learned 選項學會它們。被動技能不在內，要用到才個別學，免得影響別的測試的出手。 */
export const spellSkillIds: readonly string[] = Object.entries(spellTestSkills()).flatMap(([id, skill]) => (skill.effect.kind === 'passive' ? [] : [id]))

/** statusTestSkills 的技能 id；測試用 learned 選項學會它們。 */
export const statusSkillIds: readonly string[] = Object.keys(statusTestSkills())

export interface TestGameOptions {
  readonly hitReactions?: boolean
  readonly random?: Random
  readonly monsterKinds?: MonsterKinds
  readonly items?: Items
  readonly skills?: Skills
  readonly classes?: Classes
  /** 建角的職業 id（createGameWithCharacter 起用）；預設守爐衛。 */
  readonly classId?: string
  readonly points?: Attributes
  /** 覆寫存檔裡的角色欄位（createGameWithInventory 用），例如造出受傷或有未分配點數的角色。 */
  readonly character?: Partial<SaveData['character']>
  /** 倉庫裡的東西（createGameWithInventory 用）；預設是空的。 */
  readonly storage?: readonly PackFixture[]
  /** 死亡規則表；預設是正式資料，測試注入小表驗邊界（夾 1、取消豁免）。 */
  readonly deathRules?: DeathRules
  /** 聲望規則表；預設是正式資料。 */
  readonly reputationRules?: ReputationRules
  /** 等級任務表；預設沒有任務。 */
  readonly quests?: Quests
  /** 據點必備的 NPC 角色；預設不要求。 */
  readonly settlementRoles?: readonly NpcRole[]
  /** 強化資料；預設是正式資料。 */
  readonly enhancement?: EnhancementData
  /** 同伴種類、行為規則與名額表；預設是正式資料，測試注入小表。 */
  readonly companionKinds?: CompanionKinds
  readonly companionRules?: CompanionRules
  readonly companionSlotRules?: CompanionSlotRules
  /** 傭兵的雇用條目與規則；預設是正式資料。 */
  readonly hireEntries?: HireEntries
  readonly hireRules?: HireRules
  /** 形態資料與階對應的最低等級；預設是正式資料。 */
  readonly forms?: Forms
  readonly formRules?: FormRules
  /** 快捷欄配置（createGameWithInventory 用）；預設是全空。 */
  readonly hotbar?: SaveData['hotbar']
  /** 倍率（createGameWithCharacter 起用）；預設全 1，讓測試用基礎數值斷言。 */
  readonly rates?: Partial<Rates>
  /** 建角後額外已學會的技能（createGameWithCharacter 起用）；起手技能本來就會。 */
  readonly learned?: readonly string[]
}

/** 測試用的遊戲資料：沒給的用小型測試資料；預設固定種子、沒有怪物種類資料。 */
export function gameOptionsOf(place: GameMap | World, options: TestGameOptions): GameOptions {
  const { random = mulberry32(1), monsterKinds = {}, items = testItems, skills = testSkills, classes = testClasses, enhancement = enhancementData, deathRules, reputationRules, quests, settlementRoles, companionKinds, companionRules, companionSlotRules, hireEntries, hireRules, forms, formRules } = options
  return { world: worldOf(place), hitReactions: options.hitReactions, random, monsterKinds, items, skills, classes: withLearnedSkills(classes, options.classId ?? 'warden', options.learned), ...gearData, enhancement, ...(deathRules ? { deathRules } : {}), ...(reputationRules ? { reputationRules } : {}), ...(quests ? { quests } : {}), ...(settlementRoles ? { settlementRoles } : {}), ...(companionKinds ? { companionKinds } : {}), ...(companionRules ? { companionRules } : {}), ...(companionSlotRules ? { companionSlotRules } : {}), ...(hireEntries ? { hireEntries } : {}), ...(hireRules ? { hireRules } : {}), ...(forms ? { forms } : {}), ...(formRules ? { formRules } : {}) }
}

/** 讀檔會丟掉職業技能清單以外的技能，所以測試用 learned 額外學會的技能要先併進建角職業的清單（最低學習等級 1）。 */
function withLearnedSkills(classes: Classes, classId: string, learned: readonly string[] = []): Classes {
  const classDef = classes[classId]
  const extra = learned.filter(skillId => !classDef?.skills.some(entry => entry.skillId === skillId)).map(skillId => ({ skillId, minLevel: 1 }))
  return classDef && extra.length > 0 ? { ...classes, [classId]: { ...classDef, skills: [...classDef.skills, ...extra] } } : classes
}

/** 測試用的遊戲：預設固定種子、沒有怪物種類資料、新角色沒有起始配備。 */
export function createTestGame(place: GameMap | World, options: TestGameOptions = {}): Game {
  return createGame(gameOptionsOf(place, options))
}

/** 倍率全 1：基礎數值原樣。 */
const baseRates: Rates = { exp: 1, gold: 1, drop: 1 }

/** 已建好角色的遊戲（倍率預設全 1）；測試移動等與建角無關的行為時使用。 */
export function createGameWithCharacter(place: GameMap | World, options: TestGameOptions = {}): Game {
  const game = createTestGame(place, options)
  game.dispatch({ type: 'create-character', classId: options.classId ?? 'warden', name: '艾倫', points: options.points ?? wardenPoints })
  game.dispatch({ type: 'set-rates', ...baseRates, ...options.rates })
  game.drainEvents()
  if (!options.learned) return game
  const save = game.save(new Date('2026-12-14T00:00:00.000Z'))
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  return createGame({ ...gameOptionsOf(place, options), save: { ...save, learnedSkills: [...save.learnedSkills, ...options.learned] } })
}

/** 已建好角色、背包與身上裝備已是給定內容的遊戲（經由存檔讀入，與玩家重新開啟遊戲的路徑相同）。 */
export function createGameWithInventory(place: GameMap | World, inventory: InventoryFixture, options: TestGameOptions = {}): Game {
  const save = createGameWithCharacter(place, options).save(new Date('2026-12-14T00:00:00.000Z'))
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  const { character, storage = [], hotbar = save.hotbar } = options
  const restored = { ...save.character, ...character }
  return createGame({ ...gameOptionsOf(place, options), save: { ...save, character: { ...restored, highestLevel: Math.max(restored.highestLevel, restored.level) }, inventory: { ...inventory, pack: packOf(inventory.pack) }, storage: packOf(storage), hotbar } })
}

/** 依序回傳給定的值並循環；用來把命中與傷害的亂數釘死（核心每次出手先取命中、再取傷害浮動）。 */
export function scriptedRandom(...values: readonly number[]): Random {
  let index = 0
  return () => {
    const value = values[index % values.length]
    index += 1
    if (value === undefined) throw new Error('scriptedRandom 需要至少一個值')
    return value
  }
}

/** 木樁與首領共有的欄位：不會躲、血厚。 */
const stumpBase = {
  name: '木樁',
  behaviour: 'passive',
  maxHp: 40,
  attack: 5,
  defense: 2,
  hit: 0,
  dodge: 0,
  attackIntervalMs: 2000,
  magicResist: 0,
  exp: 10,
  reputation: 0,
  moveSpeed: 3,
  sightRange: 5,
} as const

/** 木樁：不會躲、血厚；測試以 overrides 改出需要的怪物。 */
export function monsterKind(overrides: Partial<OrdinaryMonsterKind> = {}): OrdinaryMonsterKind {
  return { ...stumpBase, leashRange: 50, respawnMs: 10_000, ...overrides }
}

/** 首領的測試版：木樁加 boss 欄位（重生 8 分鐘、追擊範圍 50、免疫四種無法行動的狀態、看穿隱身），traits 與 overrides 各改自己那一塊。 */
export function bossKind(traits: Partial<BossTraits> = {}, overrides: Partial<Omit<BossMonsterKind, 'boss'>> = {}): BossMonsterKind {
  return { ...stumpBase, name: '首領', ...overrides, boss: { respawnMs: 480_000, leashRange: 50, seesThroughStealth: true, statusImmune: ['stun', 'bind', 'freeze', 'sleep'], ...traits } }
}

/** 每個步長取一次事件，直到 done 成立或超過 maxMs；回傳累積的所有事件。 */
export function collectUntil(game: Game, done: (events: readonly GameEvent[]) => boolean, maxMs = 30_000): readonly GameEvent[] {
  const collected: GameEvent[] = []
  for (let elapsed = 0; elapsed < maxMs && !done(collected); elapsed += STEP_MS) {
    game.advance(STEP_MS)
    collected.push(...game.drainEvents())
  }
  return collected
}

export function collect(game: Game, ms: number): readonly GameEvent[] {
  return collectUntil(game, () => false, ms)
}
