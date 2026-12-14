import type { LoadBand } from '../core/encumbrance'
import type { EquipmentSlot, ItemKind, Rarity } from '../core/items'

export const rarityLabels: Readonly<Record<Rarity, string>> = {
  common: '普通',
  uncommon: '優良',
  rare: '稀有',
  epic: '史詩',
}

export const kindLabels: Readonly<Record<ItemKind, string>> = {
  weapon: '武器',
  armor: '防具',
  consumable: '消耗品',
  misc: '雜物',
}

export const slotLabels: Readonly<Record<EquipmentSlot, string>> = {
  weapon: '武器',
  armor: '防具',
}

export const loadLabels: Readonly<Record<LoadBand, string>> = {
  normal: '正常',
  heavy: '過重（停止自然回復）',
  full: '已滿（無法撿取）',
}

/** 負重換檔時訊息欄的文字。 */
export const loadMessages: Readonly<Record<LoadBand, string>> = {
  normal: '負重恢復正常',
  heavy: '你背得太重了，自然回復停止',
  full: '負重已滿，無法再撿取東西',
}

/** 例如「46 / 90（51.1%）」；背包視窗、角色視窗與底部面板共用。 */
export function loadSummary(weight: number, capacity: number): string {
  const percent = capacity > 0 ? ((weight / capacity) * 100).toFixed(1) : '0.0'
  return `${weight} / ${capacity}（${percent}%）`
}
