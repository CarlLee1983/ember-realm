import type { Game, Snapshot } from '../../core/game'
import { gameplayPaused } from '../../play-session'
import { itemIcon } from '../art'
import { companionTargeting } from '../companion-targeting'
import { onShortcut } from '../shortcut'
import { el } from './dom'
import { ringAction, ringArrival, ringPlace, supplyHint } from './hearth-ring-view'
import { artIcon } from './item-parts'
import { rejectMessages } from './labels'
import './hearth-ring.css'

let refresh: ((state: Snapshot) => void) | undefined
export const paintHearthRing = (state: Snapshot) => refresh?.(state)

export function mountHearthRing(root: HTMLElement, game: Game) {
  const label = el('span')
  const key = el('kbd', {}, 'R')
  const button = el('button', { type: 'button', 'aria-keyshortcuts': 'R' }, artIcon(itemIcon('hearth-ring')), label, key)
  const notice = el('div', { role: 'status' })
  const panel = el('div', { class: 'hearth-ring' }, button, notice)
  panel.hidden = true
  root.append(panel)
  let action: ReturnType<typeof ringAction> = 'hidden'
  let mark: Snapshot['hearthMark']
  let mapId: string | undefined
  let hint = ''
  let hintPending = false
  let readyAt = 0
  let timeout: number | undefined

  function report(message: string) {
    window.clearTimeout(timeout)
    notice.textContent = message
    timeout = window.setTimeout(() => { notice.textContent = '' }, 3400)
  }

  function sync(state: Snapshot, playing = true) {
    const next = state.character ? ringAction(game.world, state.mapId, state.inventory.equipment.ring ?? [], state.hearthMark) : 'hidden'
    const point = state.hearthMark
    const advice = playing && next === 'home' ? supplyHint(state.inventory, game.weaponTypes) : ''
    const changedMap = state.mapId !== mapId
    // 抵達或錯誤訊息結束後，只顯示當下仍適用的提醒。
    if (changedMap || advice !== hint) {
      if (changedMap || notice.textContent === hint) notice.textContent = ''
      hintPending = advice !== ''
    }
    if (hintPending && !notice.textContent) {
      hintPending = false
      report(advice)
    }
    if (!changedMap && advice === hint && next === action && point?.mapId === mark?.mapId && point?.x === mark?.x && point?.y === mark?.y) return
    hint = advice
    mapId = state.mapId
    action = next
    mark = point
    panel.hidden = action === 'hidden'
    if (panel.hidden) {
      notice.textContent = ''
      return
    }
    const idle = action === 'idle'
    label.hidden = key.hidden = idle
    label.textContent = idle ? '歸途戒指' : action === 'home' ? '回城記點' : '返回獵場'
    button.setAttribute('aria-label', label.textContent)
    button.setAttribute('aria-disabled', String(idle))
    button.title = idle ? '歸途戒指・尚無記點。到獵場按 R 回城並記下位置。'
      : action === 'return' && point ? '返回' + ringPlace(game.world, point) + '，使用後清除記點（R）'
      : '記下目前位置並回城，滿載也能使用（R）' + (point ? '。將取代' + ringPlace(game.world, point) : '')
    if (hint) button.title += '\n' + hint
  }

  function activate() {
    if (action === 'hidden' || performance.now() < readyAt || gameplayPaused() || companionTargeting.pending() !== null) return
    if (root.querySelector('.window,.scrim,.forge-entry,[role="dialog"],[role="menu"]') || document.querySelector('dialog[open]')) return
    if (action === 'idle') return report('尚無記點，請先在獵場按 R 回城')
    // 派送畫面上的方向，途中進城也不能把原本的回城指令反轉。
    const previous = mark
    const result = game.dispatch({ type: 'hearth-ring', action })
    if (!result.ok) return report(rejectMessages[result.reason])
    readyAt = performance.now() + 450
    const after = game.snapshot()
    sync(after, false)
    const point = after.hearthMark ?? previous
    if (point) report(ringArrival(game.world, after.mapId, after.player, point))
  }

  button.addEventListener('click', event => {
    if (event.detail < 2) activate()
  })
  button.addEventListener('keydown', event => {
    if (!['Space', 'Enter', 'NumpadEnter'].includes(event.code)) return
    event.stopPropagation()
    if (event.repeat) event.preventDefault()
  })
  onShortcut((code, event) => {
    if (code !== 'KeyR' || event.shiftKey || event.defaultPrevented || event.keyCode === 229) return
    activate()
  })
  refresh = sync
  // 等場景開始繪製再計時，避免載入素材時提示就已消失。
  sync(game.snapshot(), false)
}
