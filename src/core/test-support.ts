import type { Attributes } from './character'
import type { Items } from '../data/items'
import type { MonsterKind, MonsterKinds } from '../data/monsters'
import type { GameEvent } from './events'
import { createGame, STEP_MS, type Game } from './game'
import type { GameMap } from './map'
import { mulberry32, type Random } from './random'
import type { SaveData } from './save'

/** 劍士的初始配點：力 14、敏 10、體 12、智 8。 */
export const swordsmanPoints = { str: 6, dex: 2, con: 4, int: 0 } as const

/** 測試用的小型道具資料；數值直接寫在測試的期望值裡。 */
export const testItems: Items = {
  shell: { name: '甲殼', kind: 'misc', rarity: 'common', weight: 1, price: 2 },
  potion: { name: '藥水', kind: 'consumable', rarity: 'common', weight: 2, price: 5 },
  sword: { name: '短劍', kind: 'weapon', rarity: 'common', weight: 4, price: 10, bonuses: { attack: 4 } },
  blade: { name: '長劍', kind: 'weapon', rarity: 'rare', weight: 6, price: 90, bonuses: { attack: 9, hit: 2 } },
  vest: { name: '背心', kind: 'armor', rarity: 'uncommon', weight: 5, price: 12, bonuses: { defense: 3 } },
  crown: { name: '王冠', kind: 'armor', rarity: 'epic', weight: 3, price: 400, bonuses: { defense: 10, dodge: 5 } },
}

export interface TestGameOptions {
  readonly random?: Random
  readonly monsterKinds?: MonsterKinds
  readonly items?: Items
  readonly points?: Attributes
  /** 覆寫存檔裡的角色欄位（createGameWithInventory 用），例如造出受傷或有未分配點數的角色。 */
  readonly character?: Partial<SaveData['character']>
  /** 倉庫裡的東西（createGameWithInventory 用）；預設是空的。 */
  readonly storage?: SaveData['storage']
}

/** 測試用的遊戲：預設固定種子、沒有怪物種類資料。 */
export function createTestGame(map: GameMap, { random = mulberry32(1), monsterKinds = {}, items = testItems }: TestGameOptions = {}): Game {
  return createGame({ map, random, monsterKinds, items })
}

/** 已建好角色的遊戲；測試移動等與建角無關的行為時使用。 */
export function createGameWithCharacter(map: GameMap, options: TestGameOptions = {}): Game {
  const game = createTestGame(map, options)
  game.dispatch({ type: 'create-character', name: '艾倫', points: options.points ?? swordsmanPoints })
  return game
}

/** 已建好角色、背包與身上裝備已是給定內容的遊戲（經由存檔讀入，與玩家重新開啟遊戲的路徑相同）。 */
export function createGameWithInventory(map: GameMap, inventory: SaveData['inventory'], options: TestGameOptions = {}): Game {
  const save = createGameWithCharacter(map, options).save(new Date('2026-12-14T00:00:00.000Z'))
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  const { random = mulberry32(1), monsterKinds = {}, items = testItems, character, storage = [] } = options
  return createGame({ map, random, monsterKinds, items, save: { ...save, character: { ...save.character, ...character }, inventory, storage } })
}

/** 依序回傳給定的值並循環；用來把命中與傷害的亂數釘死（核心每次出手先取命中、再取傷害浮動）。 */
export function scriptedRandom(...values: readonly number[]): Random {
  let index = 0
  return () => {
    const value = values[index % values.length]
    index += 1
    if (value === undefined) throw new Error('scriptedRandom 需要至少一個值')
    return value
  }
}

/** 木樁：不會躲、血厚；測試以 overrides 改出需要的怪物。 */
export function monsterKind(overrides: Partial<MonsterKind> = {}): MonsterKind {
  return {
    name: '木樁',
    maxHp: 40,
    attack: 5,
    defense: 2,
    hit: 0,
    dodge: 0,
    attackIntervalMs: 2000,
    exp: 10,
    moveSpeed: 3,
    ...overrides,
  }
}

/** 每個步長取一次事件，直到 done 成立或超過 maxMs；回傳累積的所有事件。 */
export function collectUntil(game: Game, done: (events: readonly GameEvent[]) => boolean, maxMs = 30_000): readonly GameEvent[] {
  const collected: GameEvent[] = []
  for (let elapsed = 0; elapsed < maxMs && !done(collected); elapsed += STEP_MS) {
    game.advance(STEP_MS)
    collected.push(...game.drainEvents())
  }
  return collected
}

export function collect(game: Game, ms: number): readonly GameEvent[] {
  return collectUntil(game, () => false, ms)
}
