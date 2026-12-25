import type { ClassDef } from '../data/classes'
import { items } from '../data/items'
import { monsterKinds } from '../data/monsters'
import type { BotStrategy } from '../data/balance-strategies'
import type { QuestDef } from '../data/quests'
import type { TrainingZone } from '../data/zones'
import { growthRules, mapAttributes, type Attributes, type DerivedStats } from './character'
import type { Snapshot } from './game'
import type { ItemInfo } from './items'
import { connectionsFrom } from './overland'
import { zoneMonsters } from './zones'
import type { World } from './world'

/** 平衡模擬腳本的純函式輔助（與 balance-bot.ts 同屬非遊戲規則，不計覆蓋率）。 */

/** 進場夾具與整程共用輪替。重播已配的點數，讓跳過滿值屬性後的下一點也能接續。 */
export function pointPlan(classDef: ClassDef, strategy: BotStrategy, points: number) {
  const rotation = strategy.pointRotation
  let cursor = 0
  function next(current: Attributes) {
    for (let tried = 0; tried < rotation.length; tried += 1) {
      const key = rotation[cursor++ % rotation.length]
      if (current[key] < growthRules.attributeHardCap) return key
    }
    return undefined
  }
  const attributes = { ...mapAttributes(key => classDef.attributes[key] + strategy.creation[key]) }
  let unspentPoints = points
  while (unspentPoints > 0) {
    const key = next(attributes)
    if (!key) break
    attributes[key] += 1
    unspentPoints -= 1
  }
  return { attributes, unspentPoints, next }
}

export type Tile = { readonly x: number; readonly y: number }
export const distance = (a: Tile, b: Tile) => Math.hypot(a.x - b.x, a.y - b.y)

/** 裝備好壞的粗略分數：典型玩家看攻擊、魔法傷害與防禦，命中與迴避算一點。 */
export const gearScore = (item: { readonly bonuses?: ItemInfo['bonuses'] } | null) =>
  item ? (item.bonuses?.weaponAttack ?? 0) + (item.bonuses?.magicDamage ?? 0) + (item.bonuses?.defense ?? 0) + ((item.bonuses?.weaponHit ?? 0) + (item.bonuses?.dodge ?? 0)) / 4 : 0

/** 職業穿得了、策略也肯用這件裝備（武器類型與防具材質都在清單裡）；典型玩家不買穿不了的東西。 */
export const usableBy = (classDef: ClassDef, strategy: BotStrategy, item: Pick<ItemInfo, 'weaponType' | 'armorMaterial'>) =>
  (item.weaponType === undefined || (classDef.weaponTypes.includes(item.weaponType) && strategy.weaponTypes.includes(item.weaponType))) &&
  (item.armorMaterial === undefined || classDef.armorMaterials.includes(item.armorMaterial))

/** 典型玩家不去碰打不動的怪：策略指定的輸出（近戰、遠程或主力法術，物理要扣防禦）要在 KILL_WITHIN_MS 內打倒它。 */
export const KILL_WITHIN_MS = 40_000
export const canKill = (monster: { readonly kind: string; readonly hp: number }, damageRule: BotStrategy['damage'], derived: DerivedStats) => {
  const kind = monsterKinds[monster.kind]
  if (kind === undefined) return false
  const { stat, bonus = 0, ignoresDefense } = damageRule
  const damage = derived[stat] + bonus - (ignoresDefense ? 0 : kind.defense)
  return monster.hp / Math.max(1, damage) <= KILL_WITHIN_MS / 1000
}

/** 等級任務的目標在這一區：擊殺型看目標怪物是不是這區的一般怪，收集型看任務道具是不是這區一般怪的掉寶。 */
export const questTargetsZone = (quest: QuestDef, zone: Pick<TrainingZone, 'shallow' | 'deep'>) => {
  const { objective } = quest
  const kinds = zoneMonsters(zone)
  return objective.kind === 'kill' ? kinds.includes(objective.monster) : kinds.some(kind => monsterKinds[kind]?.loot?.entries.some(entry => entry.itemId === objective.itemId))
}

