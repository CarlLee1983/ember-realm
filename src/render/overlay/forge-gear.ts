import type { Game } from '../../core/game'
import type { InventorySnapshot } from '../../core/inventory'
import type { CharacterSnapshot } from '../../core/character'
import { enhancedName, slotIdOf, type ItemInfo } from '../../core/items'
import { ammoSlotId, offhandSlotId, weaponSlotId } from '../../data/equipment'
import { itemIcon } from '../art'
import { rarityLabels } from '../item-labels'
import { button, closeButton, el } from './dom'
import { bonusText, nextStepText } from './enhance-info'
import { enhanceHint, enhanceMark, type EnhancePick } from './enhance-pick'
import { gearFigure } from './forge-figure'
import { createItemCard } from './item-card'
import { emptySlot } from './gear-sketch'
import { artIcon } from './item-parts'
import { attributeLabels, rejectMessages } from './labels'
import { claimSlot } from './window-slots'

const gearMime = 'application/x-ember-gear'
const hint = '雙擊卸下 · 從背包拖入替換'
type Target = { slot: string; index: number; label: string }

function worn(inventory: InventorySnapshot, target: Target) {
  return target.slot === ammoSlotId ? inventory.ammo?.item : inventory.equipment[target.slot]?.[target.index]
}

export function createForgeGear(
  root: HTMLElement, game: Game, enhance: EnhancePick,
  find: (slot: string, index: number) => void,
  follow: (slot: string, index: number, source: 'select' | 'drop' | 'unequip') => void,
) {
  let frame = 0
  let shown = ''
  let shownStats = ''
  let inspecting = false
  let cardKey = ''
  let cardActions: readonly HTMLButtonElement[] = []
  let selected: Target
  // 強化點擊的第二下仍會湊成雙擊，不能順手把裝備卸下。
  let picked = false
  const identity = el('span')
  const figure = el('div', { class: 'fg-figure' })
  const board = el('div', { class: 'fg-board' }, figure)
  const stats = el('div', { class: 'fg-stats' })
  const notice = el('div', { class: 'fg-notice', role: 'status' })
  const panel = el('section', { class: 'window forge-gear slot-left', role: 'dialog', 'aria-label': '裝備' },
    el('header', { class: 'fg-header' }, el('h2', {}, '裝備'), identity, el('kbd', {}, 'E'), closeButton(close)),
    el('div', { class: 'fg-main' }, stats, board), notice)
  const card = createItemCard(root, panel, 'right', () => { inspecting = false })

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
      if (enhance.pending()) {
        const item = worn(game.snapshot().inventory, target)
        if (!item) return report('這一格沒有裝備', true)
        picked = true
        enhance.attempt(item, { kind: 'slot', slot, index }, text => report(text, true))
        return sync()
      }
      if (picked) return
      focus(slot, index)
      if (cell.dataset.blocked === 'true') return report('請先卸下雙手武器', true)
      if (!worn(game.snapshot().inventory, target)) return find(slot, index)
      follow(slot, index, 'select')
      inspecting = true
      sync(true)
      if (byKeyboard) card.focus()
    })
    cell.className = 'fg-cell'
    cell.dataset.gearKey = key
    cell.dataset.testid = 'slot-' + key
    cell.dataset.slot = slot
    cell.append(art, el('span', { class: 'fg-label' }, label))
    let byKeyboard = false
    cell.addEventListener('click', event => {
      byKeyboard = event.detail === 0
      if (event.detail < 2) picked = false
    }, { capture: true })
    cell.ondblclick = () => { if (!picked && !enhance.pending()) unequip(target) }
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
    paintStats(character, inventory)
    const signature = JSON.stringify([name, className, character.gender, level, derived, inventory.equipment, inventory.ammo, enhance.pending()?.id])
    if (shown === signature && !selectionChanged) return
    const type = inventory.equipment[weaponSlotId]?.[0]?.weaponType
    const weapon = type && game.weaponTypes[type]
    const blocked = (slot: string) => slot === offhandSlotId && !!weapon && weapon.grip === 'two-handed'
    if (shown !== signature) {
      shown = signature
      identity.textContent = name + ' · ' + className + ' Lv.' + level
      figure.replaceChildren(gearFigure(character, inventory))
      for (const { target, cell, art } of cells) {
        const item = worn(inventory, target)
        const quantity = target.slot === ammoSlotId ? inventory.ammo?.quantity : undefined
        cell.dataset.filled = String(!!item)
        cell.dataset.blocked = String(blocked(target.slot))
        cell.title = target.label + '　' + (item ? enhancedName(item) + (quantity ? ' ×' + quantity : '') : blocked(target.slot) ? '雙手武器占用' : '空')
        const preview = item && enhance.preview(item)
        if (preview) cell.title += '　' + enhanceHint(preview)
        if (enhance.pending()) cell.dataset.enhance = preview ? enhanceMark(preview) : 'invalid'
        else delete cell.dataset.enhance
        cell.setAttribute('aria-label', cell.title)
        art.replaceChildren(item ? artIcon(itemIcon(item.id)) : emptySlot(target.slot, target.index))
        if (quantity || item?.enhancement) art.append(el('b', {}, quantity ? String(quantity) : '+' + item?.enhancement))
        if (blocked(target.slot)) art.append(el('b', {}, '占用'))
      }
    }
    for (const { target, cell } of cells) cell.setAttribute('aria-pressed', String(selected === target))
    inspect(inventory)
  }

  function paintStats({ hp, mp, derived, attributes }: CharacterSnapshot, inventory: InventorySnapshot) {
    const type = inventory.equipment[weaponSlotId]?.[0]?.weaponType
    const ranged = !!type && game.weaponTypes[type]?.damageClass === 'ranged'
    const groups: (readonly (readonly [string, string | number])[])[] = [
      [['HP', hp + '/' + derived.hpMax], ['MP', mp + '/' + derived.mpMax]],
      [[ranged ? '遠程傷害' : '近戰傷害', ranged ? derived.rangedDamage : derived.meleeDamage],
        ['命中', ranged ? derived.rangedHit : derived.meleeHit], ['魔法傷害', derived.magicDamage],
        ['防禦', derived.defense], ['迴避', derived.dodge], ['魔法抗性', derived.magicResist]],
      [[attributeLabels.str, attributes.str], [attributeLabels.dex, attributes.dex], [attributeLabels.con, attributes.con],
        [attributeLabels.int, attributes.int], [attributeLabels.spi, attributes.spi]],
    ]
    const signature = JSON.stringify(groups)
    if (signature === shownStats) return
    shownStats = signature
    stats.replaceChildren(...groups.map(rows => el('dl', {}, ...rows.flatMap(([label, value]) =>
      [el('dt', {}, label), el('dd', {}, String(value))]))))
  }

  function inspect(inventory: InventorySnapshot) {
    const target = selected
    const item = worn(inventory, target)
    const cell = cells.find(entry => entry.target === target)?.cell
    if (!inspecting || !item || !cell || enhance.pending()) return card.close()
    const name = enhancedName(item)
    const signature = [target.slot, target.index, name].join('/')
    if (signature !== cardKey) {
      cardKey = signature
      cardActions = createActions(target, name)
    }
    card.show(cell, { icon: itemIcon(item.id), title: cardTitle(target, item, name), lines: cardLines(target, item, inventory), actions: cardActions })
  }

  function createActions(target: Target, name: string) {
    const remove = button('卸下', '卸下' + name, () => unequip(target))
    const replace = button('替換', '替換', () => {
      inspecting = false
      card.close()
      find(target.slot, target.index)
    })
    replace.className = 'ic-primary'
    return [remove, replace]
  }

  function cardTitle(target: Target, item: ItemInfo, name: string) {
    return el('div', { class: 'ic-title' }, el('strong', { class: 'rarity-' + item.rarity }, name),
      el('span', {}, target.label + ' · ' + rarityLabels[item.rarity] + (item.minLevel ? ' · 最低 ' + item.minLevel + ' 級' : '')))
  }

  function cardLines(target: Target, item: ItemInfo, inventory: InventorySnapshot) {
    const next = nextStepText(game, item)
    return [
      el('span', {}, bonusText(item) ?? (target.slot === ammoSlotId ? '剩餘 ' + inventory.ammo?.quantity + ' 支' : '已裝備')),
      ...(next ? [el('span', { 'data-testid': 'item-next-step' }, next)] : []),
    ]
  }

  function close() {
    cancelAnimationFrame(frame)
    inspecting = false
    card.close()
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
    inspecting = false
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
