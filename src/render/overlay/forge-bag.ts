import { currentLayout, keyLabels } from '../classic-keys'
import { buffItemHint } from '../buff-text'
import { hotbarPages } from '../hotbar-page'
import { previewEnhance } from '../../core/enhancement'
import type { EnhanceWindow } from './enhance-window'
import { checkUse } from '../../core/consumables'
import { bagWearWarning } from './bag-wear'
import type { CharacterSnapshot } from '../../core/character'
import type { Game } from '../../core/game'
import { roundWeight, type InventorySnapshot, type PackEntrySnapshot } from '../../core/inventory'
import { enhancedName, slotIdOf, type ItemInfo } from '../../core/items'
import { ammoSlotId } from '../../data/equipment'
import { itemIcon } from '../art'
import { carryReadout, kindLabels, lootHint, rarityLabels } from '../item-labels'
import { confirmDialog } from './confirm-dialog'
import { button, el } from './dom'
import { bonusText, nextStepText, scrollText } from './enhance-info'
import { hotbarAssign } from './hotbar-assign'
import { artIcon, itemName, itemTags, packKey } from './item-parts'
import { enhanceClassLabels, learnStatusLabels, rejectMessages, statLabels } from './labels'
import { statChanges } from './stat-preview'
import { claimSlot } from './window-slots'
import './forge-bag.css'

type Cell = { key: string; item: ItemInfo; quantity: number; entry: PackEntrySnapshot }
type Command = Parameters<Game['dispatch']>[0]
type GearCallbacks = { open(slot?: string, index?: number): void; focus(slot: string, index: number): void }
type GearSource = 'select' | 'drop' | 'unequip'
type Target = { slot: string; index: number; label: string }

function defaultIndex(inventory: InventorySnapshot, slot: string) {
  return Math.max(0, inventory.equipment[slot]?.indexOf(null) ?? 0)
}

function deltas(changes: ReturnType<typeof statChanges>, limit = changes.length) {
  const spans = changes.slice(0, limit).map(({ key, diff }) =>
    el('span', { class: diff > 0 ? 'gain' : 'loss' }, `${statLabels[key]} ${diff > 0 ? '+' : ''}${diff}`))
  if (changes.length > limit) spans.push(el('span', {}, `另 ${changes.length - limit} 項`))
  return spans
}

