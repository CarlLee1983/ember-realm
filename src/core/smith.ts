import { items as catalog } from '../data/items'
import { recipeOf, type Recipe } from '../data/smith'
import { addItem, countInPack, removeItem, roundWeight, totalWeight, type InventorySnapshot, type InventoryState } from './inventory'
import { isBound, itemInfo, type ItemInfo, type Items } from './items'

export type CraftRejection = 'unknown-recipe' | 'missing-materials' | 'insufficient-gold' | 'overweight'
type Refusal = { readonly ok: false; readonly reason: CraftRejection }
type Load = Pick<InventorySnapshot, 'gold' | 'weight' | 'capacity'>

/** 先扣料再算成品入袋後的總重。預覽用畫面快照，成交重新查驗當前背包與道具表。 */
function planCraft({ gold, weight, capacity }: Load, items: Items, recipeId: string, available: (id: string) => number):
  | { readonly ok: true; readonly recipe: Recipe; readonly item: ItemInfo; readonly weight: number }
  | Refusal {
  const recipe = recipeOf(recipeId)
  const item = recipe && itemInfo(items, recipe.itemId)
  if (!recipe || !item || (item.kind !== 'weapon' && item.kind !== 'armor')) return { ok: false, reason: 'unknown-recipe' }
  for (const { itemId, quantity } of recipe.materials) {
    const material = items[itemId]
    if (!material || material.kind !== 'misc' || material.timed || isBound(material) || available(itemId) < quantity) return { ok: false, reason: 'missing-materials' }
    weight -= quantity * material.weight
  }
  if (gold < recipe.fee) return { ok: false, reason: 'insufficient-gold' }
  weight = roundWeight(weight + item.weight)
  return weight > capacity ? { ok: false, reason: 'overweight' } : { ok: true, recipe, item, weight }
}

export function countMaterial(pack: InventorySnapshot['pack'], id: string): number {
  return pack.reduce((sum, { item, quantity, remainingMs }) =>
    item.id === id && item.kind === 'misc' && item.enhancement === 0 && !item.bound && !item.quest && remainingMs === null
      ? sum + quantity : sum, 0)
}

export function previewCraft(inventory: Load & Pick<InventorySnapshot, 'pack'>, recipeId: string):
  | { readonly ok: true; readonly weight: number }
  | Refusal {
  const plan = planCraft(inventory, catalog, recipeId, id => countMaterial(inventory.pack, id))
  return plan.ok ? { ok: true, weight: plan.weight } : plan
}

export function craftItem(inventory: InventoryState, items: Items, recipeId: string, capacity: number):
  | { readonly ok: true; readonly inventory: InventoryState; readonly item: ItemInfo; readonly fee: number }
  | Refusal {
  const load = { gold: inventory.gold, weight: totalWeight(inventory, items), capacity }
  const plan = planCraft(load, items, recipeId, id => countInPack(inventory.pack, id))
  if (!plan.ok) return plan
  const { recipe, item } = plan
  for (const { itemId, quantity } of recipe.materials) {
    const removed = removeItem(inventory, itemId, quantity)
    if (!removed) return { ok: false, reason: 'missing-materials' }
    inventory = removed
  }
  const result = addItem(inventory, items, item.id, 1)
  return { ok: true, item, fee: recipe.fee, inventory: { ...result, gold: result.gold - recipe.fee } }
}
