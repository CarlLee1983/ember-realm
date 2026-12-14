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

export interface GameMap {
  readonly width: number
  readonly height: number
  readonly terrain: readonly (readonly Terrain[])[]
  /** 玩家出生與重生的位置。 */
  readonly spawn: Tile
  readonly monsterSpawns: readonly MonsterSpawn[]
}

const glyphs: Readonly<Record<string, Terrain>> = {
  '.': 'grass',
  '=': 'road',
  '~': 'water',
  '#': 'building',
}

/** 每列一個字串，字元對應地形：. 草地、= 道路、~ 水、# 建築（不可通行）。 */
export function parseMap(rows: readonly string[], spawn: Tile, monsterSpawns: readonly MonsterSpawn[] = []): GameMap {
  const terrain = rows.map(row =>
    [...row].map(glyph => {
      const kind = glyphs[glyph]
      if (!kind) throw new Error(`未知的地形字元：${glyph}`)
      return kind
    }),
  )
  return { width: terrain[0]?.length ?? 0, height: terrain.length, terrain, spawn, monsterSpawns }
}

export function terrainAt(map: GameMap, tile: Tile): Terrain | undefined {
  return map.terrain[tile.y]?.[tile.x]
}
