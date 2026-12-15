import type { AttributeKey, DerivedStatKey } from './character'
import type { OnHitStatus, HarmfulStatus, StatusKind } from './status'

/** 重擊：對目前目標立刻出一次手，傷害乘上倍數、命中另外加成。 */
export interface StrikeEffect {
  readonly kind: 'strike'
  readonly damageMultiplier: number
  readonly hitBonus: number
}

/**
 * 魔法傷害（見 GLOSSARY「魔法傷害」）：（power + 魔法傷害數值）乘變異，再套目標魔法抗性；必中、不吃防禦、不判迴避、不暴擊。
 * power 是這個技能（階）的基礎威力；怪物施放時沒有魔法傷害數值，只看 power。
 */
export interface MagicDamageEffect {
  readonly kind: 'magic-damage'
  readonly power: number
}

/** 治療自己：回復量 = amount + 智力階梯的魔法傷害加成，不吃魔法抗性、不吃裝備的魔法傷害。 */
export interface HealEffect {
  readonly kind: 'heal'
  readonly amount: number
}

/** 回復自己的 MP 固定量（補到上限為止）。 */
export interface MpRestoreEffect {
  readonly kind: 'mp-restore'
  readonly amount: number
}

/**
 * 隱身（見 GLOSSARY「隱身」）：持續 durationMs；出手攻擊或受到傷害就解除，移動、用藥與耗 HP 不解除。
 * onBreak：被這兩件事解除（到期不算）時立刻觸發的增益。
 */
export interface StealthEffect {
  readonly kind: 'stealth'
  readonly durationMs: number
  readonly onBreak?: BuffEffect
}

/** 位移：朝已鎖定的目標衝最多 distance 格，路上遇到不能走或被占的格子就停在前一格；不穿牆、不解除隱身。 */
export interface DashEffect {
  readonly kind: 'dash'
  readonly distance: number
}

/** 被動效果的條件：全部成立才生效；沒給的條件不限。 */
export interface PassiveCondition {
  /** 目前 HP 佔上限的比例低於這個值。 */
  readonly hpBelow?: number
  /** 手上武器的類型（WeaponTypes 的鍵）要在這份清單裡；徒手不符合。 */
  readonly weaponTypes?: readonly string[]
}

/**
 * 被動技能：不耗 MP、沒有冷卻、學會就永久生效、不進快捷欄。條件成立時各項效果才算數：
 * bonuses 併入衍生數值；reactionChanceBonus 提高生效中的反應效果（例如反擊姿態）的觸發機率；
 * damagePercent 提高玩家物理出手的傷害百分比；onHit 與 doubleDamageChance 在物理出手命中時依機率生效。
 */
export interface PassiveEffect {
  readonly kind: 'passive'
  readonly when?: PassiveCondition
  readonly bonuses?: Partial<Record<DerivedStatKey, number>>
  readonly reactionChanceBonus?: number
  readonly damagePercent?: number
  readonly onHit?: OnHitStatus
  /** 命中時造成雙倍傷害的機率，0 到 1。 */
  readonly doubleDamageChance?: number
}

/**
 * 反應效果：受擊時的機率反應。目前只有「被近戰攻擊命中前」，結果固定是迴避加反擊（見 GLOSSARY「反擊」）；
 * 反擊傷害走一般近戰傷害乘 counterMultiplier，不耗 MP。
 */
export interface ReactionEffect {
  readonly trigger: 'before-melee-hit'
  /** 觸發機率，0 到 1。 */
  readonly chance: number
  /** 條件：目前 HP 佔上限的比例低於這個值才觸發。 */
  readonly hpBelow?: number
  /** 條件：手上武器的類型（WeaponTypes 的鍵）要在這份清單裡；沒給就不限，徒手也算。 */
  readonly weaponTypes?: readonly string[]
  readonly counterMultiplier: number
}

/** 增益：持續一段時間，數值併入衍生數值。 */
export interface BuffEffect {
  readonly kind: 'buff'
  readonly durationMs: number
  /** 近戰傷害提升的百分比，以含裝備的近戰傷害計算。 */
  readonly meleeDamagePercent?: number
  /**
   * 直接加在衍生數值上的固定值；攻擊速度（attackSpeed）與移動速度（moveSpeed）以 100 為基準，減速狀態用同一組鍵降低，
   * 百分比減傷（damageReduction）各來源相加後有上限。
   */
  readonly bonuses?: Partial<Record<DerivedStatKey, number>>
  /** 臨時屬性點：加在屬性上再查斷點表，不受屬性硬上限約束、不存檔、不影響配點與重置。 */
  readonly attributes?: Partial<Record<AttributeKey, number>>
  /** 生效期間的反應效果（例如反擊姿態）。 */
  readonly reaction?: ReactionEffect
}

