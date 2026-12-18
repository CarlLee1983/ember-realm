import type { SkillRule } from '../data/balance-strategies'
import { items } from '../data/items'
import { FOOD_TARGET } from './balance-bot-shop'
import { foodCount, foodSatiety, packCount, restores } from './balance-bot-support'
import type { createGearPolicy } from './balance-bot-gear'
import { loadBand } from './encumbrance'
import type { Snapshot } from './game'
import { lootWeight, roundWeight } from './inventory'
import { itemInfo } from './items'

/** 撿到的普通強化卷軸最多帶這麼多張（強化只到安全線，多的只是占重量）。 */
const SCROLL_CARRY = 6
/** 背包最多撿到幾份食物。 */
const FOOD_CARRY = 6

/** 出手優先序的這一項現在該不該試（條件都成立；能不能放由核心判定）。 */
export function ruleApplies(rule: SkillRule, snap: Snapshot, monsterMaxHp: number, hpRatio: number): boolean {
  return (
    (rule.targetMaxHpAtLeast === undefined || monsterMaxHp >= rule.targetMaxHpAtLeast) &&
    (rule.hpBelow === undefined || hpRatio < rule.hpBelow) &&
    (rule.unlessBuffed === undefined || !snap.buffs.some(buff => buff.skillId === rule.skillId)) &&
    (rule.unlessStatus === undefined || !snap.statuses.some(status => status.kind === rule.unlessStatus)) &&
    (rule.comboAtLeast === undefined || (snap.statuses.find(status => status.kind === 'combo')?.stacks ?? 0) >= rule.comboAtLeast) &&
    (rule.needsCompanion === undefined || snap.companions.length > 0) &&
    (rule.unlessCompanion === undefined || snap.companions.length === 0)
  )
}

/** 撿東西的口袋：金幣、進行中的收集任務要的道具、缺的藥水、普通強化卷軸、比身上好（或還穿不上）的必要欄位裝備。questItem 是進行中的收集任務要的道具 id（沒有為 null）。 */
export function isWantedLoot(gear: ReturnType<typeof createGearPolicy>, ground: Snapshot['groundItems'][number], snap: Snapshot, hpStocked: boolean, mpStocked: boolean, questItem: string | null): boolean {
  if (ground.loot.kind === 'gold') return true
  if (ground.loot.itemId === questItem) return true
  const item = items[ground.loot.itemId]
  if (item?.kind === 'consumable') {
    if (foodSatiety(ground.loot.itemId) > 0) {
      const carried = foodCount(snap)
      if (carried >= FOOD_CARRY) return false
      // 封技變身有時限。口糧已足時，避免為多帶食物而失去自然回復。
      if (snap.form?.skillRule !== 'block' || carried < FOOD_TARGET) return true
      const weight = roundWeight(snap.inventory.weight + lootWeight(items, ground.loot))
      return loadBand(weight, snap.inventory.capacity) === 'normal'
    }
    const scroll = item.use?.kind === 'enhance' && item.use.blaze !== true && packCount(snap, ground.loot.itemId) < SCROLL_CARRY
    return scroll || (!hpStocked && restores(ground.loot.itemId, 'hp') > 0) || (!mpStocked && restores(ground.loot.itemId, 'mp') > 0)
  }
  if (item?.kind !== 'weapon' && item?.kind !== 'armor') return false
  const info = itemInfo(items, ground.loot.itemId)
  return info !== null && gear.worthPicking(info, snap)
}
