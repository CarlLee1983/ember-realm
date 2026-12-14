import type { Game } from '../core/game'
import type { SaveStore } from './save-store'

/** 外層固定的定時存檔間隔（ms）。 */
export const autosaveIntervalMs = 30_000

export interface Autosave {
  /** 包住 drainEvents：讀到 save-due 事件就存檔，事件照常回給呼叫端。 */
  readonly game: Game
  /** 立即存一次；建角前沒有東西可存，什麼都不做。 */
  persist(): void
}

/** 核心只發「該存檔了」，寫入儲存空間與取時鐘都在這一層。 */
export function createAutosave(game: Game, store: SaveStore, now: () => Date = () => new Date()): Autosave {
  function persist() {
    const save = game.save(now())
    if (save) store.write(save)
  }
  return {
    persist,
    game: {
      ...game,
      drainEvents() {
        const events = game.drainEvents()
        if (events.some(event => event.type === 'save-due')) persist()
        return events
      },
    },
  }
}
