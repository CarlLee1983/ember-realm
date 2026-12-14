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
  /** 攻擊提升的百分比，以含裝備的攻擊計算。 */
  readonly attackPercent?: number
  /** 防禦增加的固定值。 */
  readonly defenseBonus?: number
}

export interface SkillDef {
  readonly name: string
  readonly description: string
  readonly mpCost: number
  readonly cooldownMs: number
  readonly effect: StrikeEffect | BuffEffect
}

export type Skills = Readonly<Record<string, SkillDef>>

/** 劍士的主動技能（一級就能用，沒有學習系統）；鍵是快捷欄與存檔引用的 id。數值平衡在 ticket 13 調整。 */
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
    description: '20 秒內攻擊提高 30%',
    mpCost: 10,
    cooldownMs: 30_000,
    effect: { kind: 'buff', durationMs: 20_000, attackPercent: 30 },
  },
  'ash-ward': {
    name: '灰燼護體',
    description: '20 秒內防禦增加 6 點',
    mpCost: 10,
    cooldownMs: 30_000,
    effect: { kind: 'buff', durationMs: 20_000, defenseBonus: 6 },
  },
}
