import type { Game } from '../../core/game'
import { onShortcut } from '../shortcut'

const muteKeyCode = 'KeyM'

/** 按 M 切換靜音。 */
export function bindMuteKey(game: Game) {
  onShortcut(code => {
    if (code === muteKeyCode) game.dispatch({ type: 'set-muted', muted: !game.snapshot().muted })
  })
}
