import type { PriceTable } from '../data/prices'

/** 整數格座標。 */
export type Tile = { readonly x: number; readonly y: number }

/** 連續座標，格心在整數座標上。 */
export type Point = { readonly x: number; readonly y: number }

export function tileOf(point: Point): Tile {
  return { x: Math.round(point.x), y: Math.round(point.y) }
}

export type Terrain = 'grass' | 'road' | 'water' | 'building' | 'stone' | 'ash' | 'rubble' | 'ruin' | 'pit' | 'mud' | 'cliff' | 'vein'

export const walkable: Readonly<Record<Terrain, boolean>> = {
  grass: true,
  road: true,
  water: false,
  building: false,
  stone: true,
  ash: true,
  rubble: true,
  ruin: false,
  pit: false,
  mud: true,
  cliff: false,
  vein: false,
}

/** 擋視線（見 GLOSSARY）：與可通行分開，水面與深坑可走不了卻看得穿，建築與廢牆兩者皆擋；遠程攻擊與範圍技能的視線檢查只看這張表。 */
export const blocksSight: Readonly<Record<Terrain, boolean>> = {
  grass: false,
  road: false,
  water: false,
  building: true,
  stone: false,
  ash: false,
  rubble: false,
  ruin: true,
  pit: false,
  mud: false,
  cliff: true,
  vein: false,
}

/** 怪物生成點：種類 id（對應 src/data/monsters.ts）與所在格。 */
export interface MonsterSpawn {
  readonly kind: string
  readonly at: Tile
  /** 閒置巡邏離生成點的最遠距離，預設兩格，不限制交戰後的追擊。 */
  readonly patrolRadius?: 1 | 2
  /** 指定時，這個生成點的重生倒數會保留到換區或讀檔後。鍵與首領共用，世界唯一。 */
  readonly timerId?: string
}

/** 首領生成點（見 GLOSSARY「首領生成點」）：id 在整個世界唯一且穩定（存檔的重生計時以它為鍵），種類要有 boss 欄位，單隻、固定格子、不遊蕩。 */
export interface BossSpawn {
  readonly id: string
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
  /** 固定購買價，或依最高等級查的階梯價表（見 stockPrice）。 */
  readonly price: number | PriceTable
}

interface NpcBase {
  readonly id: string
  readonly name: string
  readonly at: Tile
}

/** 城鎮 NPC：商人賣東西、倉庫管理員存取道具、祭司辦理經驗復原與贖罪、傳送師收金幣把玩家送到到訪過的據點、船夫收船票把玩家載到對岸（to 與 arrival 是對岸地圖與它的當地落腳格）、任務 NPC 發放與收回等級任務、招募官賣傭兵契約（offers 是它賣的雇用條目 id）、守衛只給一句指引。 */
export type NpcDef =
  | (NpcBase & { readonly role: 'merchant'; readonly stock: readonly StockEntry[] })
  | (NpcBase & { readonly role: 'storekeeper' })
  | (NpcBase & { readonly role: 'priest' })
  | (NpcBase & { readonly role: 'teleporter' })
  | (NpcBase & { readonly role: 'ferryman'; readonly to: string; readonly arrival: Tile })
  | (NpcBase & { readonly role: 'quest-giver' })
  | (NpcBase & { readonly role: 'recruiter'; readonly offers: readonly string[] })
  | (NpcBase & { readonly role: 'guard'; readonly line: string; readonly infamousLine?: string })

export type NpcRole = NpcDef['role']

/** 場景切換點（見 GLOSSARY）：玩家走上 at 這一格，就被送到地圖 to 的 arrival 格。 */
export interface Portal {
  readonly at: Tile
  /** 目標地圖的 id（World.maps 的鍵）。 */
  readonly to: string
  /** 在目標地圖上落腳的格子；必須可通行，且本身不能是切換點（否則會來回彈跳）。 */
  readonly arrival: Tile
  /** 下樓口：角色走近看到過，小地圖與世界地圖才標示它（見 src/core/stairs.ts）。 */
  readonly stairsDown?: boolean
  /** 樓梯顯示與提示方向（與 stairsDown 探索旗標脫鉤；回燈塔上行樓口標 'up'、下行返程標 'down'）。 */
  readonly stairsDirection?: 'up' | 'down'
}

/** 一座出入口：相鄰且通往同一張圖的切換點。同一張圖可以有兩處出口通往同一個地方（1F 南北兩口都通野外）。 */
export function doorwaysOf<P extends Portal>(portals: readonly P[]): readonly (readonly P[])[] {
  return portals.reduce<P[][]>((found, portal) => {
    const joined = found.filter(group => group.some(other => other.to === portal.to && Math.abs(other.at.x - portal.at.x) + Math.abs(other.at.y - portal.at.y) === 1))
    return [...found.filter(group => !joined.includes(group)), [...joined.flat(), portal]]
  }, [])
}

