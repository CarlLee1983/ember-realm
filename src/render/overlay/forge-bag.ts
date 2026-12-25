import { currentLayout } from '../classic-keys'
import { buffItemHint } from '../buff-text'
import type { GameEvent } from '../../core/events'
import { enhanceHint, enhanceMark, type EnhancePick } from './enhance-pick'
import type { SaleDesk } from './shop-window'
import type { VaultDesk } from './vault-window'
import { arrange, emptyTile, gridCapacity } from './tile-grid'
import { itemUsage } from './stock-preview'
import { tradeKey } from './vault-search'
import { checkUse } from '../../core/consumables'
import { bagWearWarning } from './bag-wear'
import type { CharacterSnapshot } from '../../core/character'
import type { Game } from '../../core/game'
import { roundWeight, type InventorySnapshot, type PackEntrySnapshot, type PackRef } from '../../core/inventory'
import { enhancedName, isStackable, slotIdOf, type ItemInfo } from '../../core/items'
import { ammoSlotId } from '../../data/equipment'
import { itemIcon } from '../art'
import { describeEvent } from '../messages'
import { carryReadout, kindLabels, lootHint, rarityLabels } from '../item-labels'
import { createBagActions } from './bag-actions'
import { bagReorder, refAfterMove } from './bag-reorder'
import { button, closeButton, el } from './dom'
import { bonusText, nextStepText, scrollText, weaponPowerText } from './enhance-info'
import { createItemCard } from './item-card'
import { artIcon, itemName, itemTags, packKey } from './item-parts'
import { enhanceClassLabels, learnStatusLabels, rejectMessages, statLabels } from './labels'
import { statChanges } from './stat-preview'
import { claimSlot } from './window-slots'
import './forge-bag.css'

type Cell = { key: string; ref: PackRef; item: ItemInfo; quantity: number; entry: PackEntrySnapshot }
type Command = Parameters<Game['dispatch']>[0]
type GearCallbacks = { open(slot?: string, index?: number): void; focus(slot: string, index: number): void }
interface BagLinks {
  openReset(): void
  openForms(scrollId: string): void
  enhance: EnhancePick
  /** 商店停在「賣出」頁時的賣單；這時單擊格子是加入或移出賣單。 */
  sale(): SaleDesk | undefined
  /** 倉庫開著時的櫃台；這時資訊卡改成存入，雙擊整疊存入。 */
  vault(): VaultDesk | undefined
  gear: GearCallbacks
}
type GearSource = 'select' | 'drop' | 'unequip'
type Target = { slot: string; index: number; label: string }

function defaultIndex(inventory: InventorySnapshot, slot: string) {
  return Math.max(0, inventory.equipment[slot]?.indexOf(null) ?? 0)
}

const cellKey = ({ itemId, enhancement, nth }: PackRef) => `${itemId}-${enhancement}-${nth}`

function deltas(changes: ReturnType<typeof statChanges>) {
  return changes.map(({ key, diff }) =>
    el('span', { class: diff > 0 ? 'gain' : 'loss' }, `${statLabels[key]} ${diff > 0 ? '+' : ''}${diff}`))
}

