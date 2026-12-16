import { derivedStatKeys, type CharacterSnapshot } from '../../core/character'
import type { Game } from '../../core/game'
import { roundWeight, type InventorySnapshot, type PackEntrySnapshot } from '../../core/inventory'
import { enhancedName, slotIdOf, type ItemInfo } from '../../core/items'
import { kindLabels, loadLabels, loadSummary } from '../item-labels'
import { confirmDialog } from './confirm-dialog'
import { button, el } from './dom'
import { itemDetails } from './enhance-info'
import { equipmentDoll } from './equipment-doll'
import { hotbarAssign } from './hotbar-assign'
import { itemName, itemTags, packKey } from './item-parts'
import { learnStatusLabels, rejectMessages, statLabels } from './labels'
import { claimSlot, slotClass } from './window-slots'

export interface InventoryWindow {
  toggle(): void
}

const signed = (value: number) => (value > 0 ? `+${value}` : String(value))

/** 穿上這件裝備前後有變的衍生數值，一項一行，例如「攻擊 15 → 19（+4）」；沒有變化時回傳空陣列。 */
function comparison(character: CharacterSnapshot, after: PackEntrySnapshot['statsIfEquipped']): HTMLElement[] {
  if (!after) return []
  return derivedStatKeys
    .filter(key => after[key] !== character.derived[key])
    .map(key => {
      const change = after[key] - character.derived[key]
      return el('span', { class: change > 0 ? 'compare gain' : 'compare loss' }, `${statLabels[key]} ${character.derived[key]} → ${after[key]}（${signed(change)}）`)
    })
}

