import type { Attributes } from './character'
import type { MonsterKind, MonsterKinds } from '../data/monsters'
import type { GameEvent } from './events'
import { createGame, STEP_MS, type Game } from './game'
import type { GameMap } from './map'
import { mulberry32, type Random } from './random'

/** 劍士的初始配點：力 14、敏 10、體 12、智 8。 */
export const swordsmanPoints = { str: 6, dex: 2, con: 4, int: 0 } as const

export interface TestGameOptions {
  readonly random?: Random
  readonly monsterKinds?: MonsterKinds
  readonly points?: Attributes
}

/** 測試用的遊戲：預設固定種子、沒有怪物種類資料。 */
export function createTestGame(map: GameMap, { random = mulberry32(1), monsterKinds = {} }: TestGameOptions = {}): Game {
  return createGame({ map, random, monsterKinds })
}

/** 已建好角色的遊戲；測試移動等與建角無關的行為時使用。 */
export function createGameWithCharacter(map: GameMap, options: TestGameOptions = {}): Game {
  const game = createTestGame(map, options)
  game.dispatch({ type: 'create-character', name: '艾倫', points: options.points ?? swordsmanPoints })
  return game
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