/** 對目標施加狀態：成功率 = 基礎成功率 − 目標魔法抗性的階梯減免 − 目標對這個狀態的抗性，夾在上下限之間。 */
export interface StatusEffect {
  readonly kind: 'status'
  readonly status: HarmfulStatus
  /** enemy：對選定的目標與範圍內的怪物；self：施放者自己。 */
  readonly target: 'enemy' | 'self'
  readonly durationMs: number
  /** 減速是拉長移動與攻擊間隔的百分比、持續傷害是每次結算的傷害；其他狀態不用。 */
  readonly strength?: number
  /** 基礎成功率（百分點，0 到 100）。 */
  readonly successPercent: number
}

/** 護盾：施放者自己得到一層限時吸收量（固定值加最大 HP 的比例）；不疊加，重施取較大者。 */
export interface ShieldEffect {
  readonly kind: 'shield'
  readonly durationMs: number
  readonly amount: number
  /** 再加上最大 HP 的百分比。 */
  readonly maxHpPercent?: number
}

/**
 * 目標形狀（見 GLOSSARY「目標形狀」）；長度、寬度、半徑都以格計，距離用切比雪夫距離。
 * 單體與直線、以目標為中心的圓要先選定目標；以自身為中心的圓不需要。
 * maxTargets 是單次最多影響幾隻，超過時留下離中心近的（等距再依怪物 id 由小到大）。
 */
export type TargetShape =
  | { readonly kind: 'single' }
  /** 從施放者朝目標方向延伸 length 格、寬 width 格（含目標之後）。 */
  | { readonly kind: 'line'; readonly length: number; readonly width: number; readonly maxTargets: number }
  | { readonly kind: 'target-circle'; readonly radius: number; readonly maxTargets: number }
  | { readonly kind: 'self-circle'; readonly radius: number; readonly maxTargets: number }

/** 耗 HP：固定值加最大 HP 的百分比（無條件捨去）；出手成功時直接扣，不被護盾吸收、不觸發睡眠與隱身的受傷解除。 */
export interface HpCost {
  readonly amount?: number
  readonly maxHpPercent?: number
}

/** 條件加成：施放者身上有這個狀態時，這一擊的傷害乘 multiplier（先讀加成，再由出手解除該狀態）。 */
export interface StatusBonus {
  readonly status: StatusKind
  readonly multiplier: number
}

export interface SkillDef {
  readonly name: string
  readonly description: string
  readonly mpCost: number
  readonly cooldownMs: number
  /** 技能階（見 GLOSSARY「技能階」）：只有有階梯的法術給；資料用來排序與顯示，威力與回復量由各效果自己的數字決定。 */
  readonly tier?: number
  /** 耗 HP 的技能；HP 不夠「消耗 + 1」時被拒（not-enough-hp）。 */
  readonly hpCost?: HpCost
  /** 耗掉的 HP 乘這個係數，加在每個目標的傷害上（耗血重擊）。 */
  readonly hpDamageRatio?: number
  /** 施法動作時間（毫秒）：施放後這段時間內不能再出手（普攻與其他技能），不會被打斷；與普通攻擊共用下次出手時間。 */
  readonly castMs?: number
  readonly statusBonus?: StatusBonus
  /** 射程（格）；沒給就用手上武器的射程（徒手與近戰為 1）。 */
  readonly range?: number
  /** 目標形狀；沒給就是單體。 */
  readonly shape?: TargetShape
  /** 手上武器的類型必須在這份清單裡（WeaponTypes 的鍵）；沒給就不限。 */
  readonly requiresWeapon?: readonly string[]
  /** 出手要扣的彈藥支數；手上武器吃彈藥時才扣，沒給就是 1。 */
  readonly ammoCost?: number
  /** 法術：沉默會擋住它；沒給就是技藝，沉默擋不住。 */
  readonly spell?: boolean
  readonly effect: StrikeEffect | MagicDamageEffect | HealEffect | MpRestoreEffect | StealthEffect | DashEffect | PassiveEffect | BuffEffect | StatusEffect | ShieldEffect
}

export type Skills = Readonly<Record<string, SkillDef>>

/** 守爐衛的主動技能；鍵是快捷欄與存檔引用的 id。哪個職業幾級學得會、怎麼取得，見職業資料的技能清單與技能書。 */
export const skills: Skills = {
  'flame-strike': {
    name: '烈焰重擊',
    description: '對目前目標揮出一記重擊，傷害 1.8 倍，命中提高',
    mpCost: 8,
    cooldownMs: 6000,
    effect: { kind: 'strike', damageMultiplier: 1.8, hitBonus: 15 },
  },
  'battle-fervor': {
    name: '戰意燃燒',
    description: '20 秒內近戰傷害提高 30%',
    mpCost: 10,
    cooldownMs: 30_000,
    effect: { kind: 'buff', durationMs: 20_000, meleeDamagePercent: 30 },
  },
  'ash-ward': {
    name: '灰燼護體',
    description: '20 秒內防禦增加 6 點',
    mpCost: 10,
    cooldownMs: 30_000,
    effect: { kind: 'buff', durationMs: 20_000, bonuses: { defense: 6 } },
  },
}