export function createForgeBag(root: HTMLElement, game: Game, openReset: () => void, enhance: EnhanceWindow, openForms: (scrollId: string) => void, callbacks?: GearCallbacks): { openEnhance(id: string): void; toggle(): void; showEquipped(): void; showPack(): void; showFor(slot: string, index: number): void; followGear(slot: string, index: number, source: GearSource): void } {
  let target: Target | undefined
  // 點選已穿戴的戒指只指定格號，保留整份背包清單。
  let preferred: Target | undefined
  // 換裝後第一格會自動補位。查看裝備時，先顯示玩家剛穿上的欄位。
  let equipped: Pick<Target, 'slot' | 'index'> | undefined
  let selected: string | undefined = ''
  let frame = 0
  let shown = ''
  let cells: Cell[] = []
  const gold = el('span', { 'data-testid': 'inventory-gold' })
  const load = el('span', { 'data-testid': 'inventory-weight' })
  const effect = el('strong', { 'data-testid': 'inventory-load' })
  const carry = el('div', { class: 'fb-carry' }, effect, el('span', {}, lootHint))
  const pack = el('strong', { class: 'fb-count' })
  const launcher = button('並排比較', '開啟裝備視窗', showEquipped)
  launcher.hidden = !callbacks
  const clear = button('全部', '全部', showPack)
  clear.className = 'fb-clear'
  const filter = el('select', { 'aria-label': '道具分類' }, el('option', { value: '' }, '全部種類'),
    ...Object.entries(kindLabels).map(([value, name]) => el('option', { value }, name)))
  filter.onchange = () => show()
  const grid = el('div', { class: 'fb-grid', tabindex: '-1' })
  const status = el('div', { class: 'fb-status', role: 'status' })
  const preview = el('div', { class: 'fb-preview' })
  const details = button('詳情 ▴', '道具詳情', () => expandDetails(details.getAttribute('aria-expanded') !== 'true'))
  details.className = 'fb-details'
  details.setAttribute('aria-expanded', 'false')
  const actions = el('div', { class: 'fb-actions' })
  const cancelPick = button('取消', '取消強化選取', () => { enhance.cancelPick(); sync() })
  const panel = el('section', { class: 'window forge-bag slot-right', role: 'dialog', 'aria-label': '背包' },
    el('header', {}, el('h2', {}, '背包'), gold, load, button('', '關閉', close)),
    carry, el('div', { class: 'fb-tabs' }, pack, launcher, filter, clear), grid, preview,
    el('div', { class: 'fb-feedback' }, status, details), actions)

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
    if (!cell || !character || !tile.isConnected) return
    const { item, quantity } = cell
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
        tip.append(el('strong', {}, wear.current ? '雙擊換上' : '雙擊穿上'))
      }
    } else {
      const use = supply(item.id)
      const reason = doubleClickWarning(item, character)
      const detail = use?.kind === 'restore' ? (use.hp ? '回復 HP ' + use.hp : '回復 MP ' + use.mp)
        : use?.kind === 'eat' ? '飽食度 +' + use.satiety : buffItemHint(item.id) || kindLabels[item.kind]
      tip.append(el('div', {}, detail))
      if (use) tip.append(el('strong', { class: reason ? 'loss' : '' }, reason || '雙擊使用一' + unit(item.id)))
      if (item.enhanceClass) tip.append(el('strong', {}, '雙擊選擇強化目標'))
    }
    anchor = tile
    tile.setAttribute('aria-describedby', tip.id)
    root.append(tip)
    const rect = tile.getBoundingClientRect()
    const { width, height } = tip.getBoundingClientRect()
    const bag = panel.getBoundingClientRect()
    const left = bag.left - width - 8
    const side = left >= (root.querySelector('.slot-left')?.getBoundingClientRect().right ?? 0) + 6
    const above = rect.top - height - 8
    const x = side ? left : Math.min(innerWidth - width - 6, rect.left)
    const y = side ? rect.top + (rect.height - height) / 2 : above >= 6 ? above : rect.bottom + 8
    tip.style.left = Math.max(6, x) + 'px'
    tip.style.top = Math.max(6, Math.min(innerHeight - height - 6, y)) + 'px'
  }

  function expandDetails(expanded: boolean) {
    panel.classList.toggle('fb-expanded', expanded)
    details.setAttribute('aria-expanded', String(expanded))
    details.textContent = expanded ? '收合 ▾' : '詳情 ▴'
  }

  function openEnhance(id: string) {
    enhance.open(id)
    showPack()
  }

  function close() {
    dismiss()
    enhance.cancelPick()
    cancelAnimationFrame(frame)
    panel.remove()
    expandDetails(false)
    target = preferred = equipped = undefined
    filter.value = ''
    shown = ''
  }

  function report(text: string, error = false) {
    status.textContent = text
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
    } else if (result.reason === 'needs-allocation') openReset()
    else if (result.reason === 'needs-target' && command.type === 'use-item') openEnhance(command.itemId)
    else if (result.reason === 'needs-form' && command.type === 'use-item') openForms(command.itemId)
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
    const focused = document.activeElement
    const focusAction = actions.contains(focused) ? focused?.getAttribute('aria-label') : null
    const savedSlot = actions.dataset.previousKey===selected ? actions.querySelector('select')?.value : undefined
    actions.dataset.previousKey=selected
    actions.replaceChildren()
    preview.replaceChildren()
    details.hidden = !cell
    if (!cell) expandDetails(false)
    if (!cell || !item) {
      if (focusAction) grid.focus({ preventScroll: true })
      preview.append(selected === undefined ? '請選擇下一件道具' : target ? '背包裡沒有可放入「' + target.label + '」的裝備' : '沒有符合的道具')
      return
    }

    const { quantity, entry } = cell
    const name = enhancedName(item)
    const wear = comparison(character, inventory, cell)
    const warning = wear?.warning
    const level = wear && item.minLevel ? ' · 最低 ' + item.minLevel + ' 級' : ''
    const title = el('div', { class: 'fb-title' },
      el('div', {}, el('strong', { class: 'rarity-' + item.rarity }, name),
        el('span', {}, rarityLabels[item.rarity] + ' · ' + kindLabels[item.kind] + level)),
      el('span', {}, '重量 ' + roundWeight(item.weight * quantity)))
    const lines = el('div', { class: 'fb-lines' })
    const bonus = bonusText(item)
    const next = nextStepText(game, item)
    const scroll = scrollText(game, item)
    const use = supply(item.id)
    const reason = doubleClickWarning(item, character)
    if (use) {
      lines.append(el('strong', { class: reason ? 'loss' : 'gain' },
        `持有 ${quantity} ${unit(item.id)} · ${reason || '雙擊使用一' + unit(item.id)}`))
      if (use.kind === 'restore') lines.append(el('span', {}, use.hp ? '回復 HP ' + use.hp : '回復 MP ' + use.mp))
      if (use.kind === 'eat') lines.append(el('span', {}, '飽食度 +' + use.satiety))
    }
    const hint = buffItemHint(item.id)
    if (hint) lines.append(el('span', {}, hint))
    if (bonus) lines.append(el('span', { 'data-testid': 'item-bonuses' }, bonus))
    if (wear) {
      lines.classList.add('fb-wear')
      lines.append(el('span', { class: 'fb-wearing' }, wear.wearing))
      if (warning) lines.append(el('span', { class: 'loss' }, warning.detail))
      else if (wear.changes.length) {
        const full = wear.changes.map(({ key, before, after, diff }) =>
          el('span', { class: diff > 0 ? 'gain' : 'loss' }, `${statLabels[key]} ${before} → ${after} (${diff > 0 ? '+' : ''}${diff})`))
        lines.append(el('div', { class: 'fb-comparison' }, ...full))
      }
      if (!warning && !status.textContent) {
        const summary = el('div', { class: 'fb-deltas', 'data-testid': 'pack-deltas' }, wear.label)
        if (wear.changes.length) summary.append(...deltas(wear.changes, 2))
        else summary.append(wear.unchanged)
        status.append(summary)
      }
    }
    if (next) lines.append(el('span', { 'data-testid': 'item-next-step' }, next))
    if (scroll) lines.append(scroll)
    if (entry) lines.append(...itemTags(item, entry.remainingMs))
    if (entry?.learn) {
      const { status, name, minLevel } = entry.learn
      const requirement = minLevel === null ? name : name + '，最低 ' + minLevel + ' 級'
      lines.append(el('span', { 'data-testid': 'learn-status' }, learnStatusLabels[status] + '（' + requirement + '）'))
    }
    if (!lines.childElementCount && !lines.textContent) lines.append(`持有 ${quantity} 件`)
    preview.append(title, lines)

    const primary = (text: string, label: string, command: Command, success: string) => {
      const action = button(text, label, () => run(command, success))
      action.className = 'fb-primary'
      if (command.type === 'use-item' && reason && use?.kind !== 'restore') {
        action.disabled = true
        action.title = reason
      }
      if (command.type === 'equip' && warning) {
        action.disabled = true
        action.textContent = warning.label
        action.title = warning.detail
      }
      actions.append(action)
    }
    if (!item.bound && !item.quest) {
      const drop = button('丟棄', '丟棄' + name, () => confirmDialog(root, {
        label: '確認丟棄', text: `確定丟棄「${name}」？道具掉在地上一段時間後會消失。`,
        onConfirm: () => run({ type: 'drop', itemId: item.id, enhancement: item.enhancement }, '已丟棄 ' + name),
      }))
      drop.className = 'fb-drop'
      actions.append(drop)
    }
    if (wear) primary(wear.current ? '換上' : '穿上', '穿上' + name, { type: 'equip', itemId: item.id, slot: wear.slot, index: wear.index, enhancement: item.enhancement }, '已穿上 ' + name)
    if (item.kind === 'consumable') {
      actions.append(...hotbarAssign(game, { kind: 'item', itemId: item.id }, name, text => report(text, !text.startsWith('已'))))
      const select = actions.querySelector('select')
      if (select) {
        const existing=game.snapshot().hotbar
        const idx=existing.findIndex((entry,i)=>i>=hotbarPages.slotOf(0)&&i<=hotbarPages.slotOf(7)&&entry?.kind==='item'&&entry.item.id===item.id)
        const available=existing.findIndex((entry,i)=>i>=hotbarPages.slotOf(0)&&i<=hotbarPages.slotOf(7)&&!entry)
        Array.from(select.options).forEach((choice,i)=>{ choice.textContent=(i<8?'1':'2')+' · '+keyLabels()[i%8+4] })
        if (savedSlot) select.value=savedSlot
        else select.value=String(idx>=0?idx:available>=0?available:hotbarPages.slotOf(0))
      }
      primary('使用', '使用' + name, { type: 'use-item', itemId: item.id }, '已使用 ' + name)
    }
    if (focusAction) {
      const nextFocus = Array.from(actions.children).find(node => node.getAttribute('aria-label') === focusAction)
      if (nextFocus instanceof HTMLElement) nextFocus.focus({ preventScroll: true })
      else grid.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus({ preventScroll: true })
    }
    return warning
  }

  function choose(key: string) {
    equipped = undefined
    selected = key
    report('')
    shown = ''
    sync()
  }

  function showEquipped() {
    const item = cells.find(c => c.key === selected)?.item
    const slot = item && slotIdOf(item)
    if (equipped) callbacks?.open(equipped.slot, equipped.index)
    else if (target) callbacks?.open(target.slot, target.index)
    else if (preferred) callbacks?.open(preferred.slot, preferred.index)
    else if (slot) callbacks?.open(slot, defaultIndex(game.snapshot().inventory, slot))
    else callbacks?.open()
  }

  function makeTile({ item, quantity, key }: Cell, scroll?: ItemInfo) {
    const name = enhancedName(item)
    const slot = slotIdOf(item)
    const check = scroll && previewEnhance(game.enhancementRules, { itemId: item.id, enhancement: item.enhancement }, scroll.id)
    const tile = button('', name, () => {
      if (scroll && check) {
        if (enhance.pendingScroll()?.id !== scroll.id) return
        if (!check.ok) return report(rejectMessages[check.reason], true)
        enhance.pickPack(item)
        sync()
        return
      }
      if (preferred?.slot !== slot) preferred = undefined
      choose(key)
      if (slot) callbacks?.focus(slot, target?.index ?? preferred?.index ?? defaultIndex(game.snapshot().inventory, slot))
    })
    tile.className = 'fb-tile rarity-' + item.rarity
    tile.dataset.key = key
    tile.dataset.testid = 'pack-item'
    tile.append(artIcon(itemIcon(item.id)))
    if (quantity > 1) tile.append(el('b', {}, String(quantity)))
    if (item.enhancement) tile.append(el('small', {}, '+' + item.enhancement))
    if (check) {
      tile.dataset.enhance = check.ok ? (check.safe ? 'safe' : 'risk') : 'invalid'
      tile.title = name + '　' + (check.ok ? (check.safe ? '安全強化' : '失敗會毀損') : rejectMessages[check.reason])
      return tile
    }
    // 補位也會觸發 mouseenter，等游標實際移動才預覽下一件。
    tile.onmousemove = () => { if (anchor !== tile) peek(tile, key) }
    tile.onfocus = () => peek(tile, key)
    tile.onmouseleave = tile.onblur = () => { if (anchor === tile) dismiss() }
    tile.ondragend = dismiss
    if (item.kind === 'consumable') {
      tile.draggable = true
      tile.ondragstart = event => {
        dismiss()
        event.dataTransfer?.setData('application/x-ember-slot', JSON.stringify({ kind: 'item', itemId: item.id }))
      }
    }
    if (slot && callbacks) {
      tile.draggable = true
      tile.ondragstart = event => {
        peek(tile, key, true)
        event.dataTransfer?.setData('application/x-ember-gear', JSON.stringify({ itemId: item.id, enhancement: item.enhancement, slot }))
      }
    }
    if (slot || supply(item.id) || item.enhanceClass) tile.ondblclick = () => {
      if (selected !== key || !tile.isConnected) return
      const character = game.snapshot().character
      if (!character) return
      const reason = doubleClickWarning(item, character)
      if (reason) return report(reason, true)
      actions.querySelector<HTMLButtonElement>('.fb-primary')?.click()
    }
    return tile
  }

  let gridKey = ''
  function sync() {
    const { inventory, character } = game.snapshot()
    if (!character) return close()
    const full = [character.hp >= character.derived.hpMax, character.mp >= character.derived.mpMax, character.satiety >= character.satietyMax]
    const scroll = enhance.pendingScroll()
    const fingerprint = currentLayout() + JSON.stringify([scroll?.id, { ...inventory, pack: packKey(inventory.pack) }, character.level, character.derived, full])
    if (shown === fingerprint) return
    dismiss()
    status.querySelector('.fb-deltas')?.remove()
    shown = fingerprint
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
      return { key: `${base}-${occurrence}`, entry, item: entry.item, quantity: entry.quantity }
    })
    filter.hidden = !!target || !!scroll
    launcher.hidden = !callbacks || !!scroll
    clear.hidden = !target && !preferred
    cells = bag.filter(c => target ? slotIdOf(c.item) === target.slot : !filter.value || c.item.kind === filter.value)
    pack.textContent = target ? target.label + ' · ' + cells.length : '道具 ' + bag.length
    if (selected === '') selected = cells[0]?.key ?? ''
    else if (selected && !cells.some(c => c.key === selected)) selected = undefined
    const signature = JSON.stringify([scroll?.id, cells.map(c => [c.key, c.quantity])])
    // Keep the clicked node alive through both clicks, even as the preview changes.
    if (gridKey !== signature) {
      gridKey = signature
      // 鍵盤游標可離開目前預覽的道具。喝快捷藥水時保留原格，消失時不代選相鄰格。
      const focusedKey = grid.querySelector<HTMLButtonElement>('button:focus')?.dataset.key
      const scrollTop = grid.scrollTop
      grid.replaceChildren(...cells.map(cell => makeTile(cell, scroll)))
      for (let i = cells.length; i < 18; i++) {
        grid.append(el('span', { class: i < 12 ? 'fb-tile' : 'fb-tile fb-extra', 'aria-hidden': 'true' }))
      }
      grid.scrollTop = scrollTop
      if (focusedKey) {
        const focus = Array.from(grid.querySelectorAll('button')).find(b => b.dataset.key === focusedKey) ?? grid
        focus.focus({ preventScroll: true })
        dismiss()
      }
    }
    grid.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(!scroll && b.dataset.key === selected)))
    if (scroll?.enhanceClass) {
      details.hidden = false
      preview.replaceChildren(el('strong', {}, scroll.name), el('div', { class: 'fb-lines' }, scrollText(game, scroll) ?? ''))
      actions.replaceChildren(cancelPick)
      report('請點選背包中的' + enhanceClassLabels[scroll.enhanceClass] + '，紅框表示失敗會毀損')
      return
    }
    if (actions.contains(cancelPick)) report('')
    const warning = inspect(character, inventory)
    const item = cells.find(c => c.key === selected)?.item
    if (!status.textContent && item) {
      if (warning) report(warning.detail, true)
      else if (item.minLevel && item.minLevel > character.level) report(`等級不足　需要 Lv.${item.minLevel}（目前 Lv.${character.level}）`, true)
      else if (item.enhanceClass) report('雙擊卷軸，再點選要強化的裝備')
      else if (item.kind === 'consumable') report('可拖曳至快捷欄')
    }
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
    choose(retain ? selected ?? '' : '')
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
      choose(selected ?? '')
    }
  }

  return { openEnhance, toggle: () => panel.isConnected ? close() : showPack(), showEquipped, showPack, showFor, followGear }
}
