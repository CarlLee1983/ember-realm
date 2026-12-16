import type { MonsterKinds } from '../data/monsters'
import type { BuffEffect, SkillDef, Skills, StrikeEffect } from '../data/skills'
import type { WeaponTypes } from '../data/weapons'

const positiveInteger = (value: number) => Number.isInteger(value) && value >= 1
const probability = (value: number) => value > 0 && value <= 1

/** 怪物的法術也是技能資料；出手欄位與狀態欄位的開局檢查要連它們一起做，鍵是「怪物種類#序號」。 */
export function monsterSpellSkills(monsterKinds: MonsterKinds): Skills {
  return Object.fromEntries(Object.entries(monsterKinds).flatMap(([kind, { spells }]) => (spells ?? []).map((spell, index) => [`${kind}#${index}`, spell.skill] as const)))
}

function checkCost(id: string, skill: SkillDef) {
  const { hpCost, hpDamageRatio, castMs, tier, statusBonus, comboGain, requiresCombo } = skill
  if (tier !== undefined && !positiveInteger(tier)) throw new Error(`技能階要是正整數：${id}`)
  if (castMs !== undefined && !positiveInteger(castMs)) throw new Error(`施法動作時間要是正整數（毫秒）：${id}`)
  if (hpCost) {
    const { amount = 0, maxHpPercent = 0 } = hpCost
    if (!(amount >= 0 && maxHpPercent >= 0 && amount + maxHpPercent > 0 && maxHpPercent <= 100)) throw new Error(`耗 HP 要大於 0，百分比不超過 100：${id}`)
  }
  if (hpDamageRatio !== undefined && !(hpDamageRatio > 0 && hpCost)) throw new Error(`耗血傷害係數要大於 0，而且技能要有耗 HP：${id}`)
  if (statusBonus && !(statusBonus.multiplier > 0)) throw new Error(`條件加成的倍率要大於 0：${id}`)
  if (statusBonus?.perStack !== undefined && !(statusBonus.perStack > 0)) throw new Error(`條件加成的每層加成要大於 0：${id}`)
  if (statusBonus?.formId !== undefined && statusBonus.status !== 'form') throw new Error(`條件加成只有形態狀態能指定形態：${id}`)
  if (comboGain !== undefined && !positiveInteger(comboGain)) throw new Error(`連擊加層要是正整數：${id}`)
  if (requiresCombo !== undefined && !positiveInteger(requiresCombo)) throw new Error(`要求的連擊層數要是正整數：${id}`)
}

function checkStrike(id: string, effect: StrikeEffect) {
  for (const mark of effect.marks ?? []) {
    const { stacks, maxStacks, durationMs, strength } = mark
    if (!positiveInteger(durationMs)) throw new Error(`標記的持續時間要是正整數（毫秒）：${id}`)
    if ((stacks !== undefined && !positiveInteger(stacks)) || (maxStacks !== undefined && !positiveInteger(maxStacks))) throw new Error(`標記的層數與上限要是正整數：${id}`)
    if (strength !== undefined && !(strength >= 0)) throw new Error(`標記的強度不能是負的：${id}`)
  }
  if (effect.detonate && !(effect.detonate.perStackMultiplier > 0)) throw new Error(`引爆每層的傷害倍數要大於 0：${id}`)
}

function checkBuff(id: string, buff: BuffEffect) {
  if (buff.regenPercent !== undefined && !(buff.regenPercent > 0 && buff.regenPercent <= 100)) throw new Error(`增益的持續回復要在 0 到 100 之間（不含 0）：${id}`)
}

