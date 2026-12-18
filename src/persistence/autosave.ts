import type { Game } from '../core/game'
import type { SaveStore } from './save-store'

/** 外層固定的定時存檔間隔（ms）。 */
export const autosaveIntervalMs = 30_000

export interface Autosave {
  /** 包住 drainEvents：讀到 save-due 事件就存檔，事件照常回給呼叫端。 */
  readonly game: Game
  /** 立即存一次；建角前沒有東西可存，什麼都不做。 */
  persist(): void | false
  recoveryText(): string | undefined
}

/** 核心只發「該存檔了」，寫入儲存空間與取時鐘都在這一層。 */
export function createAutosave(game: Game, store: SaveStore, now: () => Date = () => new Date()): Autosave {
  let savedTransfers = 0
  function persist() {
    const save = game.save(now())
    if (save) return store.write(save)
  }
  return {
    persist,
    recoveryText() {
      const current = game.save(now())
      return current ? store.exportText(current) : undefined
    },
    game: {
      ...game,
      dispatch(command) {
        if (!store.canAdvance()) return { ok: false, reason: 'no-character' }
        const result = game.dispatch(command)
        // 建角不會發出 save-due，倉庫交易也不能等到下一幀才一起寫入。
        if (result.ok && (command.type === 'create-character' || command.type === 'deposit' || command.type === 'withdraw')) {
          if (persist() !== false && command.type !== 'create-character') savedTransfers++
        }
        return result
      },
      advance(ms) {
        if (store.canAdvance()) game.advance(ms)
      },
      drainEvents() {
        const events = game.drainEvents()
        // 每筆倉庫交易恰有一個 save-due。其他事件仍須保存，例如同一幀接著更改靜音。
        let due = 0
        for (const event of events) if (event.type === 'save-due') due++
        if (due > savedTransfers) persist()
        savedTransfers = 0
        return events
      },
    },
  }
}
