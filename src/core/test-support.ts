import type { Classes } from '../data/classes'
import type { Attributes } from './character'
import type { Items } from '../data/items'
import type { Skills } from '../data/skills'
import type { StarterKit } from '../data/starter-kit'
import type { MonsterKind, MonsterKinds } from '../data/monsters'
import type { GameEvent } from './events'
import { createGame, STEP_MS, type Game } from './game'
import type { GameMap } from './map'
import { mulberry32, type Random } from './random'
import type { Rates } from './rates'
import type { SaveData } from './save'
import type { World } from './world'

/** 只有一張地圖的世界（id 為 main，起點與城鎮都在這張）；單一地圖的測試用。 */
export function singleMapWorld(map: GameMap): World {
  return { maps: { main: map }, start: 'main', town: 'main' }
}

/** 測試的地圖參數：給一張地圖就包成單圖世界，給 World 就原樣使用。 */
const worldOf = (place: GameMap | World): World => ('maps' in place ? place : singleMapWorld(place))

/** 守爐衛的初始配點：力 14、敏 10、體 12、智 8、精 8。 */
export const wardenPoints = { str: 6, dex: 2, con: 4, int: 0, spi: 0 } as const

/**
 * 測試用的小型職業表：守爐衛 1 級、屬性 14／10／12／8／8 時近戰傷害 15、近戰命中 21、迴避 10、防禦 6、HP 110、HP 回復 6、
 * MP 34、MP 回復 4、負重 90；每級 HP +10、MP +3（體質、精神到 14 以上為 +12、+4）；建角上限 16，精神只能加到 10。
 */
export const testClasses: Classes = {
  warden: {
    name: '守爐衛',
    base: {
      meleeDamage: 14,
      meleeHit: 19,
      rangedDamage: 10,
      rangedHit: 10,
      dodge: 10,
      defense: 5,
      hpMax: 110,
      hpRegen: 5,
      magicDamage: 0,
      mpMax: 34,
      mpRegen: 4,
      magicResist: 0,
      carryCapacity: 60,
    },
    hitPerLevel: 1,
    attributes: { str: 8, dex: 8, con: 8, int: 8, spi: 8 },
    creation: { points: 12, cap: 16, capOverrides: { str: 18, spi: 10 } },
    hpGrowth: [[0, 10], [14, 12]],
    mpGrowth: [[0, 3], [14, 4]],
  },
}

/** 測試用的小型道具資料；數值直接寫在測試的期望值裡。 */
export const testItems: Items = {
  shell: { name: '甲殼', kind: 'misc', rarity: 'common', weight: 1, price: 2 },
  potion: { name: '藥水', kind: 'consumable', rarity: 'common', weight: 2, price: 5 },
  sword: { name: '短劍', kind: 'weapon', rarity: 'common', weight: 4, price: 10, bonuses: { meleeDamage: 4 } },
  blade: { name: '長劍', kind: 'weapon', rarity: 'rare', weight: 6, price: 90, bonuses: { meleeDamage: 9, meleeHit: 2 } },
  vest: { name: '背心', kind: 'armor', rarity: 'uncommon', weight: 5, price: 12, bonuses: { defense: 3 } },
  crown: { name: '王冠', kind: 'armor', rarity: 'epic', weight: 3, price: 400, bonuses: { defense: 10, dodge: 5 } },
  tonic: { name: '傷藥', kind: 'consumable', rarity: 'common', weight: 1, price: 5, use: { kind: 'restore', hp: 30 } },
  elixir: { name: '魔藥', kind: 'consumable', rarity: 'common', weight: 1, price: 5, use: { kind: 'restore', mp: 20 } },
  scroll: { name: '卷軸', kind: 'consumable', rarity: 'common', weight: 1, price: 20, use: { kind: 'return-to-town' } },
}

/** 測試用的小型技能資料；守爐衛 1 級（力 14）近戰傷害 15、MP 34。 */
export const testSkills: Skills = {
  smash: { name: '重擊', description: '重擊目標', mpCost: 8, cooldownMs: 5000, effect: { kind: 'strike', damageMultiplier: 2, hitBonus: 20 } },
  rally: { name: '激勵', description: '近戰傷害提高', mpCost: 10, cooldownMs: 8000, effect: { kind: 'buff', durationMs: 3000, meleeDamagePercent: 50 } },
  guard: { name: '護身', description: '防禦增加', mpCost: 6, cooldownMs: 8000, effect: { kind: 'buff', durationMs: 3000, defenseBonus: 5 } },
}

export interface TestGameOptions {
  readonly random?: Random
  readonly monsterKinds?: MonsterKinds
  readonly items?: Items
  readonly skills?: Skills
  readonly classes?: Classes
  /** 新角色的起始配備與快捷欄；預設沒有。 */
  readonly starterKit?: StarterKit
  readonly points?: Attributes
  /** 覆寫存檔裡的角色欄位（createGameWithInventory 用），例如造出受傷或有未分配點數的角色。 */
  readonly character?: Partial<SaveData['character']>
  /** 倉庫裡的東西（createGameWithInventory 用）；預設是空的。 */
  readonly storage?: SaveData['storage']
  /** 快捷欄配置（createGameWithInventory 用）；預設是全空。 */
  readonly hotbar?: SaveData['hotbar']
  /** 倍率（createGameWithCharacter 起用）；預設全 1，讓測試用基礎數值斷言。 */
  readonly rates?: Partial<Rates>
}

/** 測試用的遊戲：預設固定種子、沒有怪物種類資料。 */
export function createTestGame(place: GameMap | World, { random = mulberry32(1), monsterKinds = {}, items = testItems, skills = testSkills, classes = testClasses, starterKit }: TestGameOptions = {}): Game {
  return createGame({ world: worldOf(place), random, monsterKinds, items, skills, classes, starterKit })
}

/** 倍率全 1：基礎數值原樣。 */
const baseRates: Rates = { exp: 1, gold: 1, drop: 1 }

/** 已建好角色的遊戲（倍率預設全 1）；測試移動等與建角無關的行為時使用。 */
export function createGameWithCharacter(place: GameMap | World, options: TestGameOptions = {}): Game {
  const game = createTestGame(place, options)
  game.dispatch({ type: 'create-character', name: '艾倫', points: options.points ?? wardenPoints })
  game.dispatch({ type: 'set-rates', ...baseRates, ...options.rates })
  game.drainEvents()
  return game
}

/** 已建好角色、背包與身上裝備已是給定內容的遊戲（經由存檔讀入，與玩家重新開啟遊戲的路徑相同）。 */
export function createGameWithInventory(place: GameMap | World, inventory: SaveData['inventory'], options: TestGameOptions = {}): Game {
  const save = createGameWithCharacter(place, options).save(new Date('2026-12-14T00:00:00.000Z'))
  if (!save) throw new Error('已建角的遊戲應該能存檔')
  const { random = mulberry32(1), monsterKinds = {}, items = testItems, skills = testSkills, classes = testClasses, character, storage = [], hotbar = save.hotbar } = options
  const restored = { ...save.character, ...character }
  return createGame({ world: worldOf(place), random, monsterKinds, items, skills, classes, save: { ...save, character: { ...restored, highestLevel: Math.max(restored.highestLevel, restored.level) }, inventory, storage, hotbar } })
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
    behaviour: 'passive',
    maxHp: 40,
    attack: 5,
    defense: 2,
    hit: 0,
    dodge: 0,
    attackIntervalMs: 2000,
    exp: 10,
    moveSpeed: 3,
    sightRange: 5,
    leashRange: 50,
    respawnMs: 10_000,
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