function checkPassive(id: string, skill: SkillDef, weaponTypes: WeaponTypes) {
  const { effect } = skill
  if (effect.kind !== 'passive') return
  if (skill.mpCost !== 0 || skill.cooldownMs !== 0 || skill.hpCost || skill.castMs) throw new Error(`被動技能不耗 MP、HP、沒有冷卻與施法時間：${id}`)
  const { when } = effect
  if (when?.hpBelow !== undefined && !(when.hpBelow > 0 && when.hpBelow <= 1)) throw new Error(`被動的 HP 比例條件要在 0 到 1 之間（不含 0）：${id}`)
  for (const type of when?.weaponTypes ?? []) if (!weaponTypes[type]) throw new Error(`被動要求了未知的武器類型：${id} → ${type}`)
  if (effect.reactionChanceBonus !== undefined && !probability(effect.reactionChanceBonus)) throw new Error(`被動的反應機率加成要在 0 到 1 之間（不含 0）：${id}`)
  if (effect.damagePercent !== undefined && !(effect.damagePercent > 0)) throw new Error(`被動的傷害加成百分比要大於 0：${id}`)
  if (effect.doubleDamageChance !== undefined && !probability(effect.doubleDamageChance)) throw new Error(`被動的雙倍傷害機率要在 0 到 1 之間（不含 0）：${id}`)
  if (effect.comboWindowMs !== undefined && !positiveInteger(effect.comboWindowMs)) throw new Error(`被動加長的連擊窗口要是正整數（毫秒）：${id}`)
  if (effect.comboMaxStacks !== undefined && !positiveInteger(effect.comboMaxStacks)) throw new Error(`被動提高的連擊層數上限要是正整數：${id}`)
  if (effect.companionSlots !== undefined && !(positiveInteger(effect.companionSlots) && when === undefined)) throw new Error(`被動給的名額要是正整數、而且不帶條件：${id}`)
}

/** 開局檢查技能資料的新欄位：技能階、耗 HP、施法時間、條件加成，以及魔法、治療、回魔、隱身、位移與被動的數字；不合就丟例外。 */
export function checkSkillData(skills: Skills, weaponTypes: WeaponTypes): void {
  for (const [id, skill] of Object.entries(skills)) {
    checkCost(id, skill)
    const { effect } = skill
    if (effect.kind === 'magic-damage' && !(effect.power > 0)) throw new Error(`魔法傷害的威力要大於 0：${id}`)
    if ((effect.kind === 'heal' || effect.kind === 'mp-restore') && !(effect.amount > 0)) throw new Error(`回復量要大於 0：${id}`)
    if (effect.kind === 'stealth' && !(positiveInteger(effect.durationMs) && (effect.onBreak === undefined || positiveInteger(effect.onBreak.durationMs)))) throw new Error(`隱身的持續時間要是正整數（毫秒）：${id}`)
    if (effect.kind === 'dash' && !positiveInteger(effect.distance)) throw new Error(`位移的距離要是正整數：${id}`)
    if (skill.beneficiary !== undefined && effect.kind !== 'heal' && effect.kind !== 'buff' && effect.kind !== 'shield') throw new Error(`友方技能只能是治療、增益或護盾：${id}`)
    if (effect.kind === 'rally' && effect.buff && !positiveInteger(effect.buff.durationMs)) throw new Error(`號令的增益持續時間要是正整數（毫秒）：${id}`)
    if (effect.kind === 'buff') checkBuff(id, effect)
    if (effect.kind === 'rally' && effect.buff) checkBuff(id, effect.buff)
    if (effect.kind === 'status' && effect.maxStacks !== undefined && !positiveInteger(effect.maxStacks)) throw new Error(`狀態的最大層數要是正整數：${id}`)
    if (effect.kind === 'strike') checkStrike(id, effect)
    checkPassive(id, skill, weaponTypes)
  }
}

/** 開局檢查怪物資料的遠程與法術欄位；不合就丟例外。法術的技能欄位（含形狀）另由 monsterSpellSkills 併進技能檢查。 */
export function checkMonsterData(monsterKinds: MonsterKinds): void {
  for (const [kind, { range, spells }] of Object.entries(monsterKinds)) {
    if (range !== undefined && !positiveInteger(range)) throw new Error(`怪物的射程要是正整數：${kind}`)
    for (const { skill, chance, cooldownMs } of spells ?? []) {
      const { effect } = skill
      const castable = effect.kind === 'magic-damage' || (effect.kind === 'strike' && !effect.onHit && effect.shots === undefined) || (effect.kind === 'status' && effect.target === 'enemy')
      if (!castable) throw new Error(`怪物的法術只能是物理重擊（不帶附帶狀態與連射）、魔法傷害或對敵人的狀態：${kind} → ${skill.name}`)
      if (skill.range === undefined && skill.shape?.kind !== 'self-circle') throw new Error(`怪物的法術要給射程（自身圓可省略，用半徑）：${kind} → ${skill.name}`)
      if (!probability(chance)) throw new Error(`怪物法術的機率要在 0 到 1 之間（不含 0）：${kind} → ${skill.name}`)
      if (!Number.isInteger(cooldownMs) || cooldownMs < 0) throw new Error(`怪物法術的冷卻要是非負整數（毫秒）：${kind} → ${skill.name}`)
    }
  }
}
