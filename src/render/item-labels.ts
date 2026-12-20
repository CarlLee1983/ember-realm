import { roundWeight, type InventorySnapshot } from '../core/inventory'
import { encumbranceRules } from '../data/character'
import { satietyRules } from '../data/satiety'
import { loadBand, expeditionLoadPercent, type LoadBand } from '../core/encumbrance'
import type { ItemKind, Rarity } from '../core/items'

export const rarityLabels: Readonly<Record<Rarity, string>> = {
  common: '普通',
  uncommon: '優良',
  rare: '稀有',
  epic: '史詩',
}

export const kindLabels: Readonly<Record<ItemKind, string>> = {
  weapon: '武器',
  armor: '防具',
  ammo: '彈藥',
  consumable: '消耗品',
  misc: '雜物',
}

export const loadLabels: Readonly<Record<LoadBand, string>> = {
  normal: '正常',
  heavy: '偏重（停止自然回復）',
  overloaded: '超重（不能攻擊與施法）',
  full: '滿載（無法撿取、買入、領取）',
}

/** 負重換檔時訊息欄的文字。 */
export const loadMessages: Readonly<Record<LoadBand, string>> = {
  normal: '負重恢復正常',
  heavy: '你背得偏重，自然回復停止',
  overloaded: '你背得太重了，不能攻擊與施法',
  full: '負重已滿，無法再撿取、買入或領取東西',
}

// 重量保留至百分之一，先轉成整數再除。共用摘要不帶職業，兩套門檻都避免跨檔進位。
function displayPercent(weight: number, capacity: number): string {
  if (capacity <= 0) return '0.0'
  const ratio = Math.round(weight * 100) / capacity
  for (const digits of [1, 2, 3]) {
    const text = ratio.toFixed(digits)
    const value = Number(text)
    if (loadBand(value, 100) !== loadBand(weight, capacity)) continue
    if ([expeditionLoadPercent.heavy, expeditionLoadPercent.overloaded].some(limit => ratio < limit && value >= limit)) continue
    return text
  }
  return String(ratio)
}

export function satietyHint(value: number, casual: boolean): string {
  const { max, lowBelow, deathLoss } = satietyRules
  const rule = casual ? '休閒模式死亡不扣飽食度' : `只在死亡時扣 ${deathLoss} 點`
  return `飽食度 ${value} / ${max}。${rule}。低於 ${lowBelow * 100 / max}% 時停止自然回復 HP 和 MP，吃食物可補回。`
}

/** 例如「46 / 90（51.1%）」；背包視窗、角色視窗與底部面板共用。 */
export function loadSummary(weight: number, capacity: number): string {
  const percent = displayPercent(weight, capacity)
  return `${weight} / ${capacity}（${percent}%）`
}

export const lootHint = '打怪掉寶自動入袋，裝不下留在地上'

export function carryReadout({ weight, capacity, load, expeditionCarry }: Pick<InventorySnapshot, 'weight' | 'capacity' | 'load' | 'expeditionCarry'>) {
  const remaining = Math.max(0, roundWeight(capacity - weight))
  const percent = Number(displayPercent(weight, capacity)) + '%'
  const [label, consequence] = loadLabels[load].split('（')
  const threshold = expeditionCarry ? '達 ' + expeditionLoadPercent.heavy : '超過 ' + encumbranceRules.heavyAbove * 100
  const effect = consequence?.replace('）', '') ?? threshold + '% 停止自然回復'
  const detail = `負重 ${weight} / ${capacity}（${percent}）　剩餘 ${remaining}\n${label} · ${effect}\n${lootHint}`
  return { remaining, percent, label, effect, detail }
}