/** 背包視窗：金幣、負重、身上裝備（人形排列、可卸下）與背包清單（可穿上、丟棄、使用消耗品、設到快捷欄），穿上前顯示新舊數值比較。 */
export function createInventoryWindow(root: HTMLElement, game: Game, openReset: () => void, openEnhance: (scrollId: string) => void, openForms: (scrollId: string) => void): InventoryWindow {
  let panel: HTMLElement | null = null
  let shown = ''
  let message = ''
  let frame = 0

  function close() {
    cancelAnimationFrame(frame)
    panel?.remove()
    panel = null
    shown = ''
    message = ''
  }

  /** 重置道具、強化卷軸與變身卷軸的「使用」不直接生效：核心回 needs-allocation 改開重置配點的彈出層、回 needs-target 改開強化視窗、回 needs-form 改開形態選單。 */
  function run(command: Parameters<Game['dispatch']>[0]) {
    const result = game.dispatch(command)
    if (!result.ok && result.reason === 'needs-allocation') openReset()
    if (!result.ok && result.reason === 'needs-target' && command.type === 'use-item') openEnhance(command.itemId)
    if (!result.ok && result.reason === 'needs-form' && command.type === 'use-item') openForms(command.itemId)
    message = result.ok || result.reason === 'needs-target' || result.reason === 'needs-form' ? '' : rejectMessages[result.reason]
  }

  /** 丟棄：強化過的裝備先彈確認（丟下的東西會在地上消失）。 */
  function drop(item: ItemInfo) {
    const command = { type: 'drop', itemId: item.id, enhancement: item.enhancement } as const
    if (item.enhancement === 0) return run(command)
    confirmDialog(root, { label: '確認丟棄', text: `${enhancedName(item)} 已經強化過，丟下後會掉在地上，一段時間後消失。確定要丟棄嗎？`, onConfirm: () => run(command) })
  }

  /** 穿上走的欄位與格：戒指有空格就放空格，沒有就換第一格。 */
  function equipCommand(item: ItemInfo, equipment: InventorySnapshot['equipment']): Parameters<Game['dispatch']>[0] | null {
    const slot = slotIdOf(item)
    return slot === null ? null : { type: 'equip', itemId: item.id, slot, index: Math.max(0, equipment[slot]?.indexOf(null) ?? 0), enhancement: item.enhancement }
  }

  function packRow(character: CharacterSnapshot, equipment: InventorySnapshot['equipment'], { item, quantity, statsIfEquipped, learn, remainingMs }: PackEntrySnapshot): HTMLElement {
    const equip = equipCommand(item, equipment)
    const actions = [
      ...(item.kind === 'consumable'
        ? [button('使用', `使用${item.name}`, () => run({ type: 'use-item', itemId: item.id })), ...hotbarAssign(game, { kind: 'item', itemId: item.id }, item.name, text => (message = text))]
        : []),
      ...(equip ? [button('穿上', `穿上${enhancedName(item)}`, () => run(equip))] : []),
      button('丟棄', `丟棄${enhancedName(item)}`, () => drop(item)),
    ]
    const compare = comparison(character, statsIfEquipped)
    const requirement = item.minLevel !== undefined && item.minLevel > character.level ? `等級不足：最低 ${item.minLevel} 級` : null
    return el(
      'li',
      { 'data-testid': 'pack-item' },
      itemName(item, quantity),
      el('span', { class: 'kind' }, kindLabels[item.kind]),
      el('span', { class: 'weight' }, `重 ${roundWeight(item.weight * quantity)}`),
      ...itemDetails(game, item),
      ...itemTags(item, remainingMs),
      ...(requirement ? [el('span', { class: 'requirement', 'data-testid': 'level-requirement' }, requirement)] : []),
      ...(learn ? [el('span', { class: 'learn-status', 'data-testid': 'learn-status' }, `${learnStatusLabels[learn.status]}${learn.minLevel === null ? '' : `（${learn.name}，最低 ${learn.minLevel} 級）`}`)] : []),
      ...actions,
      ...(compare.length > 0 ? [el('div', { class: 'compare-lines' }, ...compare)] : []),
    )
  }

  function build(): HTMLElement | null {
    const { character, inventory } = game.snapshot()
    if (!character) return null
    return el(
      'section',
      { class: `window inventory-window ${slotClass('right')}`, role: 'dialog', 'aria-label': '背包' },
      el('header', {}, el('h2', {}, '背包'), button('×', '關閉', close)),
      el(
        'dl',
        { class: 'info' },
        el('dt', {}, '金幣'),
        el('dd', { 'data-testid': 'inventory-gold' }, String(inventory.gold)),
        el('dt', {}, '負重'),
        el('dd', { 'data-testid': 'inventory-weight' }, loadSummary(inventory.weight, inventory.capacity)),
        el('dt', {}, '負重狀態'),
        el('dd', { 'data-testid': 'inventory-load' }, loadLabels[inventory.load]),
      ),
      el('p', { class: 'message', role: 'status' }, message),
      el('h3', {}, '裝備'),
      equipmentDoll(game, inventory, (slot, index) => run({ type: 'unequip', slot, ...(index === undefined ? {} : { index }) })),
      el('h3', {}, '背包'),
      el('ul', { class: 'items' }, ...(inventory.pack.length > 0 ? inventory.pack.map(entry => packRow(character, inventory.equipment, entry)) : [el('li', { class: 'empty' }, '（空）')])),
    )
  }

  /** 快照內容變了才重建，避免每幀重畫讓按鈕在點擊中途消失。 */
  function sync() {
    const { character, inventory } = game.snapshot()
    const key = JSON.stringify([{ ...inventory, pack: packKey(inventory.pack) }, character?.level, character?.derived, message])
    if (panel && key !== shown) {
      const next = build()
      if (next) {
        panel.replaceWith(next)
        panel = next
        shown = key
      }
    }
    frame = requestAnimationFrame(sync)
  }

  function open() {
    const next = build()
    if (!next) return
    panel = next
    claimSlot(root, 'right', close)
    root.append(panel)
    const { character, inventory } = game.snapshot()
    shown = JSON.stringify([{ ...inventory, pack: packKey(inventory.pack) }, character?.level, character?.derived, message])
    frame = requestAnimationFrame(sync)
  }

  return { toggle: () => (panel ? close() : open()) }
}
