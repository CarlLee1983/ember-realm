import type { GameEvent } from '../core/events'
import type { Command, Game, RejectReason } from '../core/game'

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

/** 包住 dispatch：指令被核心拒絕時把原因與指令交給 onRejected（例如打開重置配點的彈出層、背包選強化目標），結果照常回給呼叫端。 */
export function tapRejections(game: Game, onRejected: (reason: RejectReason, command: Command) => void): Game {
  return {
    ...game,
    dispatch(command) {
      const result = game.dispatch(command)
      if (!result.ok) onRejected(result.reason, command)
      return result
    },
  }
}
