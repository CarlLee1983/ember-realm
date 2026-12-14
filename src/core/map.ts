/** 整數格座標。 */
export type Tile = { readonly x: number; readonly y: number }

/** 連續座標，格心在整數座標上。 */
export type Point = { readonly x: number; readonly y: number }

export function tileOf(point: Point): Tile {
  return { x: Math.round(point.x), y: Math.round(point.y) }
}

export type Terrain = 'grass' | 'road' | 'water' | 'building'

export const walkable: Readonly<Record<Terrain, boolean>> = {
  grass: true,
  road: true,
  water: false,
  building: false,
}

/** 怪物生成點：種類 id（對應 src/data/monsters.ts）與所在格。 */
export interface MonsterSpawn {
  readonly kind: string
  readonly at: Tile
}

/** 以左上角格與寬高圈出的矩形格子範圍。 */
export interface Rect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** 商店的一項商品：道具 id 與購買價（賣出價另依道具基準價折算，見 shopRules）。 */
export interface StockEntry {
  readonly itemId: string
  readonly price: number
}

interface NpcBase {
  readonly id: string
  readonly name: string
  readonly at: Tile
}

/** 城鎮 NPC：商人賣東西、倉庫管理員存取道具、守衛只給一句指引。 */
export type NpcDef =
  | (NpcBase & { readonly role: 'merchant'; readonly stock: readonly StockEntry[] })
  | (NpcBase & { readonly role: 'storekeeper' })
  | (NpcBase & { readonly role: 'guard'; readonly line: string })

export type NpcRole = NpcDef['role']

export interface GameMap {
  readonly width: number
  readonly height: number
  readonly terrain: readonly (readonly Terrain[])[]
  /** 玩家出生與重生的位置。 */
  readonly spawn: Tile
  readonly monsterSpawns: readonly MonsterSpawn[]
  /** 安全區（城鎮）：怪物不會進入，自然回復較快。 */
  readonly safeZone: readonly Rect[]
  /** NPC 站的格子不能通行。 */
  readonly npcs: readonly NpcDef[]
}

/** 地圖上除了地形與怪物之外的城鎮設定。 */
export interface TownLayout {
  readonly safeZone?: readonly Rect[]
  readonly npcs?: readonly NpcDef[]
}

const glyphs: Readonly<Record<string, Terrain>> = {
  '.': 'grass',
  '=': 'road',
  '~': 'water',
  '#': 'building',
}

export function inSafeZone(map: GameMap, point: Point): boolean {
  const { x, y } = tileOf(point)
  return map.safeZone.some(zone => x >= zone.x && x < zone.x + zone.width && y >= zone.y && y < zone.y + zone.height)
}

/** 每列一個字串，字元對應地形：. 草地、= 道路、~ 水、# 建築（不可通行）。NPC 站在不可通行的格子、id 重複、怪物生成在安全區內都視為地圖資料錯誤。 */
export function parseMap(rows: readonly string[], spawn: Tile, monsterSpawns: readonly MonsterSpawn[] = [], { safeZone = [], npcs = [] }: TownLayout = {}): GameMap {
  const terrain = rows.map(row =>
    [...row].map(glyph => {
      const kind = glyphs[glyph]
      if (!kind) throw new Error(`未知的地形字元：${glyph}`)
      return kind
    }),
  )
  const map = { width: terrain[0]?.length ?? 0, height: terrain.length, terrain, spawn, monsterSpawns, safeZone, npcs }
  for (const npc of npcs) {
    const ground = terrainAt(map, npc.at)
    if (!ground || !walkable[ground]) throw new Error(`NPC ${npc.id} 站在不可通行的格子`)
    if (npcs.some(other => other !== npc && other.id === npc.id)) throw new Error(`NPC id 重複：${npc.id}`)
  }
  for (const { kind, at } of monsterSpawns) if (inSafeZone(map, at)) throw new Error(`怪物 ${kind} 生成在安全區內`)
  return map
}

export function terrainAt(map: GameMap, tile: Tile): Terrain | undefined {
  return map.terrain[tile.y]?.[tile.x]
}
