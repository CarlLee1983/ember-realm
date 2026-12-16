import type { BotStrategy } from '../data/balance-strategies'
import { enhancementData } from '../data/enhancement'
import { ammoSlotId, equipmentSlots } from '../data/equipment'
import { items } from '../data/items'
import type { GearPolicy } from './balance-bot-gear'
import { arrowCount, foodCount, foodSatiety, gearScore, packCount, potionCount, restores, type PotionKind } from './balance-bot-support'
import { enhanceClassOf, previewEnhance } from './enhancement'
import type { Command, Game } from './game'
import type { ItemInfo } from './items'

/** 回城補給與花錢的流程（與 balance-bot.ts 同屬非遊戲規則，不計覆蓋率）。 */
export interface ShopContext {
  readonly game: Game
  readonly send: (command: Command) => boolean
  readonly strategy: BotStrategy
  readonly gear: GearPolicy
}

/** 回城補到的食物份數（挑戰首領時乘補給倍數）。 */
export const FOOD_TARGET = 3

type StockEntry = { readonly item: ItemInfo; readonly price: number }

/** 典型玩家把用不完的錢花在技能書上：等級夠、商人有賣的技能書買下來學會，放到快捷欄第一個空格。 */
function learnAffordableBooks({ game, send }: ShopContext, stock: readonly StockEntry[], goldNow: () => number) {
  for (const skill of game.snapshot().classSkills) {
    if (skill.status !== 'learnable') continue
    const entry = stock.find(candidate => {
      const use = items[candidate.item.id]?.use
      return use?.kind === 'learn-skill' && use.skillId === skill.id
    })
    if (!entry || goldNow() < entry.price) continue
    if (!send({ type: 'buy', itemId: entry.item.id }) || !send({ type: 'use-item', itemId: entry.item.id })) continue
    const empty = game.snapshot().hotbar.findIndex(slot => slot === null)
    if (empty >= 0) send({ type: 'set-hotbar', slot: empty, entry: { kind: 'skill', skillId: skill.id } })
  }
}

const enhanceRules = { items, slots: equipmentSlots, enhancement: enhancementData }

/**
 * 補給都買完之後，剩下的金幣（補給預算之外）拿去買普通強化卷軸，強化身上的必要欄位裝備（武器、身體、頭、手、腳依序）：
 * 只在安全線以內（核心匯出的強化預覽判定），不賭過線、不用熾燃卷軸。背包裡撿到的普通卷軸先用掉再買。
 */
function enhanceWorn({ game, send, gear }: ShopContext, stock: readonly StockEntry[], goldNow: () => number) {
  for (const slot of gear.slots) {
    for (;;) {
      const worn = gear.wornIn(game.snapshot(), slot)
      if (worn === null) break
      const enhanceClass = enhanceClassOf(enhanceRules, worn.id)
      const entry = stock.find(candidate => {
        const use = items[candidate.item.id]?.use
        return use?.kind === 'enhance' && use.blaze !== true && use.enhanceClass === enhanceClass
      })
      if (!entry) break
      const preview = previewEnhance(enhanceRules, { itemId: worn.id, enhancement: worn.enhancement }, entry.item.id)
      if (!preview.ok || !preview.safe) break
      const missing = packCount(game.snapshot(), entry.item.id) === 0
      if (missing && (goldNow() < entry.price || !send({ type: 'buy', itemId: entry.item.id }))) break
      if (!send({ type: 'enhance', scrollId: entry.item.id, target: { kind: 'slot', slot } })) break
    }
  }
}

/** 回城後的一趟買賣：換裝、賣雜物、補回城卷軸／藥水／箭矢、買得起的裝備升級、學技能書，最後把餘錢拿去強化。 */
export function shopTrip(ctx: ShopContext, supplyFactor = 1) {
  const { game, send, strategy, gear } = ctx
  const hpTarget = strategy.potions.hp * supplyFactor
  const mpTarget = strategy.potions.mp * supplyFactor
  const foodTarget = FOOD_TARGET * supplyFactor
  const read = () => game.snapshot()
  gear.equipBetter(send, read, read())
  /** 賣掉雜物與用不到的裝備；比身上好、只是等級未到而穿不上的裝備每個欄位留一件。 */
  const sellJunk = () => {
    const snap = read()
    for (const { item, quantity } of snap.inventory.pack) {
      const isGear = item.kind === 'weapon' || item.kind === 'armor'
      const surplus = quantity - (isGear && gear.isKeeper(snap, item) ? 1 : 0)
      if ((item.kind === 'misc' || isGear) && surplus > 0) send({ type: 'sell', itemId: item.id, quantity: surplus, enhancement: item.enhancement })
    }
  }
  sellJunk()
  const merchant = read().npcs.find(npc => npc.role === 'merchant')
  const stock = merchant?.stock ?? []
  const goldNow = () => read().inventory.gold
  const buy = (itemId: string, quantity: number) => send({ type: 'buy', itemId, quantity })
  const scroll = stock.find(entry => items[entry.item.id]?.use?.kind === 'return-to-settlement')
  const hasScroll = () => read().inventory.pack.some(entry => items[entry.item.id]?.use?.kind === 'return-to-settlement')
  if (scroll && !hasScroll() && goldNow() >= scroll.price) buy(scroll.item.id, 1)
  // 先備一半的藥水與箭矢，再看有沒有買得起的裝備，剩下的錢補滿藥水。
  const topUpPotions = (kind: PotionKind, target: number) => {
    const potionStock = stock.filter(entry => restores(entry.item.id, kind) > 0).sort((a, b) => b.price - a.price)
    for (const entry of potionStock) {
      const missing = target - potionCount(read(), kind)
      const affordable = Math.min(missing, Math.floor(goldNow() / entry.price))
      if (affordable > 0) buy(entry.item.id, affordable)
      if (potionCount(read(), kind) >= target) break
    }
  }
  const topUpAmmo = () => {
    const ammo = strategy.ammo
    const entry = ammo && stock.find(candidate => candidate.item.id === ammo.itemId)
    if (!ammo || !entry) return
    const quantity = Math.min(ammo.target - arrowCount(read(), strategy), Math.floor(goldNow() / entry.price))
    if (quantity > 0 && buy(ammo.itemId, quantity)) send({ type: 'equip', itemId: ammo.itemId, slot: ammoSlotId })
  }
  const topUpFood = () => {
    const foods = stock.filter(entry => foodSatiety(entry.item.id) > 0).sort((a, b) => foodSatiety(b.item.id) / b.price - foodSatiety(a.item.id) / a.price)
    const entry = foods[0]
    if (!entry) return
    const quantity = Math.min(foodTarget - foodCount(read()), Math.floor(goldNow() / entry.price))
    if (quantity > 0) buy(entry.item.id, quantity)
  }
  topUpPotions('hp', hpTarget / 2)
  topUpPotions('mp', mpTarget / 2)
  topUpAmmo()
  for (const slot of gear.slots) {
    const worn = gear.wornIn(read(), slot)
    const upgrade = stock
      .filter(entry => gear.slotOf(entry.item) === slot && gear.better(entry.item, worn) && entry.price <= goldNow())
      .sort((a, b) => gearScore(b.item) - gearScore(a.item))[0]
    if (upgrade && send({ type: 'buy', itemId: upgrade.item.id })) send({ type: 'equip', itemId: upgrade.item.id, slot })
  }
  topUpFood()
  topUpPotions('hp', hpTarget)
  topUpPotions('mp', mpTarget)
  learnAffordableBooks(ctx, stock, goldNow)
  sellJunk()
  enhanceWorn(ctx, stock, goldNow)
}
