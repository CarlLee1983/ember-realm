/** 重擊：對目前目標立刻出一次手，傷害乘上倍數、命中另外加成。 */
export interface StrikeEffect {
  readonly kind: 'strike'
  readonly damageMultiplier: number
  readonly hitBonus: number
}

/** 增益：持續一段時間，數值併入衍生數值。 */
export interface BuffEffect {
  readonly kind: 'buff'
  readonly durationMs: number
  /** 近戰傷害提升的百分比，以含裝備的近戰傷害計算。 */
  readonly meleeDamagePercent?: number
  /** 防禦增加的固定值。 */
  readonly defenseBonus?: number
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
  readonly effect: StrikeEffect | BuffEffect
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
