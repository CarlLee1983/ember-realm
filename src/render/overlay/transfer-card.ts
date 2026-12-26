import { enhancedName, type ItemInfo } from '../../core/items'
import { itemIcon } from '../art'
import { kindLabels, rarityLabels } from '../item-labels'
import { el } from './dom'
import type { ItemCardContent } from './item-card'
import { quantityField } from './quantity-field'
import { directionLabels, protectedCount, transferQuote, type Direction, type VaultState } from './vault-trade'

export interface TransferCard {
  content: ItemCardContent
  refresh(now: VaultState): void
}

/** 存入或取出一種道具的資訊卡內容。submit 回傳是否成交，成交後數量回到 1。 */
export function createTransferCard(opened: VaultState, direction: Direction, item: ItemInfo,
  hint: string | undefined, submit: (quantity: number, event: MouseEvent) => boolean): TransferCard {
  let now = opened
  const name = enhancedName(item)
  const verb = directionLabels[direction]
  const incoming = direction === 'withdraw'
  const field = quantityField(() => transferQuote(now, direction, item, 1).max)
  field.input.oninput = () => refresh(now)
  const [pack, vault, load] = [el('span'), el('span'), el('span')]
  const fee = el('span', { 'data-testid': 'storage-fee' })
  const reason = el('div', { class: 'ic-reason loss', id: 'transfer-reason' })
  const go = el('button', { type: 'button', class: 'ic-primary', 'aria-label': verb + name, 'aria-describedby': reason.id })
  go.onclick = event => { if (submit(field.count(), event)) field.set(1) }

  function refresh(next: VaultState) {
    now = next
    const focused = document.activeElement
    const quantity = field.count()
    const quote = transferQuote(now, direction, item, quantity)
    const reserved = incoming ? 0 : protectedCount(now, item)
    const sign = incoming ? 1 : -1
    const show = (node: HTMLElement, label: string, before: number, after: number) => {
      node.textContent = label + ' ' + before + (quote.reason ? '' : ' → ' + after)
    }
    show(pack, '背包', quote.held, quote.held + sign * quantity)
    show(vault, '倉庫', quote.stored, quote.stored - sign * quantity)
    show(load, '負重', now.inventory.weight, quote.load)
    fee.textContent = quote.fee ? '手續費 ' + quote.fee + ' 金幣' : '免費'
    reason.textContent = quote.max ? quote.reason || (reserved && quantity > quote.held - reserved ? '追蹤中的配方需要 ' + reserved + ' 件' : '') : ''
    field.paint()
    go.disabled = !!quote.reason
    go.textContent = quote.reason ? verb : verb + ' ' + quantity + ' 件'
    // 停用的按鈕會丟失焦點，接下來的 Tab 就會關掉背包。
    if (focused instanceof HTMLButtonElement && focused.disabled) focused.closest<HTMLElement>('.item-card')?.focus({ preventScroll: true })
  }

  refresh(opened)
  return {
    refresh,
    content: {
      icon: itemIcon(item.id),
      title: el('div', { class: 'ic-title' }, el('strong', { class: 'rarity-' + item.rarity }, name),
        el('span', {}, rarityLabels[item.rarity] + ' · ' + kindLabels[item.kind]), el('span', {}, '單重 ' + item.weight)),
      lines: hint ? [el('div', {}, hint)] : [],
      actions: [field.node,
        el('div', { class: 'ic-sum' }, pack, vault, load, fee), reason, go],
    },
  }
}
