import type { HarmfulStatus } from './status'

/** 重擊：對目前目標立刻出一次手，傷害乘上倍數、命中另外加成。 */
export interface StrikeEffect {
  readonly kind: 'strike'
  readonly damageMultiplier: number
  readonly hitBonus: number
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
  /** 防禦增加的固定值。 */
  readonly defenseBonus?: number
  /** 攻擊速度（衍生數值 attackSpeed，100 為基準）增加的固定值；減速狀態用同一個鍵降低。 */
  readonly attackSpeedBonus?: number
  /** 移動速度（衍生數值 moveSpeed，100 為基準）增加的固定值。 */
  readonly moveSpeedBonus?: number
  /** 百分比減傷（衍生數值 damageReduction）增加的百分點；各來源相加有上限。 */
  readonly damageReductionBonus?: number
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

export interface SkillDef {
  readonly name: string
  readonly description: string
  readonly mpCost: number
  readonly cooldownMs: number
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
  readonly effect: StrikeEffect | BuffEffect | StatusEffect | ShieldEffect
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
    effect: { kind: 'buff', durationMs: 20_000, defenseBonus: 6 },
  },
}