/** 據點（見 GLOSSARY）：id 在世界裡唯一，name 是顯示名稱；據點的重生點就是所在地圖的出生點。 */
export interface Settlement {
  readonly id: string
  readonly name: string
  /** 向傳送師傳送「到這個據點」的費用（金幣，非負整數）；按預設金幣倍率平衡，是金幣出口之一（ADR 0004）。 */
  readonly teleportFee: number
}

export interface GameMap {
  /** 進入場景時訊息欄顯示的名稱。 */
  readonly name: string
  /** 有這個欄位的地圖是據點：整張是安全區、沒有怪物；回城與死亡重生落在據點地圖的出生點。非據點地圖綁定哪個據點只由區表決定（見 src/core/zones.ts）。 */
  readonly settlement?: Settlement
  readonly width: number
  readonly height: number
  readonly terrain: readonly (readonly Terrain[])[]
  /** 玩家出生與重生的位置。 */
  readonly spawn: Tile
  /** 靠綁定據點那一側的落腳點；非據點地圖必填（checkWorld 擋），據點沒有。不能靠離起點幾張圖推算：戶外相連成環後兩側的地圖數分不出遠近。 */
  readonly entrance?: Tile
  readonly monsterSpawns: readonly MonsterSpawn[]
  /** 首領生成點，與一般生成點分開；首領的怪物 id 接在一般生成點之後依這份清單的順序編號。 */
  readonly bossSpawns: readonly BossSpawn[]
  /** 安全區（城鎮）：怪物不會進入，自然回復較快。 */
  readonly safeZone: readonly Rect[]
  /** NPC 站的格子不能通行。 */
  readonly npcs: readonly NpcDef[]
  readonly portals: readonly Portal[]
}

/** 地圖上除了地形與怪物之外的設定：名稱、城鎮的安全區與 NPC、場景切換點。 */
export interface MapLayout {
  readonly name?: string
  readonly settlement?: Settlement
  readonly safeZone?: readonly Rect[]
  readonly npcs?: readonly NpcDef[]
  readonly portals?: readonly Portal[]
  readonly bossSpawns?: readonly BossSpawn[]
  readonly entrance?: Tile
}

const glyphs: Readonly<Record<string, Terrain>> = {
  '.': 'grass',
  '=': 'road',
  '~': 'water',
  '#': 'building',
  ',': 'stone',
  ':': 'ash',
  ';': 'rubble',
  '%': 'ruin',
  O: 'pit',
  '-': 'mud',
  '^': 'cliff',
  '*': 'vein',
}

/** 兩個矩形有共同的格子。 */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

/** 這個點所在的格子在矩形內。 */
export function inRect(rect: Rect, point: Point): boolean {
  const { x, y } = tileOf(point)
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
}

export function inSafeZone(map: GameMap, point: Point): boolean {
  return map.safeZone.some(zone => inRect(zone, point))
}

/** 每列一個字串，字元對應地形：. 草地、= 道路、~ 水、# 建築（不可通行）、, 石板地、: 灰燼地、; 碎石、% 廢牆（不可通行、擋視線）、O 深坑（不可通行、不擋視線）、- 泥沼（可通行）、^ 斷崖（不可通行、擋視線）、* 餘燼脈（不可通行、不擋視線）。NPC 或場景切換點站在不可通行的格子、NPC id 重複、怪物生成在安全區內、據點地圖沒有整張圈進安全區（所以也不能放怪物）都視為地圖資料錯誤。 */
export function parseMap(rows: readonly string[], spawn: Tile, monsterSpawns: readonly MonsterSpawn[] = [], { name = '', settlement, safeZone = [], npcs = [], portals = [], bossSpawns = [], entrance }: MapLayout = {}): GameMap {
  const terrain = rows.map(row =>
    [...row].map(glyph => {
      const kind = glyphs[glyph]
      if (!kind) throw new Error(`未知的地形字元：${glyph}`)
      return kind
    }),
  )
  const map: GameMap = { name, ...(settlement ? { settlement } : {}), ...(entrance ? { entrance } : {}), width: terrain[0]?.length ?? 0, height: terrain.length, terrain, spawn, monsterSpawns, bossSpawns, safeZone, npcs, portals }
  for (const npc of npcs) {
    if (!isWalkable(map, npc.at)) throw new Error(`NPC ${npc.id} 站在不可通行的格子`)
    if (npcs.some(other => other !== npc && other.id === npc.id)) throw new Error(`NPC id 重複：${npc.id}`)
  }
  for (const portal of portals) if (!isWalkable(map, portal.at)) throw new Error(`場景切換點在不可通行的格子：(${portal.at.x}, ${portal.at.y})`)
  for (const { kind, at } of monsterSpawns) if (inSafeZone(map, at)) throw new Error(`怪物 ${kind} 生成在安全區內`)
  for (const { id, at } of bossSpawns) if (inSafeZone(map, at)) throw new Error(`首領生成點 ${id} 在安全區內`)
  if (settlement && !terrain.every((line, y) => line.every((_, x) => inSafeZone(map, { x, y })))) throw new Error(`據點 ${settlement.id} 的地圖必須整張都是安全區`)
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
