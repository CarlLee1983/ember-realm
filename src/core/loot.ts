import { physicalMap, regionAt, spaceOf, toLocal, toWorld } from './overland'
import type { LootEntry, LootTable } from '../data/loot'
import { lootRules, rarityRules } from '../data/loot'
import { legalEnhancement, type EnhancementRules } from './enhancement'
import { itemInfo, itemRef, type ItemInfo, type ItemRef, type Items } from './items'
import { isWalkable, terrainAt, type Tile } from './map'
import type { Random } from './random'
import type { Rates } from './rates'
import type { SaveData } from './save'
import type { World } from './world'
import { resumeTile } from './zones'

/** 掉在地上、也出現在事件裡的東西：一件道具（可多個）或一筆金幣。 */
export type ItemLoot = ItemRef & { readonly kind: 'item'; readonly quantity: number }
export type GoldLoot = { readonly kind: 'gold'; readonly amount: number }
export type Loot = ItemLoot | GoldLoot

export function itemLoot(info: Pick<ItemInfo, 'id' | 'name' | 'rarity' | 'enhancement'>, quantity: number): ItemLoot {
  return { kind: 'item', ...itemRef(info), quantity }
}

export interface GroundItem {
  readonly id: number
  /** 掉在哪張地圖；換場景後仍留在原地圖上，直到消失。 */
  readonly mapId: string
  readonly tile: Tile
  /** 模擬時間到了這一刻就消失。 */
  readonly expiresAt: number
  readonly loot: Loot
}

/** 倍率的掉寶部分：drop 乘在每個掉落機率上並封頂於 1，gold 乘在金幣數量上。 */
export type LootRates = Pick<Rates, 'drop' | 'gold'>

const baseRates: LootRates = { drop: 1, gold: 1 }

const noQuestItems: ReadonlySet<string> = new Set()

/** 掉寶條目在 1 倍掉寶倍率下的機率：道具稀有度的基準機率乘條目比例，封頂於 1；道具不在資料表為 0。 */
export function entryChance(items: Items, { itemId, ratio = 1 }: LootEntry): number {
  const item = items[itemId]
  return item ? Math.min(1, rarityRules[item.rarity].baseChance * ratio) : 0
}

export function checkLootTable(table: LootTable, items: Items, kind: string) {
  for (const { itemId, ratio = 1 } of table.entries) {
    const item = items[itemId]
    if (!item) throw new Error(`掉寶表引用了未知的道具：${kind} → ${itemId}`)
    if (!(ratio > 0) || !Number.isFinite(ratio)) throw new Error(`掉寶表的比例必須是正數：${kind} → ${itemId}`)
    if (item.rarity === 'epic' && table.boss !== true) throw new Error(`史詩道具只能放在首領的掉寶表：${kind} → ${itemId}`)
  }
}

/**
 * 依掉寶表抽一次：先依條目順序各取一個亂數，再取金幣的機率與數量兩個亂數（金幣沒掉也照取數量），
 * 讓亂數序列只取決於掉寶表，與抽中與否無關。任務道具的條目有「任務條件」：道具 id 不在 openQuestItems（進行中、還沒收集夠的任務目標）裡就整條略過、不取亂數，
 * 在條件內時機率和其他條目一樣是 min(1, 基礎 × 掉寶倍率)。
 */
export function rollLoot(table: LootTable, items: Items, random: Random, rates: LootRates = baseRates, openQuestItems: ReadonlySet<string> = noQuestItems): readonly Loot[] {
  const chanceOf = (base: number) => Math.min(1, base * rates.drop)
  const drops: Loot[] = []
  for (const entry of table.entries) {
    if (items[entry.itemId]?.quest && !openQuestItems.has(entry.itemId)) continue
    const info = itemInfo(items, entry.itemId)
    if (random() < chanceOf(entryChance(items, entry)) && info) drops.push(itemLoot(info, entry.quantity ?? 1))
  }
  const { gold } = table
  if (gold) {
    const hit = random() < chanceOf(gold.chance)
    const base = gold.min + Math.floor(random() * (gold.max - gold.min + 1))
    if (hit) drops.push({ kind: 'gold', amount: Math.max(1, Math.round(base * rates.gold)) })
  }
  return drops
}

export function placeOnGround(id: number, mapId: string, loot: Loot, tile: Tile, timeMs: number, lifetimeMs: number = lootRules.groundLifetimeMs): GroundItem {
  return { id, mapId, tile: { x: tile.x, y: tile.y }, expiresAt: timeMs + lifetimeMs, loot }
}

/** 存檔裡的地上道具：只記還剩多久，載入時接在新遊戲的時鐘上。 */
export function savedGroundItems(world: World, ground: readonly GroundItem[], timeMs: number): SaveData['groundItems'] {
  return ground.map(({ mapId, tile, expiresAt, loot }) => ({
    mapId,
    ...toLocal(world, mapId, tile),
    remainingMs: expiresAt - timeMs,
    loot: loot.kind === 'gold' ? { kind: 'gold', amount: loot.amount } : { kind: 'item', itemId: loot.itemId, enhancement: loot.enhancement, quantity: loot.quantity },
  }))
}

/**
 * 戶外各圖的地形會隨大陸拼接改動，圖內原本的格子走不到時沿用角色的同區落點規則。
 * 不存在的地圖與道具、圖外的座標、室內走不到的格子略過。強化階夾回合法值。
 */
export function restoreGroundItems(saved: SaveData['groundItems'], rules: EnhancementRules, world: World, timeMs: number): readonly GroundItem[] {
  const restored: GroundItem[] = []
  const relocated = new Map<string, Tile | undefined>()
  for (const { mapId, x, y, remainingMs, loot } of saved) {
    if (!Object.hasOwn(world.maps, mapId)) continue
    let tile: Tile | undefined = toWorld(world, mapId, { x, y })
    if (regionAt(world, mapId, tile) !== mapId) continue
    if (!isWalkable(physicalMap(world, mapId), tile)) {
      if (spaceOf(world, mapId) === mapId || !terrainAt(world.maps[mapId], { x, y })) continue
      const key = `${mapId}:${x},${y}`
      if (!relocated.has(key)) relocated.set(key, resumeTile(world, mapId, { x, y }))
      tile = relocated.get(key)
      if (!tile) continue
    }
    const info = loot.kind === 'item' ? itemInfo(rules.items, loot.itemId) : null
    const known: Loot | null = loot.kind === 'gold' ? loot : info && itemLoot({ ...info, enhancement: legalEnhancement(rules, loot) }, loot.quantity)
    if (!known) continue
    restored.push(placeOnGround(restored.length + 1, mapId, known, tile, timeMs, remainingMs))
  }
  return restored
}

export interface GroundItemSnapshot {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly expiresAt: number
  readonly loot: Loot
}

export function groundItemSnapshot(item: GroundItem): GroundItemSnapshot {
  return Object.freeze({ id: item.id, x: item.tile.x, y: item.tile.y, expiresAt: item.expiresAt, loot: Object.freeze({ ...item.loot }) })
}
