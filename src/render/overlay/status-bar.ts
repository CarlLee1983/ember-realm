import type { Game } from '../../core/game'
import { statusChips, statusTooltip, type ChipIcon, type StatusChip } from '../status-chips'
import { statusSigil } from '../status-sigil'
import { confirmDialog } from './confirm-dialog'
import { el } from './dom'
import { artIcon } from './item-parts'

interface Built {
  chip: StatusChip
  readonly element: HTMLElement
  readonly time: HTMLElement
  readonly stacks: HTMLElement | null
}

const fallbackIcon = (icon: ChipIcon) => {
  if (icon.kind === 'item') return artIcon('illustrations/items/' + icon.id)
  if (icon.kind === 'skill') return artIcon('illustrations/buffs/' + icon.id)
  return artIcon(`illustrations/${icon.kind === 'form' ? 'forms' : 'statuses'}/${icon.id}`)
}

function iconOf(icon: ChipIcon) {
  const sigil = statusSigil(icon)
  const image = sigil
    ? el('img', { src: import.meta.env.BASE_URL + sigil.src, alt: '', draggable: 'false' })
    : fallbackIcon(icon)
  image.classList.add('status-sigil')
  if (sigil) {
    image.style.setProperty('--sigil-color', sigil.color)
    image.addEventListener('error', () => {
      const fallback = fallbackIcon(icon)
      fallback.classList.add('status-sigil')
      image.replaceWith(fallback)
    }, { once: true })
  }
  return image
}

/** 右上角狀態列，只有種類與順序改變才重建。倒數、提示和層數就地更新。 */
export function mountStatusBar(root: HTMLElement, game: Game): void {
  const bar = el('div', { class: 'status-bar', 'data-testid': 'status-bar' })
  const heading = el('strong')
  const remaining = el('span')
  const effect = el('div')
  const note = el('small')
  const tooltip = el('div', { class: 'status-tooltip', role: 'tooltip' }, el('div', { class: 'status-heading' }, heading, remaining), effect, note)
  tooltip.hidden = true
  root.append(bar)
  let structure = ''
  let built: Built[] = []
  let hovered: HTMLElement | undefined

  function describe() {
    const focus = document.activeElement
    const target = hovered ?? (focus instanceof HTMLElement && bar.contains(focus) ? focus : null)
    const chip = built.find(entry => entry.element === target)?.chip
    if (!chip) {
      tooltip.hidden = true
      return
    }
    const text = statusTooltip(chip)
    if (heading.textContent !== text.heading) heading.textContent = text.heading
    if (remaining.textContent !== text.remaining) remaining.textContent = text.remaining
    if (effect.textContent !== text.effect) effect.textContent = text.effect
    if (note.textContent !== text.note) note.textContent = text.note
    if (tooltip.hidden) tooltip.hidden = false
  }

  // 被動圖示保持穿透，僅在滑鼠移動時命中測試，讓玩家能點到下方場景。
  function hitTest(event: PointerEvent) {
    if (!built.length || !(event.target instanceof Node)) return
    if (!(event.target instanceof HTMLCanvasElement) && !bar.contains(event.target)) return
    const contains = (element: HTMLElement) => {
      const box = element.getBoundingClientRect()
      return event.clientX >= box.left && event.clientX < box.right && event.clientY >= box.top && event.clientY < box.bottom
    }
    if (contains(bar)) return built.find(entry => contains(entry.element))?.element
  }

  function point(event?: PointerEvent) {
    const hit = event && hitTest(event)
    if (hovered === hit) return
    hovered?.removeAttribute('data-hovered')
    hovered = hit
    hovered?.setAttribute('data-hovered', '')
    describe()
  }
  document.addEventListener('pointermove', point)
  document.addEventListener('pointerleave', () => point())
  // 快捷鍵可在游標靜止時開關背包，原本的命中位置隨面板移動而失效。
  new MutationObserver(records => {
    if (!hovered) return
    for (const record of records) {
      const changed = [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)]
      if (changed.some(node => node instanceof Element && node.matches('.slot-right, .slot-left, .scrim, .companion-bar'))) {
        point()
        break
      }
    }
  }).observe(root, { childList: true })
  bar.addEventListener('focusin', () => {
    if (hovered) point()
    else describe()
  })
  bar.addEventListener('focusout', () => {
    point()
    tooltip.hidden = true
  })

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
        : el('span', { ...attributes, role: 'img', tabindex: '0', 'aria-label': chip.name }, ...children)
    if (chip.group === 'form') element.addEventListener('click', () => endForm(chip.name))
    return { chip, element, time, stacks }
  }

  let lastSync = -Infinity
  function sync(now: number) {
    requestAnimationFrame(sync)
    if (now - lastSync < 80) return
    lastSync = now
    const { statuses, buffs, form } = game.snapshot()
    const { chips, hidden } = statusChips(statuses, buffs, form)
    const next = `${chips.map(chip => `${chip.key}:${chip.icon.id}:${chip.group}:${chip.stacks === null ? 0 : 1}`).join('|')}+${hidden}`
    if (next !== structure) {
      structure = next
      hovered = undefined
      tooltip.hidden = true
      built = chips.map(build)
      bar.replaceChildren(...built.map(entry => entry.element), ...(hidden > 0 ? [el('span', { class: 'status-more', 'data-testid': 'status-more' }, `+${hidden}`)] : []))
      if (built.length) bar.append(tooltip)
    }
    chips.forEach((chip, index) => {
      const entry = built[index]
      if (!entry) return
      entry.chip = chip
      if (entry.time.textContent !== chip.time) {
        entry.time.textContent = chip.time
        entry.element.toggleAttribute('data-expiring', chip.expiring)
      }
      if (entry.stacks && entry.stacks.textContent !== String(chip.stacks)) entry.stacks.textContent = String(chip.stacks)
      const label = `${chip.hint}（剩 ${chip.seconds} 秒）`
      if (entry.element.title !== label) {
        entry.element.title = label
        entry.element.setAttribute('aria-description', label)
      }
    })
    if (!tooltip.hidden) describe()
  }
  sync(performance.now())
}
