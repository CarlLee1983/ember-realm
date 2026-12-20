import type { StockEntry } from '../core/map'
import { buffStock } from './items'
import { resetPrices } from './prices'

/** 引燈港沿用灰冠堡的入門裝備，沿海目標裝備由冒險取得。 */
export const portStock: readonly StockEntry[] = [
  { itemId: 'hp-potion', price: 30 },
  { itemId: 'greater-hp-potion', price: 90 },
  { itemId: 'superior-hp-potion', price: 300 },
  { itemId: 'mp-potion', price: 30 },
  { itemId: 'greater-mp-potion', price: 90 },
  { itemId: 'superior-mp-potion', price: 300 },
  { itemId: 'return-scroll', price: 60 },
  { itemId: 'hearth-cake', price: 8 },
  { itemId: 'smoked-jerky', price: 20 },
  { itemId: 'weapon-enhance-scroll', price: 500 },
  { itemId: 'armor-enhance-scroll', price: 350 },
  { itemId: 'attribute-reset', price: resetPrices },
  { itemId: 'bastion-saber', price: 1500 },
  { itemId: 'bastion-greatsword', price: 1900 },
  { itemId: 'bastion-mace', price: 1800 },
  { itemId: 'bastion-crossbow', price: 1700 },
  { itemId: 'bastion-staff', price: 1700 },
  { itemId: 'bastion-daggers', price: 1600 },
  { itemId: 'bastion-whirlblade', price: 1600 },
  { itemId: 'bastion-lampstaff', price: 1600 },
  { itemId: 'bastion-helm', price: 800 },
  { itemId: 'steel-gauntlets', price: 330 },
  { itemId: 'steel-greaves', price: 400 },
  { itemId: 'bastion-vest', price: 900 },
  { itemId: 'bastion-hauberk', price: 1300 },
  { itemId: 'bastion-plate', price: 1600 },
  { itemId: 'ash-arrow', price: 2 },
  ...buffStock,
]