/** 該種類怪物所在的地圖。 */
export function mapOfKind(world: World, kind: string): string {
  const found = Object.entries(world.maps).find(([, map]) => [...map.monsterSpawns, ...map.bossSpawns].some(spawn => spawn.kind === kind))
  if (!found) throw new Error('沒有地圖生成 ' + kind)
  return found[0]
}

/** 從 from 往 to 走時下一個要踏的場景切換點（地圖相連成圖，廣度優先找最短）。 */
export function nextPortal(world: World, from: string, to: string): Tile {
  const queue: { readonly mapId: string; readonly first: Tile | null }[] = [{ mapId: from, first: null }]
  const seen = new Set([from])
  for (const { mapId, first } of queue) {
    if (mapId === to && first) return first
    for (const portal of connectionsFrom(world, mapId)) {
      if (seen.has(portal.to)) continue
      seen.add(portal.to)
      queue.push({ mapId: portal.to, first: first ?? portal.at })
    }
  }
  throw new Error('走不到 ' + to)
}

export const restoreOf = (itemId: string) => {
  const use = items[itemId]?.use
  return use?.kind === 'restore' ? use : null
}

/** 食物恢復的飽食度；不是食物為 0。 */
export const foodSatiety = (itemId: string): number => {
  const use = items[itemId]?.use
  return use?.kind === 'eat' ? use.satiety : 0
}

/** 背包裡的食物份數。 */
export const foodCount = (snap: Snapshot): number => snap.inventory.pack.filter(entry => foodSatiety(entry.item.id) > 0).reduce((sum, entry) => sum + entry.quantity, 0)

/** 背包裡恢復量最小的食物（不浪費大份的）；沒有就是 null。 */
export function smallestFood(snap: Snapshot): string | null {
  const foods = snap.inventory.pack.filter(entry => foodSatiety(entry.item.id) > 0)
  return [...foods].sort((a, b) => foodSatiety(a.item.id) - foodSatiety(b.item.id))[0]?.item.id ?? null
}

export type PotionKind = 'hp' | 'mp'
export const restores = (itemId: string, kind: PotionKind) => restoreOf(itemId)?.[kind] ?? 0

/** 背包裡回復量最大的藥水（沒有就是 null）。 */
export function bestPotion(snap: Snapshot, kind: PotionKind): string | null {
  const potions = snap.inventory.pack.filter(entry => restores(entry.item.id, kind) > 0)
  const best = [...potions].sort((a, b) => restores(b.item.id, kind) - restores(a.item.id, kind))[0]
  return best?.item.id ?? null
}

export const potionCount = (snap: Snapshot, kind: PotionKind) => snap.inventory.pack.filter(entry => restores(entry.item.id, kind) > 0).reduce((sum, entry) => sum + entry.quantity, 0)

/** 背包裡某道具的數量（不分強化階）。 */
export const packCount = (snap: Snapshot, itemId: string) => snap.inventory.pack.filter(entry => entry.item.id === itemId).reduce((sum, entry) => sum + entry.quantity, 0)

/** 彈藥欄加背包裡的箭矢支數。 */
export function arrowCount(snap: Snapshot, strategy: BotStrategy): number {
  const itemId = strategy.ammo?.itemId
  const held = snap.inventory.ammo
  return (held && held.item.id === itemId ? held.quantity : 0) + packCount(snap, itemId ?? '')
}

/** 已低於職業喝藥門檻。首領戰不因預警提早撤退，沒鎖定目標時也不預先喝藥。 */
export function lowHpResponse(hpRatio: number, state: { boss: boolean; targeted: boolean; exposed: boolean; hasPotion: boolean }) {
  const danger = !state.boss && state.exposed
  if (!state.targeted && !danger) return null
  if (state.hasPotion) return 'drink'
  return hpRatio < 0.25 || danger ? 'escape' : null
}
