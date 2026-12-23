import type { Game, Snapshot } from '../../core/game'
import { canCarry } from '../../core/encumbrance'
import { isValidQuantity, roundWeight } from '../../core/inventory'
import { enhancedName, isStackable, type ItemInfo } from '../../core/items'
import { reservedFor } from '../../data/smith'
import { rejectMessages } from './labels'
import { tradeKey } from './vault-search'

export type VaultState = Pick<Snapshot, 'inventory' | 'storage' | 'storageInfo' | 'trackedRecipeId'>
export type Direction = 'deposit' | 'withdraw'
type Stack = { readonly item: ItemInfo; readonly quantity: number }

export const directionLabels: Readonly<Record<Direction, string>> = { deposit: '存入', withdraw: '取出' }

/** 同一種、同強化階的道具共有幾件。 */
export const countOf = (entries: readonly Stack[], item: ItemInfo) =>
  entries.reduce((sum, entry) => sum + (tradeKey(entry) === tradeKey({ item }) ? entry.quantity : 0), 0)

/** 不能存入的原因；可以存入時為空字串。 */
export const depositBan = (item: ItemInfo) => item.quest ? '任務道具不能存入' : item.bound ? '綁定道具不能存入' : ''

/** 追蹤中的配方要留在背包的件數。 */
export const protectedCount = ({ inventory, trackedRecipeId }: VaultState, item: ItemInfo) =>
  item.enhancement ? 0 : Math.min(countOf(inventory.pack, item), reservedFor(trackedRecipeId, item.id))

/** 存取 count 件的手續費、之後的負重與不能成交的原因。 */
export function transferQuote({ inventory, storage, storageInfo }: VaultState, direction: Direction, item: ItemInfo, count: number) {
  const { gold, weight, capacity, pack } = inventory
  const { used, limit, withdrawFee } = storageInfo
  const incoming = direction === 'withdraw'
  const [held, stored] = [countOf(pack, item), countOf(storage, item)]
  const max = incoming ? stored : held
  const valid = isValidQuantity(count) && Number.isSafeInteger(count) && count <= max
  const moved = valid ? count : 0
  const fee = incoming ? withdrawFee : 0
  const load = roundWeight(weight + (incoming ? 1 : -1) * item.weight * moved)
  const slots = isStackable(item.kind) ? Number(!stored) : moved
  const reason = !incoming && depositBan(item) ? depositBan(item)
    : !valid ? '請輸入 1 到 ' + max + ' 的整數'
    : gold < fee ? '金幣不足，還差 ' + (fee - gold)
    : incoming && !canCarry(weight, item.weight * moved, capacity) ? '負重超出上限 ' + roundWeight(load - capacity)
    : !incoming && used + slots > limit ? '倉庫格數不足，還差 ' + (used + slots - limit) + ' 格' : ''
  return { max, valid, held, stored, fee, load, reason }
}

/** 雙擊一格時存入的件數：整格，但不動到配方保留的數量。 */
export const stackToStore = (now: VaultState, { item, quantity }: Stack) =>
  Math.min(quantity, countOf(now.inventory.pack, item) - protectedCount(now, item))

/** 倉庫已有、背包裡還能存的消耗品與雜物。 */
export function sameKinds(now: VaultState): Stack[] {
  const kinds = new Map(now.inventory.pack
    .filter(({ item }) => (item.kind === 'consumable' || item.kind === 'misc') && !depositBan(item) && countOf(now.storage, item) > 0)
    .map(({ item }) => [tradeKey({ item }), item] as const))
  return Array.from(kinds.values(), item => ({ item, quantity: countOf(now.inventory.pack, item) - protectedCount(now, item) }))
    .filter(({ quantity }) => quantity > 0)
}

export interface Receipt { ok: boolean; text: string }

export function transfer(game: Game, now: VaultState, direction: Direction, item: ItemInfo, quantity: number): Receipt {
  const { reason, fee } = transferQuote(now, direction, item, quantity)
  if (reason) return { ok: false, text: reason }
  const result = game.dispatch({ type: direction, itemId: item.id, enhancement: item.enhancement, quantity })
  if (!result.ok) return { ok: false, text: rejectMessages[result.reason] }
  return { ok: true, text: '已' + directionLabels[direction] + ' ' + enhancedName(item) + ' ×' + quantity + (fee ? '，手續費 ' + fee + ' 金幣' : '') }
}

export function gather(game: Game, now: VaultState): Receipt {
  const stacks = sameKinds(now)
  for (const { item, quantity } of stacks) {
    const receipt = transfer(game, now, 'deposit', item, quantity)
    if (!receipt.ok) return { ok: false, text: enhancedName(item) + '：' + receipt.text }
  }
  return { ok: true, text: '已存入同類 ' + stacks.length + ' 種' }
}
