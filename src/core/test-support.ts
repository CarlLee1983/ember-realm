import { createGame, type Game } from './game'
import type { GameMap } from './map'

/** 劍士的初始配點：力 14、敏 10、體 12、智 8。 */
export const swordsmanPoints = { str: 6, dex: 2, con: 4, int: 0 } as const

/** 已建好角色的遊戲；測試移動等與建角無關的行為時使用。 */
export function createGameWithCharacter(map: GameMap): Game {
  const game = createGame({ map })
  game.dispatch({ type: 'create-character', name: '艾倫', points: swordsmanPoints })
  return game
}
