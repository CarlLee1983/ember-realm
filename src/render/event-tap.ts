import type { GameEvent } from '../core/events'
import type { Game } from '../core/game'

/** 包住 drainEvents：每個事件先交給 onEvent（例如打開商店視窗），再照常回給呼叫端。 */
export function tapEvents(game: Game, onEvent: (event: GameEvent) => void): Game {
  return {
    ...game,
    drainEvents() {
      const events = game.drainEvents()
      events.forEach(onEvent)
      return events
    },
  }
}
