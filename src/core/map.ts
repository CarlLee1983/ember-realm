import type { DeathGrade } from '../data/death'

/** 整數格座標。 */
export type Tile = { readonly x: number; readonly y: number }

/** 連續座標，格心在整數座標上。 */
export type Point = { readonly x: number; readonly y: number }

export function tileOf(point: Point): Tile {
  return { x: Math.round(point.x), y: Math.round(point.y) }
}

export type Terrain = 'grass' | 'road' | 'water' | 'building' | 'stone'

export const walkable: Readonly<Record<Terrain, boolean>> = {
  grass: true,
  road: true,
  water: false,
  building: false,
  stone: true,
}

/** 擋視線（見 GLOSSARY）：與可通行分開，水面可走不了卻看得穿，建築兩者皆擋；遠程攻擊與範圍技能的視線檢查只看這張表。 */
export const blocksSight: Readonly<Record<Terrain, boolean>> = {
  grass: false,
  road: false,
  water: false,
  building: true,
  stone: false,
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
  /** 每一級最高等級加收的金幣；實際購買價 = price + levelSurcharge × 最高等級（見 stockPrice）。 */
  readonly levelSurcharge?: number
}

interface NpcBase {
  readonly id: string
  readonly name: string
  readonly at: Tile
}

/** 城鎮 NPC：商人賣東西、倉庫管理員存取道具、祭司辦理經驗復原與贖罪、守衛只給一句指引。 */
export type NpcDef =
  | (NpcBase & { readonly role: 'merchant'; readonly stock: readonly StockEntry[] })
  | (NpcBase & { readonly role: 'storekeeper' })
  | (NpcBase & { readonly role: 'priest' })
  | (NpcBase & { readonly role: 'guard'; readonly line: string; readonly infamousLine?: string })

export type NpcRole = NpcDef['role']

/** 場景切換點（見 GLOSSARY）：玩家走上 at 這一格，就被送到地圖 to 的 arrival 格。 */
export interface Portal {
  readonly at: Tile
  /** 目標地圖的 id（World.maps 的鍵）。 */
  readonly to: string
  /** 在目標地圖上落腳的格子；必須可通行，且本身不能是切換點（否則會來回彈跳）。 */
  readonly arrival: Tile
}

export interface GameMap {
  /** 進入場景時訊息欄顯示的名稱。 */
  readonly name: string
  /** 死亡分級（見 GLOSSARY）；安全區矩形內一律視為安全，見 deathGradeAt。 */
  readonly deathGrade: DeathGrade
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
  readonly portals: readonly Portal[]
}

/** 地圖上除了地形與怪物之外的設定：名稱、城鎮的安全區與 NPC、場景切換點。 */
export interface MapLayout {
  readonly name?: string
  readonly deathGrade?: DeathGrade
  readonly safeZone?: readonly Rect[]
  readonly npcs?: readonly NpcDef[]
  readonly portals?: readonly Portal[]
}

const glyphs: Readonly<Record<string, Terrain>> = {
  '.': 'grass',
  '=': 'road',
  '~': 'water',
  '#': 'building',
  ',': 'stone',
}

export function inSafeZone(map: GameMap, point: Point): boolean {
  const { x, y } = tileOf(point)
  return map.safeZone.some(zone => x >= zone.x && x < zone.x + zone.width && y >= zone.y && y < zone.y + zone.height)
}

/** 死亡當下的分級：站在安全區矩形內一律安全，否則取地圖的分級。 */
export function deathGradeAt(map: GameMap, point: Point): DeathGrade {
  return inSafeZone(map, point) ? 'safe' : map.deathGrade
}

/** 每列一個字串，字元對應地形：. 草地、= 道路、~ 水、# 建築（不可通行）、, 石板地。NPC 或場景切換點站在不可通行的格子、NPC id 重複、怪物生成在安全區內都視為地圖資料錯誤。 */
export function parseMap(rows: readonly string[], spawn: Tile, monsterSpawns: readonly MonsterSpawn[] = [], { name = '', deathGrade = 'normal', safeZone = [], npcs = [], portals = [] }: MapLayout = {}): GameMap {
  const terrain = rows.map(row =>
    [...row].map(glyph => {
      const kind = glyphs[glyph]
      if (!kind) throw new Error(`未知的地形字元：${glyph}`)
      return kind
    }),
  )
  const map = { name, deathGrade, width: terrain[0]?.length ?? 0, height: terrain.length, terrain, spawn, monsterSpawns, safeZone, npcs, portals }
  for (const npc of npcs) {
    if (!isWalkable(map, npc.at)) throw new Error(`NPC ${npc.id} 站在不可通行的格子`)
    if (npcs.some(other => other !== npc && other.id === npc.id)) throw new Error(`NPC id 重複：${npc.id}`)
  }
  for (const portal of portals) if (!isWalkable(map, portal.at)) throw new Error(`場景切換點在不可通行的格子：(${portal.at.x}, ${portal.at.y})`)
  for (const { kind, at } of monsterSpawns) if (inSafeZone(map, at)) throw new Error(`怪物 ${kind} 生成在安全區內`)
  return map
}

export function terrainAt(map: GameMap, tile: Tile): Terrain | undefined {
  return map.terrain[tile.y]?.[tile.x]
}

/** 這一格擋視線；地圖外視為擋住。 */
export function blocksSightAt(map: GameMap, tile: Tile): boolean {
  const terrain = terrainAt(map, tile)
  return terrain === undefined || blocksSight[terrain]
}

/** 地形可通行（不計 NPC 站的格子）。 */
export function isWalkable(map: GameMap, tile: Tile): boolean {
  const terrain = terrainAt(map, tile)
  return terrain !== undefined && walkable[terrain]
}

/** 玩家所在格上的場景切換點；沒有就是 undefined。 */
export function portalAt(map: GameMap, point: Point): Portal | undefined {
  const { x, y } = tileOf(point)
  return map.portals.find(portal => portal.at.x === x && portal.at.y === y)
}
