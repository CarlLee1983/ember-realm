import type { Game } from '../../core/game'
import { domTheme } from '../theme'
import { createCharacterWindow } from './character-window'
import { mountCreateScreen } from './create-screen'
import './overlay.css'
import { el } from './dom'

const characterWindowCode = 'KeyC'

/**
 * DOM 覆蓋層：建角畫面與角色資訊視窗。用 DOM 而不用 Phaser 文字，是因為名稱輸入需要
 * 中文輸入法（IME）組字，原生 input 才可靠；覆蓋層只攔自己範圍內的點擊，其餘穿透到畫布。
 */
export function mountOverlay(game: Game): void {
  const root = el('div', { id: 'overlay' })
  for (const [name, value] of Object.entries(domTheme)) root.style.setProperty(name, value)
  document.body.append(root)

  const characterWindow = createCharacterWindow(root, game)
  window.addEventListener('keydown', event => {
    if (event.code !== characterWindowCode || event.repeat || event.isComposing) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.target instanceof Element && event.target.closest('input, textarea, [contenteditable]')) return
    characterWindow.toggle()
  })

  if (!game.snapshot().character) mountCreateScreen(root, game)
}
