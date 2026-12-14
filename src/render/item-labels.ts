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
