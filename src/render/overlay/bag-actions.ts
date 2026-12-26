import { currentLayout, keyLabels } from '../classic-keys'
import type { Command, Game } from '../../core/game'
import type { HotbarEntry } from '../../core/hotbar'
import { enhancedName, isStackable, type ItemInfo } from '../../core/items'
import { hotbarPages } from '../hotbar-page'
import { confirmDialog } from './confirm-dialog'
import { button } from './dom'
import { hotbarAssign } from './hotbar-assign'
import { quantityField } from './quantity-field'
import { countOf } from './vault-trade'

interface Links {
  run(command: Command, success: string): void
  report(text: string, error?: boolean): void
}

export interface BagActionState {
  item: ItemInfo
  /** 可以穿上的裝備：穿到哪一格、那一格現在有沒有東西、不能穿的原因。 */
  wear: { slot: string; index: number; current: unknown; warning: { label: string; detail: string } | undefined } | undefined
  /** 使用鈕要停用的原因；空字串代表可以按。 */
  blocked: string
}

/** 背包資訊卡的操作按鈕。同一件道具沿用同一批節點，戰鬥中畫面更新不會打斷按到一半的點擊、下拉選單與鍵盤焦點。 */
export function createBagActions(root: HTMLElement, game: Game, { run, report }: Links) {
  let shown = ''
  let nodes: HTMLElement[] = []
  let equip: HTMLButtonElement | undefined
  let use: HTMLButtonElement | undefined

  const held = (item: ItemInfo) => countOf(game.snapshot().inventory.pack, item)

  function askDrop(item: ItemInfo) {
    const name = enhancedName(item)
    const count = held(item)
    const field = isStackable(item.kind) && count > 1 ? quantityField(() => held(item)) : undefined
    const quantity = () => field?.count() ?? 1
    confirmDialog(root, {
      label: '確認丟棄',
      text: field ? `丟棄「${name}」多少件？持有 ${count} 件，道具掉在地上一段時間後會消失。` : `確定丟棄「${name}」？道具掉在地上一段時間後會消失。`,
      field: field && (confirm => {
        const paint = () => {
          field.paint()
          const value = field.count()
          confirm.disabled = !(value >= 1 && value <= held(item))
          const focused = document.activeElement
          if (focused instanceof HTMLButtonElement && focused.disabled) field.input.focus({ preventScroll: true })
        }
        field.input.oninput = paint
        paint()
        return field
      }),
      // 持有數在確認前變少時由核心拒絕，不會改丟別的數量。
      onConfirm: () => run({ type: 'drop', itemId: item.id, enhancement: item.enhancement, quantity: quantity() }, `已丟棄 ${name} ${quantity()} 件`),
    })
  }

  function hotbarControls(entry: HotbarEntry, itemId: string, name: string) {
    const assign = hotbarAssign(game, entry, name, text => report(text, !text.startsWith('已')))
    const select = assign.find(node => node instanceof HTMLSelectElement)
    if (select) {
      const firstPage = game.snapshot().hotbar.map((slot, index) => ({ slot, index }))
        .filter(({ index }) => index >= hotbarPages.slotOf(0) && index <= hotbarPages.slotOf(7))
      const assigned = firstPage.find(({ slot }) => slot?.kind === 'item' && slot.item.id === itemId)
      const free = firstPage.find(({ slot }) => !slot)
      Array.from(select.options).forEach((choice, i) => { choice.textContent = (i < 8 ? '1' : '2') + ' · ' + keyLabels()[i % 8 + 4] })
      select.value = String(assigned?.index ?? free?.index ?? hotbarPages.slotOf(0))
    }
    return assign
  }

  function build({ item, wear }: BagActionState) {
    const name = enhancedName(item)
    const consumable = item.kind === 'consumable'
    equip = wear && button('', '穿上' + name, () => run({ type: 'equip', itemId: item.id, slot: wear.slot, index: wear.index, enhancement: item.enhancement }, '已穿上 ' + name))
    use = consumable ? button('使用', '使用' + name, () => run({ type: 'use-item', itemId: item.id }, '已使用 ' + name)) : undefined
    for (const primary of [equip, use]) if (primary) primary.className = 'ic-primary'
    nodes = [
      ...(consumable ? hotbarControls({ kind: 'item', itemId: item.id }, item.id, name) : []),
      ...(!item.bound && !item.quest ? [button('丟棄', '丟棄' + name, () => askDrop(item))] : []),
      ...(equip ? [equip] : []),
      ...(use ? [use] : []),
    ]
  }

  /** key 是背包格子的識別；key、穿戴目標或鍵位配置換了才重做按鈕。 */
  return function actions(key: string, state: BagActionState): readonly HTMLElement[] {
    const { wear, blocked } = state
    const signature = JSON.stringify([key, wear?.slot, wear?.index, currentLayout()])
    if (signature !== shown) {
      shown = signature
      build(state)
    }
    if (equip && wear) {
      equip.textContent = wear.warning?.label ?? (wear.current ? '換上' : '穿上')
      equip.disabled = !!wear.warning
      equip.title = wear.warning?.detail ?? ''
    }
    if (use) {
      use.disabled = !!blocked
      use.title = blocked
    }
    return nodes
  }
}
