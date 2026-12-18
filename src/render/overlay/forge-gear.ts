import type { Game } from '../../core/game'
import type { InventorySnapshot } from '../../core/inventory'
import { enhancedName, slotIdOf } from '../../core/items'
import { ammoSlotId, offhandSlotId, weaponSlotId } from '../../data/equipment'
import { itemIcon } from '../art'
import { button, el } from './dom'
import { bonusText, nextStepText } from './enhance-info'
import { gearFigure } from './forge-figure'
import { emptySlot } from './gear-sketch'
import { artIcon } from './item-parts'
import { rejectMessages } from './labels'
import { claimSlot } from './window-slots'

const gearMime = 'application/x-ember-gear'
const hint = '雙擊卸下 · 從背包拖入替換'
type Target = { slot: string; index: number; label: string }

function worn(inventory: InventorySnapshot, target: Target) {
  return target.slot === ammoSlotId ? inventory.ammo?.item : inventory.equipment[target.slot]?.[target.index]
}

export function createForgeGear(
  root: HTMLElement, game: Game,
  find: (slot: string, index: number) => void,
  follow: (slot: string, index: number, source: 'select' | 'drop' | 'unequip') => void,
) {
  let frame = 0
  let shown = ''
  let selected: Target
  const identity = el('span')
  const figure = el('div', { class: 'fg-figure' })
  const board = el('div', { class: 'fg-board' }, figure)
  const stats = el('div', { class: 'fg-stats' })
  const title = el('strong')
  const description = el('small')
  const replace = button('', '', () => find(selected.slot, selected.index))
  const remove = button('卸下', '卸下', () => unequip(selected))
  const notice = el('div', { class: 'fg-notice', role: 'status' })
  const panel = el('section', { class: 'window forge-gear slot-left', role: 'dialog', 'aria-label': '裝備' },
    el('header', { class: 'fg-header' }, el('h2', {}, '裝備'), identity, el('kbd', {}, 'E'), button('×', '關閉', close)),
    board, stats, el('div', { class: 'fg-detail' }, el('div', {}, title, description), replace, remove), notice)

  function report(text: string, error = false) {
    notice.textContent = text
    notice.dataset.error = String(error)
  }

  function unequip(target: Target) {
    const item = worn(game.snapshot().inventory, target)
    if (!item) return
    const result = game.dispatch({ type: 'unequip', slot: target.slot, index: target.index })
    sync()
    if (result.ok) follow(target.slot, target.index, 'unequip')
    report(result.ok ? '已卸下 ' + enhancedName(item) : rejectMessages[result.reason], !result.ok)
  }

  function drop(raw: string, target: Target) {
    let data: unknown
    try {
      data = JSON.parse(raw)
    } catch {
      return report('請從背包拖入裝備', true)
    }
    if (!data || typeof data !== 'object' || !('itemId' in data && 'enhancement' in data && 'slot' in data)) {
      return report('請從背包拖入裝備', true)
    }
    const entry = game.snapshot().inventory.pack.find(({ item, quantity }) =>
      quantity > 0 && item.id === data.itemId && item.enhancement === data.enhancement)
    if (!entry) return report('背包中已無此裝備', true)
    const { item } = entry
    if (data.slot !== target.slot || slotIdOf(item) !== target.slot) return report(rejectMessages['slot-mismatch'], true)
    const result = game.dispatch({ type: 'equip', itemId: item.id, enhancement: item.enhancement, slot: target.slot, index: target.index })
    focus(target.slot, target.index)
    if (result.ok) {
      follow(target.slot, target.index, 'drop')
      report('已穿上 ' + enhancedName(item))
    } else {
      const reason = result.reason === 'offhand-occupied'
        ? target.slot === weaponSlotId ? '請先卸下副手，再換雙手武器' : '請先卸下雙手武器，再裝副手'
        : rejectMessages[result.reason]
      report(reason, true)
    }
  }

  const cells = game.equipmentSlots.flatMap(({ id: slot, capacity, name }) => Array.from({ length: capacity }, (_, index) => {
    const key = capacity > 1 ? slot + '-' + index : slot
    const label = capacity > 1 ? name + (index + 1) : name
    const target = { slot, index, label }
    const art = el('span', { class: 'fg-art' })
    const cell = button('', label, () => {
      focus(slot, index)
      if (!worn(game.snapshot().inventory, target) && cell.dataset.blocked !== 'true') find(slot, index)
      else follow(slot, index, 'select')
    })
    cell.className = 'fg-cell'
    cell.dataset.gearKey = key
    cell.dataset.testid = 'slot-' + key
    cell.dataset.slot = slot
    cell.append(art, el('span', { class: 'fg-label' }, label))
    cell.ondblclick = () => unequip(target)
    cell.ondragover = event => {
      if (!event.dataTransfer?.types.includes(gearMime)) return
      event.preventDefault()
      cell.dataset.drop = 'true'
    }
    cell.ondragleave = () => delete cell.dataset.drop
    cell.ondrop = event => {
      delete cell.dataset.drop
      if (!event.dataTransfer?.types.includes(gearMime)) return
      event.preventDefault()
      drop(event.dataTransfer.getData(gearMime), target)
    }
    board.append(cell)
    return { target, cell, art }
  }))

  function sync(selectionChanged = false) {
    const { character, inventory } = game.snapshot()
    if (!character) return close()
    const { name, className, level, derived } = character
    const signature = JSON.stringify([name, className, character.gender, level, derived, inventory.equipment, inventory.ammo])
    if (shown === signature && !selectionChanged) return
    const type = inventory.equipment[weaponSlotId]?.[0]?.weaponType
    const weapon = type && game.weaponTypes[type]
    const blocked = (slot: string) => slot === offhandSlotId && !!weapon && weapon.grip === 'two-handed'
    if (shown !== signature) {
      shown = signature
      identity.textContent = name + ' · ' + className + ' Lv.' + level
      figure.replaceChildren(gearFigure(character, inventory))
      const ranged = weapon && weapon.damageClass === 'ranged'
      const stat = (label: string, value: number) => el('span', {}, label, el('b', {}, String(value)))
      stats.replaceChildren(stat(ranged ? '遠程傷害' : '近戰傷害', ranged ? derived.rangedDamage : derived.meleeDamage),
        stat('命中', ranged ? derived.rangedHit : derived.meleeHit), stat('防禦', derived.defense), stat('迴避', derived.dodge))
      for (const { target, cell, art } of cells) {
        const item = worn(inventory, target)
        const quantity = target.slot === ammoSlotId ? inventory.ammo?.quantity : undefined
        cell.dataset.filled = String(!!item)
        cell.dataset.blocked = String(blocked(target.slot))
        cell.title = target.label + '　' + (item ? enhancedName(item) + (quantity ? ' ×' + quantity : '') : blocked(target.slot) ? '雙手武器占用' : '空')
        cell.setAttribute('aria-label', cell.title)
        art.replaceChildren(item ? artIcon(itemIcon(item.id)) : emptySlot(target.slot, target.index))
        if (quantity || item?.enhancement) art.append(el('b', {}, quantity ? String(quantity) : '+' + item?.enhancement))
        if (blocked(target.slot)) art.append(el('b', {}, '占用'))
      }
    }
    for (const { target, cell } of cells) cell.setAttribute('aria-pressed', String(selected === target))
    const item = worn(inventory, selected)
    const occupied = blocked(selected.slot)
    title.textContent = selected.label + ' · ' + (item ? enhancedName(item) : occupied ? '雙手武器占用' : '空')
    if (item?.minLevel) title.append(el('span', {}, '最低 ' + item.minLevel + ' 級'))
    description.textContent = item ? bonusText(item) ?? (selected.slot === ammoSlotId ? '剩餘 ' + inventory.ammo?.quantity + ' 支' : '已裝備')
      : occupied ? '請先卸下雙手武器' : '從背包挑選' + selected.label
    const next = item && nextStepText(game, item)
    if (next) description.append(el('br'), el('span', { 'data-testid': 'item-next-step' }, next))
    replace.textContent = item ? '替換' : '從背包選擇'
    replace.setAttribute('aria-label', replace.textContent)
    replace.disabled = occupied
    remove.hidden = remove.disabled = !item
    remove.setAttribute('aria-label', '卸下' + (item ? enhancedName(item) : ''))
  }

  function close() {
    cancelAnimationFrame(frame)
    panel.remove()
    shown = ''
  }

  function tick() {
    sync()
    if (panel.isConnected) frame = requestAnimationFrame(tick)
  }

  function focus(slot: string, index: number) {
    if (!panel.isConnected) return
    const match = cells.find(({ target }) => target.slot === slot && target.index === index)
    if (!match) return
    selected = match.target
    report(hint)
    sync(true)
  }

  function open(slot = weaponSlotId, index = 0) {
    if (!game.snapshot().character) return
    if (!panel.isConnected) {
      claimSlot(root, 'left', close)
      root.append(panel)
      frame = requestAnimationFrame(tick)
    }
    focus(slot, index)
    if (!shown) focus(weaponSlotId, 0)
  }

  return { open, focus, toggle: () => panel.isConnected ? close() : open() }
}
