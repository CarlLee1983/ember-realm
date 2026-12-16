import { statusRules, type HarmfulStatus, type OnHitStatus } from '../data/status'
import type { WeaponTypes } from '../data/weapons'
import type { Items } from './items'
import type { ReactionEffect, Skills } from './skills'

const positiveInteger = (value: number) => Number.isInteger(value) && value >= 1

/** 強度只有減速（百分比，1 到上限）與持續傷害（每次的傷害，正整數）用；其他狀態不需要。 */
function checkStrength(status: HarmfulStatus, strength: number | undefined, label: string) {
  if (status === 'slow' && !(strength !== undefined && positiveInteger(strength) && strength <= statusRules.slowMaxPercent)) throw new Error(`減速的強度要是 1 到 ${statusRules.slowMaxPercent} 的整數：${label}`)
  if (status === 'dot' && !(strength !== undefined && positiveInteger(strength))) throw new Error(`持續傷害的強度要是正整數：${label}`)
}

/** 命中附帶狀態（彈藥與被動技能共用）：機率、持續時間與強度。 */
function checkOnHit(onHit: OnHitStatus, label: string) {
  if (!(onHit.chance > 0 && onHit.chance <= 1)) throw new Error(`命中附帶狀態的機率要在 0 到 1 之間（不含 0）：${label}`)
  if (!positiveInteger(onHit.durationMs)) throw new Error(`命中附帶狀態的持續時間要是正整數（毫秒）：${label}`)
  checkStrength(onHit.status, onHit.strength, label)
}

function checkReaction(reaction: ReactionEffect, weaponTypes: WeaponTypes, label: string) {
  if (!(reaction.chance > 0 && reaction.chance <= 1)) throw new Error(`反應的機率要在 0 到 1 之間（不含 0）：${label}`)
  if (!(reaction.counterMultiplier > 0)) throw new Error(`反擊的倍率要大於 0：${label}`)
  if (reaction.hpBelow !== undefined && !(reaction.hpBelow > 0 && reaction.hpBelow <= 1)) throw new Error(`反應的 HP 比例條件要在 0 到 1 之間（不含 0）：${label}`)
  for (const type of reaction.weaponTypes ?? []) if (!weaponTypes[type]) throw new Error(`反應要求了未知的武器類型：${label} → ${type}`)
}

/** 開局檢查技能與彈藥資料的狀態欄位：持續時間、成功率、強度、護盾吸收量、反應的機率與條件、命中附帶狀態；不合就丟例外。 */
export function checkStatusData(skills: Skills, items: Items, weaponTypes: WeaponTypes): void {
  for (const [id, { effect }] of Object.entries(skills)) {
    if (effect.kind === 'status') {
      if (!positiveInteger(effect.durationMs)) throw new Error(`狀態的持續時間要是正整數（毫秒）：${id}`)
      if (!(effect.successPercent >= 0 && effect.successPercent <= 100)) throw new Error(`狀態的成功率要在 0 到 100 之間：${id}`)
      checkStrength(effect.status, effect.strength, id)
    } else if (effect.kind === 'shield') {
      if (!positiveInteger(effect.durationMs)) throw new Error(`護盾的持續時間要是正整數（毫秒）：${id}`)
      if (!(effect.amount >= 0 && (effect.maxHpPercent ?? 0) >= 0 && effect.amount + (effect.maxHpPercent ?? 0) > 0)) throw new Error(`護盾的吸收量要大於 0：${id}`)
    } else if (effect.kind === 'strike' && effect.onHit) {
      checkOnHit(effect.onHit, id)
    } else if (effect.kind === 'buff' && effect.reaction) {
      checkReaction(effect.reaction, weaponTypes, id)
    } else if (effect.kind === 'passive' && effect.onHit) {
      checkOnHit(effect.onHit, id)
    }
  }
  for (const [id, { ammo }] of Object.entries(items)) if (ammo?.onHit) checkOnHit(ammo.onHit, id)
}