export function createForgeBag(root: HTMLElement, game: Game, { openReset, openForms, enhance, sale, vault, gear: callbacks }: BagLinks): { onEvent(event: GameEvent): void; openEnhance(id: string): void; toggle(): void; showEquipped(): void; showPack(): void; showFor(slot: string, index: number): void; followGear(slot: string, index: number, source: GearSource): void } {
  let target: Target | undefined
  // 點選已穿戴的戒指只指定格號，保留整份背包清單。
  let preferred: Target | undefined
  // 換裝後第一格會自動補位。查看裝備時，先顯示玩家剛穿上的欄位。
  let equipped: Pick<Target, 'slot' | 'index'> | undefined
  let selected: string | undefined
  // 換裝與強化後仍標出那一格，但只有玩家點了格子才跳資訊卡。
  let inspecting = false
  let frame = 0
  let shown = ''
  let cells: Cell[] = []
  // 同一格沿用同一個節點，畫面更新時按到一半的點擊、焦點與拖放都不中斷。
  let tiles = new Map<string, HTMLButtonElement>()
  let mode = ''
  // 同名裝備的賣單只記件數。優先標示玩家真正點過的那幾格。
  let marks: string[] = []
  // 強化點擊的第二下仍會湊成雙擊，不能順手穿上剛強化的裝備。
  let picked = false
  // 兩下都落在同一格才算雙擊存入。
  let pressed: string | undefined
  const gold = el('span', { 'data-testid': 'inventory-gold' })
  const load = el('span', { 'data-testid': 'inventory-weight' })
  const effect = el('strong', { 'data-testid': 'inventory-load' })
  const status = el('div', { class: 'fb-status', role: 'status' })
  const carry = el('div', { class: 'fb-carry' }, effect, el('span', {}, lootHint), status)
  const pack = el('strong', { class: 'fb-count' })
  const launcher = button('並排比較', '開啟裝備視窗', showEquipped)
  const clear = button('全部', '全部', showPack)
  clear.className = 'fb-clear'
  const filter = el('select', { 'aria-label': '道具分類' }, el('option', { value: '' }, '全部種類'),
    ...Object.entries(kindLabels).map(([value, name]) => el('option', { value }, name)))
  filter.onchange = () => show()
  const grid = el('div', { class: 'fb-grid', tabindex: '-1' })
  const gather = button('', '存入同類', () => {
    vault()?.gather()
    sync()
    if (gather.disabled) grid.focus({ preventScroll: true })
  })
  gather.className = 'fb-gather'
  gather.title = '把倉庫已有的消耗品與雜物一次存入'
  gather.onkeydown = event => { if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault() }
  const cancelPick = el('button', { type: 'button', 'aria-label': '取消強化選取' }, '取消')
  cancelPick.onclick = event => {
    // 雙擊「使用」的第二下會落在同位置的取消鈕上。
    if (event.detail > 1) return
    enhance.cancel()
    sync()
  }
  const panel = el('section', { class: 'window forge-bag slot-right', role: 'dialog', 'aria-label': '背包' },
    el('header', {}, el('h2', {}, '背包'), gold, load, closeButton(close)),
    carry, el('div', { class: 'fb-tabs' }, pack, launcher, gather, filter, clear, cancelPick), grid)
  const card = createItemCard(root, panel, 'left', () => {
    selected = undefined
    shown = ''
    sync()
  })
  // 空格數跟著視窗高度補滿。
  new ResizeObserver(() => { shown = '' }).observe(grid)

  const tip = el('div', { class: 'fb-tip', role: 'tooltip', id: 'pack-tip' })
  let anchor: HTMLButtonElement | undefined
  let marked: HTMLElement[] = []

  function dismiss() {
    anchor?.removeAttribute('aria-describedby')
    anchor = undefined
    tip.remove()
    marked.forEach(cell => cell.classList.remove('fg-match'))
    marked = []
  }
  grid.onscroll = dismiss

  const actionsOf = createBagActions(root, game, { run, report })
  // 拖放中的格子：資訊卡暫時讓開，放開後回來；放上快捷欄的不回來。
  let dragged: { tile: HTMLButtonElement; hotbar: string } | undefined
  const hotbarKeys = () => JSON.stringify(game.snapshot().hotbar.map(slot => slot && (slot.kind === 'skill' ? slot.skill.id : slot.item.id)))
  const startMove = bagReorder(grid, {
    cells: () => cells,
    blocked: () => !!(enhance.pending() || sale() || vault()),
    move(item, to) {
      const chosen = cells.find(c => c.key === selected)?.ref
      const { pack } = game.snapshot().inventory
      const result = game.dispatch({ type: 'move-item', item, to })
      if (!result.ok) return report(rejectMessages[result.reason], true)
      // 同一種道具的第幾筆可能換了，選取要跟著原本那一件。
      if (chosen) selected = cellKey(refAfterMove(pack, item, to, chosen))
      report('')
      shown = ''
      sync()
    },
    report: text => report(text, true),
  })
  // 收尾不能只靠 dragend：Firefox 在來源格子被搬動後可能不發（Mozilla bug 460801）。
  function endDrag() {
    if (!dragged) return
    // 放上快捷欄後卡片不回來；取消、沒成立或只是排序就恢復原本的卡片。
    if (dragged.hotbar !== hotbarKeys()) inspecting = false
    dragged = undefined
    shown = ''
  }
  // 掛在 document 上：快捷欄與裝備格的放下也收得到，且排在它們處理完之後。
  document.addEventListener('drop', () => {
    endDrag()
    if (panel.isConnected) sync()
  })
  // 原生拖放期間不會有 pointerdown，收到就表示拖放早已結束。
  document.addEventListener('pointerdown', endDrag, true)

  function comparison(character: CharacterSnapshot, inventory: InventorySnapshot, { item, entry }: Cell) {
    const slot = slotIdOf(item)
    if (!slot) return
    const fallback = defaultIndex(inventory, slot)
    const index = target?.index ?? (preferred?.slot === slot ? preferred.index : fallback)
    const destination = gearTarget(slot, index)
    if (!destination) return
    const current = slot === ammoSlotId ? inventory.ammo?.item : inventory.equipment[slot]?.[index]
    const full = slot === ammoSlotId && inventory.ammo?.item.id === item.id && inventory.ammo.quantity >= (item.ammo?.stackLimit ?? 0)
    const warning = bagWearWarning(game, character, inventory.equipment, item) ??
      (full ? { label: '彈藥已滿', detail: '彈藥欄已滿' } : undefined)
    const stats = entry.statsIfEquippedByIndex?.[index] ?? (index === fallback ? entry.statsIfEquipped : null)
    return { ...destination, current, warning, changes: statChanges(character.derived, warning ? null : stats),
      unchanged: slot === ammoSlotId ? '裝填箭矢' : '屬性不變',
      wearing: '目前' + destination.label + '　' + (current ? enhancedName(current) : '無') }
  }

  function peek(tile: HTMLButtonElement, key: string, dragging = false) {
    dismiss()
    const cell = cells.find(c => c.key === key)
    const { inventory, character } = game.snapshot()
    if (!cell || !character || !tile.isConnected || (!dragging && card.isOpen() && key === selected)) return
    const { item, quantity } = cell
    const attempt = enhance.preview(item)
    if (attempt) {
      const power = weaponPowerText(game, item, attempt)
      tip.replaceChildren(itemName(item, quantity),
        el('strong', { class: attempt.ok && attempt.safe ? 'gain' : 'loss' }, enhanceHint(attempt)),
        ...(power ? [el('div', {}, '成功時' + power)] : []))
      return placeTip(tile)
    }
    const desk = sale()
    const store = vault()
    const trading = !!desk || !!store
    const wear = comparison(character, inventory, cell)
    if (wear && !wear.warning) {
      marked = Array.from(root.querySelectorAll<HTMLElement>('.fg-cell')).filter(node =>
        node.dataset.slot === wear.slot && (dragging || node.dataset.gearKey === wear.slot || node.dataset.gearKey === wear.slot + '-' + wear.index))
      marked.forEach(node => node.classList.add('fg-match'))
    }
    if (dragging) return
    tip.replaceChildren(itemName(item, quantity))
    if (wear) {
      tip.append(el('div', {}, wear.wearing))
      if (wear.warning) tip.append(el('strong', { class: 'loss' }, wear.warning.detail))
      else {
        if (wear.changes.length) tip.append(el('div', { class: 'fb-deltas' }, ...deltas(wear.changes)))
        else tip.append(el('div', {}, wear.unchanged))
        if (!trading) tip.append(el('strong', {}, wear.current ? '雙擊換上' : '雙擊穿上'))
      }
    } else {
      const use = supply(item.id)
      const reason = doubleClickWarning(item, character)
      const detail = use?.kind === 'restore' ? (use.hp ? '回復 HP ' + use.hp : '回復 MP ' + use.mp)
        : use?.kind === 'eat' ? '飽食度 +' + use.satiety : buffItemHint(item.id) || itemUsage(game, item) || kindLabels[item.kind]
      tip.append(el('div', {}, detail))
      if (opensForms(item.id) && !trading) tip.append(el('strong', {}, '雙擊選擇變身形態'))
      if (use && !trading) tip.append(el('strong', { class: reason ? 'loss' : '' }, reason || '雙擊使用一' + unit(item.id)))
      if (item.enhanceClass && !trading) tip.append(el('strong', {}, '雙擊後點選要強化的裝備'))
    }
    if (store) {
      const ban = store.ban(item)
      const reserved = store.reserved(item)
      if (reserved) tip.append(el('div', {}, '配方保留 ' + reserved + ' 件'))
      tip.append(el('strong', { class: ban ? 'loss' : '' }, ban || '雙擊整疊存入'))
    }
    if (desk) {
      const { price, blocked } = desk.offer(item)
      tip.append(blocked ? el('strong', { class: 'loss' }, blocked)
        : el('strong', {}, `單價 ${price} 金幣　單擊${tile.dataset.sale === 'in' ? '移出' : '加入'}賣單`))
    }
    placeTip(tile)
  }

  function placeTip(tile: HTMLButtonElement) {
    anchor = tile
    tile.setAttribute('aria-describedby', tip.id)
    root.append(tip)
    const rect = tile.getBoundingClientRect()
    const { width, height } = tip.getBoundingClientRect()
    const bag = panel.getBoundingClientRect()
    const left = bag.left - width - 8
    const side = !card.isOpen() && left >= (root.querySelector('.slot-left')?.getBoundingClientRect().right ?? 0) + 6
    const above = rect.top - height - 8
    const x = side ? left : Math.min(innerWidth - width - 6, rect.left)
    const y = side ? rect.top + (rect.height - height) / 2 : above >= 6 ? above : rect.bottom + 8
    tip.style.left = Math.max(6, x) + 'px'
    tip.style.top = Math.max(6, Math.min(innerHeight - height - 6, y)) + 'px'
  }

  function openEnhance(id: string) {
    enhance.start(id)
    showPack()
    choose(id + '-0-0')
    grid.focus({ preventScroll: true })
  }

  function close() {
    dismiss()
    enhance.cancel()
    cancelAnimationFrame(frame)
    card.close()
    panel.remove()
    selected = undefined
    target = preferred = equipped = undefined
    filter.value = ''
    shown = ''
  }

  function report(text: string, error = false) {
    status.textContent = status.title = text
    status.classList.toggle('loss', error)
  }

  function supply(id: string) {
    const use = game.enhancementRules.items[id]?.use
    if (use?.kind === 'restore' || use?.kind === 'buff' || use?.kind === 'eat') return use
  }

  function unit(id: string) {
    return id.endsWith('-potion') || id.endsWith('-tonic') ? '瓶' : '份'
  }

  function doubleClickWarning(item: ItemInfo, character: CharacterSnapshot) {
    const use = supply(item.id)
    if (!use) return ''
    const rejection = checkUse(item, use, character)
    if (rejection) return rejectMessages[rejection]
    if (use.kind === 'restore' && !(use.hp && character.hp < character.derived.hpMax) &&
        !(use.mp && character.mp < character.derived.mpMax)) return (use.hp ? 'HP' : 'MP') + ' 已滿，雙擊不使用'
    return ''
  }

  function run(command: Command, success: string) {
    const id = command.type === 'use-item' && supply(command.itemId) ? command.itemId : undefined
    const result = game.dispatch(command)
    if (result.ok) {
      if (command.type === 'equip') {
        selected = undefined
        shown = ''
      }
      if (id) {
        const left = game.snapshot().inventory.pack.find(entry => entry.item.id === id)?.quantity ?? 0
        // 最後一份用完後，下一次點擊必須重新選取，避免使用鈕換成另一件道具。
        if (!left) selected = undefined
        success += ` · 剩 ${left} ${unit(id)}`
      }
      report(success)
      sync()
      if (command.type === 'equip') {
        equipped = {slot: command.slot, index: command.index ?? 0}
        callbacks?.focus(equipped.slot, equipped.index)
      }
    } else if (result.reason === 'needs-allocation') {
      closeCard()
      openReset()
    }
    else if (result.reason === 'needs-target' && command.type === 'use-item') openEnhance(command.itemId)
    else if (result.reason === 'needs-form' && command.type === 'use-item') {
      closeCard()
      openForms(command.itemId)
    }
    else {
      const item = cells.find(c => c.key === selected)?.item
      if (result.reason === 'offhand-occupied' && command.type === 'equip') {
        return report(command.slot === 'weapon' ? '請先卸下副手，再換雙手武器' : '請先卸下雙手武器，再裝副手', true)
      }
      const reason = result.reason === 'level-too-low' && item?.minLevel
        ? `等級不足　需要 Lv.${item.minLevel}，無法使用${item.name}`
        : result.reason === 'class-not-allowed' && command.type === 'equip'
          ? `職業不符　${game.snapshot().character?.className}不能穿上${item?.name}`
          : rejectMessages[result.reason]
      report(reason, true)
    }
  }

  function inspect(character: CharacterSnapshot, inventory: InventorySnapshot) {
    const cell = cells.find(c => c.key === selected)
    const item = cell?.item
    const tile = Array.from(grid.querySelectorAll<HTMLButtonElement>('button')).find(node => node.dataset.key === selected)
    const store = vault()
    if (!inspecting || dragged?.tile.isConnected || !cell || !item || !tile) {
      if (card.contains(document.activeElement)) grid.focus({ preventScroll: true })
      return store && inspecting ? card.retire() : card.close()
    }
    if (store) return card.show(tile, store.card(item))

    const lines: Node[] = []
    const say = (text: string, attrs: Record<string, string> = {}) => lines.push(el('span', attrs, text))
    const { quantity, entry } = cell
    const name = enhancedName(item)
    const wear = comparison(character, inventory, cell)
    const warning = wear?.warning
    const level = wear && item.minLevel ? ' · 最低 ' + item.minLevel + ' 級' : ''
    const title = el('div', { class: 'ic-title' }, el('strong', { class: 'rarity-' + item.rarity }, name),
      el('span', {}, rarityLabels[item.rarity] + ' · ' + kindLabels[item.kind] + level),
      el('span', {}, '重量 ' + roundWeight(item.weight * quantity)))
    const bonus = bonusText(item)
    const next = nextStepText(game, item)
    const scroll = scrollText(game, item)
    const use = supply(item.id)
    const reason = doubleClickWarning(item, character)
    if (use) {
      say(`持有 ${quantity} ${unit(item.id)} · ${reason || '雙擊使用一' + unit(item.id)}`, { class: reason ? 'loss' : 'gain' })
      if (use.kind === 'restore') say(use.hp ? '回復 HP ' + use.hp : '回復 MP ' + use.mp)
      if (use.kind === 'eat') say('飽食度 +' + use.satiety)
    }
    const hint = buffItemHint(item.id)
    if (hint) say(hint)
    if (opensForms(item.id)) say('雙擊選擇變身形態')
    if (bonus) say(bonus, { 'data-testid': 'item-bonuses' })
    if (wear) {
      say(wear.wearing)
      if (warning) say(warning.label === '等級不足' ? `等級不足　需要 Lv.${item.minLevel}（目前 Lv.${character.level}）` : warning.detail, { class: 'loss' })
      else lines.push(el('div', { class: 'ic-deltas', 'data-testid': 'pack-deltas' }, el('span', {}, wear.label),
        ...(wear.changes.length ? wear.changes.map(({ key, before, after, diff }) =>
          el('span', { class: diff > 0 ? 'gain' : 'loss' }, `${statLabels[key]} ${before} → ${after} (${diff > 0 ? '+' : ''}${diff})`))
          : [wear.unchanged])))
    }
    if (next) say(next, { 'data-testid': 'item-next-step' })
    if (scroll) lines.push(el('span', {}, scroll))
    if (item.enhanceClass) say('雙擊後，點選要強化的裝備')
    const usage = !use && !hint && !bonus && !scroll && !entry.learn && itemUsage(game, item)
    if (!use && isStackable(item.kind)) say(`持有 ${quantity} 件`)
    if (usage) say(usage)
    lines.push(...itemTags(item, entry.remainingMs))
    if (entry.learn) {
      const { status, name, minLevel } = entry.learn
      const requirement = minLevel === null ? name : name + '，最低 ' + minLevel + ' 級'
      say(learnStatusLabels[status] + '（' + requirement + '）', { 'data-testid': 'learn-status' })
    }

    const focused = card.actions.contains(document.activeElement)
    const blocked = use?.kind === 'restore' ? '' : reason
    card.show(tile, { icon: itemIcon(item.id), title, lines, actions: actionsOf(cell.key, { item, wear, blocked }) })
    // 停用的按鈕會丟失焦點，接下來的 Tab 就會關掉背包。
    const held = document.activeElement
    if (focused && held instanceof HTMLButtonElement && held.disabled) card.focus()
  }

  /** 收卡後保留選取標示，之後的更新不會再把卡叫回來。 */
  function closeCard() {
    inspecting = false
    card.close()
  }

  function choose(key: string | undefined, inspect = false) {
    equipped = undefined
    selected = key
    inspecting = inspect
    report('')
    shown = ''
    sync()
  }

  function showEquipped() {
    closeCard()
    const item = cells.find(c => c.key === selected)?.item
    const slot = item && slotIdOf(item)
    if (equipped) callbacks?.open(equipped.slot, equipped.index)
    else if (target) callbacks?.open(target.slot, target.index)
    else if (preferred) callbacks?.open(preferred.slot, preferred.index)
    else if (slot) callbacks?.open(slot, defaultIndex(game.snapshot().inventory, slot))
    else callbacks?.open()
  }

  /** 單擊格子把道具放進賣單或拿出來，格子本身留在原位。 */
  function toggleSale(desk: SaleDesk, { item, quantity, key }: Cell, marked: boolean) {
    choose(key)
    const { blocked } = desk.offer(item)
    if (blocked) return report(blocked, true)
    marks = marks.filter(mark => mark !== key)
    if (marked) desk.remove(item)
    else {
      marks.unshift(key)
      desk.add(item)
    }
    sync()
    const count = isStackable(item.kind) ? desk.count(item) || quantity : 1
    report((marked ? '已移出賣單 ' : '已加入賣單 ') + enhancedName(item) + (marked || count === 1 ? '' : ' ×' + count))
  }

  const opensForms = (id: string) => game.enhancementRules.items[id]?.use?.kind === 'transform'

  /** 格子節點會沿用，所以點擊時要重新查它現在代表的那一筆。 */
  function makeTile({ item, key }: Cell) {
    const name = enhancedName(item)
    const slot = slotIdOf(item)
    const tile = button('', name, () => {
      const cell = cells.find(c => c.key === key)
      if (!cell) return
      const { item } = cell
      if (enhance.pending()) {
        // 連點卷軸的餘下幾擊可能落在換到游標下的裝備。
        if (repeated) return
        picked = true
        enhance.attempt(item, { kind: 'pack', itemId: item.id, enhancement: item.enhancement }, text => report(text, true))
        return sync()
      }
      // 強化的第二下留著結果訊息，不改選取。
      if (picked && repeated) return
      const desk = sale()
      if (desk) {
        // 雙擊的第二下不算，免得剛放進賣單又被拿出來。
        if (!repeated) toggleSale(desk, cell, tile.dataset.sale === 'in')
        return
      }
      const store = vault()
      if (store) {
        if (press.detail > 1) {
          const twice = press.detail === 2 && pressed === key
          pressed = undefined
          if (!twice) return
          store.store(cell, press)
          return sync()
        }
        if (store.echo(press)) return
        pressed = key
      }
      if (preferred?.slot !== slot) preferred = undefined
      choose(key, true)
      if (byKeyboard) card.focus()
      if (slot) callbacks?.focus(slot, target?.index ?? preferred?.index ?? defaultIndex(game.snapshot().inventory, slot))
    })
    let repeated = false
    let byKeyboard = false
    let press: MouseEvent
    tile.addEventListener('click', event => {
      press = event
      repeated = event.detail > 1
      byKeyboard = event.detail === 0
      if (!repeated) picked = false
    }, { capture: true })
    // 按住 Enter 不能讓道具在賣單裡反覆進出。
    tile.onkeydown = event => { if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault() }
    tile.className = 'fb-tile rarity-' + item.rarity
    tile.dataset.key = key
    tile.dataset.testid = 'pack-item'
    tile.append(artIcon(itemIcon(item.id)))
    if (item.enhancement) tile.append(el('small', {}, '+' + item.enhancement))
    // 補位也會觸發 mouseenter，等游標實際移動才預覽下一件。
    tile.onmousemove = () => { if (anchor !== tile) peek(tile, key) }
    tile.onfocus = () => peek(tile, key)
    tile.onmouseleave = tile.onblur = () => { if (anchor === tile) dismiss() }
    tile.ondragend = () => {
      dismiss()
      endDrag()
      sync()
    }
    tile.ondragstart = event => {
      const cell = cells.find(c => c.key === key)
      if (!cell) return
      dismiss()
      dragged = { tile, hotbar: hotbarKeys() }
      card.close()
      startMove(event, cell.ref)
      if (item.kind === 'consumable') event.dataTransfer?.setData('application/x-ember-slot', JSON.stringify({ kind: 'item', itemId: item.id }))
      if (slot) {
        peek(tile, key, true)
        event.dataTransfer?.setData('application/x-ember-gear', JSON.stringify({ itemId: item.id, enhancement: item.enhancement, slot }))
      }
    }
    if (slot || supply(item.id) || item.enhanceClass || opensForms(item.id)) tile.ondblclick = () => {
      if (picked || enhance.pending() || sale() || vault() || selected !== key || !tile.isConnected) return
      const character = game.snapshot().character
      if (!character) return
      const reason = doubleClickWarning(item, character)
      if (reason) return report(reason, true)
      card.actions.querySelector<HTMLButtonElement>('.ic-primary')?.click()
    }
    return tile
  }

  function paintQuantity(tile: HTMLButtonElement, quantity: number) {
    let badge = tile.querySelector('b')
    if (quantity <= 1) return badge?.remove()
    if (!badge) tile.insertBefore(badge = el('b'), tile.querySelector('small'))
    badge.textContent = String(quantity)
  }

  /** 賣單裡每種道具有幾件，就亮幾格；點過的優先，其餘依背包順序。 */
  function soldKeys(desk: SaleDesk) {
    const sold = new Set<string>()
    const left = new Map<string, number>()
    for (const { item, key } of [...cells].sort((a, b) => Number(marks.includes(b.key)) - Number(marks.includes(a.key)))) {
      const group = tradeKey({ item })
      const count = left.get(group) ?? desk.count(item)
      if (count > 0) sold.add(key)
      left.set(group, isStackable(item.kind) ? count : count - 1)
    }
    return sold
  }

  /** 選強化目標、開著賣單或倉庫時，同一批格子換成對應的標示，節點不重建。 */
  function decorate(scroll?: ItemInfo, desk?: SaleDesk, store?: VaultDesk) {
    const sold = desk && soldKeys(desk)
    grid.querySelectorAll<HTMLButtonElement>('button').forEach(tile => {
      const cell = cells.find(c => c.key === tile.dataset.key)
      if (!cell) return
      const attempt = scroll && enhance.preview(cell.item)
      if (attempt) tile.dataset.enhance = enhanceMark(attempt)
      else delete tile.dataset.enhance
      if (sold && !scroll) tile.dataset.sale = desk?.offer(cell.item).blocked ? 'blocked' : sold.has(cell.key) ? 'in' : 'out'
      else delete tile.dataset.sale
      if (store?.ban(cell.item)) tile.dataset.vault = 'blocked'
      else delete tile.dataset.vault
      tile.draggable = !scroll && !desk && (!store || cell.item.kind === 'consumable' || !!slotIdOf(cell.item))
      tile.setAttribute('aria-pressed', String(!scroll && (sold ? sold.has(cell.key) : cell.key === selected)))
    })
  }

  let gridKey = ''
  function sync() {
    const { inventory, character } = game.snapshot()
    if (!character) return close()
    const full = [character.hp >= character.derived.hpMax, character.mp >= character.derived.mpMax, character.satiety >= character.satietyMax]
    const scroll = enhance.pending()
    const desk = scroll ? undefined : sale()
    const store = scroll ? undefined : vault()
    const quotes = desk && inventory.pack.map(({ item }) => [desk.count(item), desk.offer(item)])
    const fingerprint = currentLayout() + JSON.stringify([scroll?.id, quotes, store?.fingerprint(), character.essenceUsed, { ...inventory, pack: packKey(inventory.pack) }, character.level, character.derived, full])
    if (shown === fingerprint) return
    dismiss()
    shown = fingerprint
    const nextMode = scroll ? 'enhance' : desk ? 'sale' : store ? 'vault' : ''
    if (mode !== nextMode) {
      mode = panel.dataset.mode = nextMode
      if (!desk) marks = []
      // 倉庫的資訊卡與平常的不同，進出倉庫都從頭選。
      selected = pressed = undefined
      inspecting = false
      report('')
    }
    gold.textContent = inventory.gold.toLocaleString('zh-TW')
    gold.title = '金幣 ' + inventory.gold
    gold.setAttribute('aria-label', gold.title)
    const { label, remaining, percent, detail, effect: consequence } = carryReadout(inventory)
    load.textContent = `負重 ${inventory.weight} / ${inventory.capacity}　${percent}　剩餘 ${remaining}`
    load.title = detail
    carry.dataset.load = load.dataset.load = inventory.load
    carry.style.setProperty('--carried', percent)
    effect.textContent = label + ' · ' + consequence
    const occurrences = new Map<string, number>()
    const bag = inventory.pack.map(entry => {
      const base = `${entry.item.id}-${entry.item.enhancement}`
      const occurrence = occurrences.get(base) ?? 0
      occurrences.set(base, occurrence + 1)
      const ref = { itemId: entry.item.id, enhancement: entry.item.enhancement, nth: occurrence }
      return { key: cellKey(ref), ref, entry, item: entry.item, quantity: entry.quantity }
    })
    filter.hidden = !!target || !!scroll
    // 開裝備視窗會取代左邊的商店或倉庫，這時不提供。
    launcher.hidden = !!desk || !!store
    const kinds = store?.gatherable() ?? 0
    gather.hidden = !store
    gather.disabled = !kinds
    gather.textContent = '存入同類 ' + kinds + ' 種'
    cancelPick.hidden = !scroll
    launcher.textContent = scroll ? '身上裝備' : '並排比較'
    clear.hidden = !target && !preferred
    cells = bag.filter(c => target ? slotIdOf(c.item) === target.slot : !filter.value || c.item.kind === filter.value)
    pack.textContent = target ? target.label + ' · ' + cells.length : '道具 ' + bag.length
    if (selected && !cells.some(c => c.key === selected)) selected = undefined
    const slots = gridCapacity(grid, cells.length)
    const signature = JSON.stringify([slots, cells.map(c => [c.key, c.quantity])])
    // Keep the clicked node alive through both clicks, even as the preview changes.
    if (gridKey !== signature) {
      gridKey = signature
      // 鍵盤游標可離開目前預覽的道具。喝快捷藥水時保留原格，消失時不代選相鄰格。
      const focused = grid.querySelector<HTMLButtonElement>('button:focus')
      const scrollTop = grid.scrollTop
      tiles = new Map(cells.map(cell => {
        const tile = tiles.get(cell.key) ?? makeTile(cell)
        paintQuantity(tile, cell.quantity)
        return [cell.key, tile]
      }))
      const empties = Array.from(grid.querySelectorAll<HTMLElement>(':scope > span'))
      arrange(grid, [...tiles.values(), ...Array.from({ length: Math.max(0, slots - cells.length) }, (_, i) => empties[i] ?? emptyTile())])
      grid.scrollTop = scrollTop
      if (focused) {
        // 移動節點會丟焦點；那一格不在了就退到格子區。
        const home = focused.isConnected ? focused : grid
        home.focus({ preventScroll: true })
        dismiss()
      }
    }
    decorate(scroll, desk, store)
    if (scroll?.enhanceClass) {
      const label = enhanceClassLabels[scroll.enhanceClass]
      const held = inventory.pack.find(({ item }) => item.id === scroll.id)?.quantity ?? 0
      pack.textContent = scroll.name + ' · 剩 ' + held + ' 張'
      pack.title = scrollText(game, scroll) ?? ''
      card.close()
      if (!status.textContent) report(cells.some(({ item }) => enhance.preview(item)?.ok)
        ? '點選發亮的' + label + '，紅框表示失敗會毀損'
        : '背包裡沒有可強化的' + label + '，可點身上的裝備')
      return
    }
    pack.title = ''
    if (desk) {
      card.close()
      if (!status.textContent) report('單擊道具加入或移出賣單')
      return
    }
    inspect(character, inventory)
    if (!status.textContent && !cells.length) report(target ? '背包裡沒有可放入「' + target.label + '」的裝備' : '沒有符合的道具')
  }

  function tick() {
    sync()
    if (panel.isConnected) frame = requestAnimationFrame(tick)
  }

  function show(requested?: Target) {
    if (!game.snapshot().character) return
    if (!panel.isConnected) {
      claimSlot(root, 'right', close)
      root.append(panel)
      frame = requestAnimationFrame(tick)
    }
    const retain = requested && panel.isConnected && target?.slot === requested.slot
    target = requested
    preferred = undefined
    if (!retain) grid.scrollTop = 0
    choose(retain ? selected : undefined)
  }

  function showPack() {
    filter.value = ''
    show()
  }

  function gearTarget(slot: string, index: number): Target | undefined {
    const def = game.equipmentSlots.find(s => s.id === slot)
    if (!def || index < 0 || index >= def.capacity) return
    return { slot, index, label: def.name + (def.capacity > 1 ? index + 1 : '') }
  }

  function showFor(slot: string, index: number) {
    const requested = gearTarget(slot, index)
    if (requested) show(requested)
  }

  function followGear(slot: string, index: number, source: GearSource) {
    if (!panel.isConnected) return
    const requested = gearTarget(slot, index)
    if (!requested) return
    if (source === 'drop') {
      // 拖的是選中那件就清掉選取，和按鈕穿上一致；同名的下一件才不會頂上來。
      if (dragged?.tile.dataset.key === selected) selected = undefined
      // 拖放指定的戒指格沿用到下一次替換，其他道具仍保留選取和捲動位置。
      if (target) target = requested
      else if (slot === 'ring') preferred = requested
      equipped = requested
      report('')
      shown = ''
      sync()
    } else if (target) {
      show(requested)
    } else {
      preferred = source === 'select' && slot === 'ring' ? requested : undefined
      choose(selected)
    }
  }

  /** 強化結果留在背包裡看：成功時改選升級後的那件，毀損時清掉選取。 */
  function onEvent(event: GameEvent) {
    if (event.type !== 'enhanced' || !panel.isConnected) return
    if (event.place.kind === 'pack') selected = event.after === null ? undefined : event.item.itemId + '-' + event.after + '-0'
    inspecting = false
    shown = ''
    sync()
    report(describeEvent(event, () => '')?.text ?? '', event.result !== 'success')
  }

  return { onEvent, openEnhance, toggle: () => panel.isConnected ? close() : showPack(), showEquipped, showPack, showFor, followGear }
}
