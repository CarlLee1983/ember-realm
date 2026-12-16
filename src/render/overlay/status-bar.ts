import type { Game } from '../../core/game'
import { monsterIcon, skillIcon } from '../art'
import { statusChips, type ChipIcon, type StatusChip } from '../status-chips'
import { confirmDialog } from './confirm-dialog'
import { el } from './dom'
import { artIcon } from './item-parts'

interface Built {
  readonly element: HTMLElement
  readonly time: HTMLElement
  readonly stacks: HTMLElement | null
}

const iconOf = (icon: ChipIcon): HTMLElement => {
  if (icon.kind === 'glyph') return el('span', { class: 'status-glyph' }, icon.text)
  return artIcon(icon.kind === 'monster' ? monsterIcon(icon.id) : skillIcon(icon.id))
}

/**
 * 狀態圖示列（DOM 常駐，貼在畫布底部面板上緣左側）：依序形態（最左，點它經確認元件解除）、控場與負面（紅框）、增益（綠框），
 * 每枚帶倒數、可堆疊的狀態右上角帶層數、游標停留顯示名稱與說明；超過 maxChips 的收成「+N」。內容全來自核心快照；
 * 圖示的種類與順序變了才重建，倒數與層數就地更新，所以按鈕不會在點擊中途消失。
 */
export function mountStatusBar(root: HTMLElement, game: Game): void {
  const bar = el('div', { class: 'status-bar', 'data-testid': 'status-bar' })
  root.append(bar)
  let structure = ''
  let built: Built[] = []

  function endForm(name: string) {
    confirmDialog(root, { label: '確認解除形態', text: `解除「${name}」後不會退還變身卷軸，確定要解除嗎？`, onConfirm: () => void game.dispatch({ type: 'end-form' }) })
  }

  function build(chip: StatusChip): Built {
    const time = el('span', { class: 'status-time', 'data-testid': 'status-time' })
    const stacks = chip.stacks === null ? null : el('span', { class: 'status-stacks', 'data-testid': 'status-stacks' })
    const attributes = { class: `status-chip ${chip.group}`, 'data-testid': 'status-chip', 'data-status': chip.key, 'data-group': chip.group }
    const children = [iconOf(chip.icon), time, ...(stacks ? [stacks] : [])]
    const element =
      chip.group === 'form'
        ? el('button', { ...attributes, type: 'button', 'aria-label': `解除形態：${chip.name}` }, ...children)
        : el('span', { ...attributes, role: 'img', 'aria-label': chip.name }, ...children)
    if (chip.group === 'form') element.addEventListener('click', () => endForm(chip.name))
    return { element, time, stacks }
  }

  function sync() {
    const { statuses, buffs, form } = game.snapshot()
    const { chips, hidden } = statusChips(statuses, buffs, form)
    const next = `${chips.map(chip => `${chip.key}:${chip.group}:${chip.stacks === null ? 0 : 1}`).join('|')}+${hidden}`
    if (next !== structure) {
      structure = next
      built = chips.map(build)
      bar.replaceChildren(...built.map(entry => entry.element), ...(hidden > 0 ? [el('span', { class: 'status-more', 'data-testid': 'status-more' }, `+${hidden}`)] : []))
    }
    chips.forEach((chip, index) => {
      const entry = built[index]
      if (!entry) return
      if (entry.time.textContent !== chip.time) entry.time.textContent = chip.time
      if (entry.stacks && entry.stacks.textContent !== String(chip.stacks)) entry.stacks.textContent = String(chip.stacks)
      const label = `${chip.hint}（剩 ${chip.seconds} 秒）`
      if (entry.element.title !== label) entry.element.title = label
    })
    requestAnimationFrame(sync)
  }
  sync()
}
