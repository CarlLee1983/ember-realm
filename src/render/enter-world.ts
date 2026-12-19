import type { Overlay } from './overlay/overlay'
import { button, el } from './overlay/dom'

/** 等地面和角色就緒再開放操作，避免載入途中輸入指令。 */
export function enterWorld(creation: Overlay['creation']) {
  const hint = el('p', { role: 'status' }, '正在準備冒險…')
  const progress = el('progress', { max: '100', value: '0', 'aria-label': '載入進度' })
  const panel = el('section', { id: 'enter-world' },
    el('span', {}, 'EMBER REALM'),
    el('h1', {}, '餘燼之地'),
    progress, hint,
  )
  const stage = document.getElementById('game')!
  stage.inert = true
  if (!creation) document.body.append(panel)
  return {
    update(value: number | null) {
      if (value !== null) {
        if (creation) return creation.update(value)
        progress.value = value
        hint.textContent = value < 100 ? '正在載入地圖與角色　' + value + '%' : '正在準備入場…'
        return
      }
      if (creation) document.body.append(panel)
      progress.remove()
      hint.textContent = '遊戲素材載入不完整。請確認遊戲伺服器仍在執行，再重新載入。'
      panel.append(button('重新載入', '重新載入', () => location.reload()))
    },
    ready() {
      panel.remove()
      stage.inert = false
      creation?.ready()
      creation = undefined
    },
  }
}
