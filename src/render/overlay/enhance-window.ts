import { previewEnhance, type EnhancePreview } from '../../core/enhancement'
import type { EnhanceTarget } from '../../core/enhance'
import type { GameEvent } from '../../core/events'
import type { Game } from '../../core/game'
import { enhancedName, type ItemInfo } from '../../core/items'
import { describeEvent, type Message } from '../messages'
import { textColors } from '../theme'
import { confirmDialog } from './confirm-dialog'
import { button, el } from './dom'
import { percentText, scrollText, weaponPowerText } from './enhance-info'
import { itemName } from './item-parts'
import { rejectMessages } from './labels'
import { createLiveWindow, windowHeader } from './live-window'

export interface EnhanceWindow {
  /** 用這種卷軸開強化視窗；背包的「使用」或快捷欄被拒（需要選目標）時呼叫。 */
  open(scrollId: string): void
  pendingScroll(): ItemInfo | undefined
  pickPack(item: ItemInfo): void
  cancelPick(): void
  /** 場景讀到的每個核心事件；強化結果（enhanced）顯示在視窗的訊息行。 */
  onEvent(event: GameEvent): void
}

/** 視窗裡的一列：一種實例（背包裡同階的同名裝備合成一列）、它在哪、強化指令的目標與核心算的預覽。 */
interface Candidate {
  readonly key: string
  readonly item: ItemInfo
  readonly where: string
  readonly count: number
  readonly target: EnhanceTarget
  readonly preview: EnhancePreview
}

const packKey = (itemId: string, enhancement: number) => `pack:${itemId}:${enhancement}`

/** 這一階之後的名稱，例如「+2 → +3」；熾燃卷軸成功時加幾階不定，寫成範圍。 */
function nextLabel(preview: Extract<EnhancePreview, { ok: true }>): string {
  const gains = preview.gains.map(({ gain }) => gain)
  const low = preview.level + Math.min(...gains)
  const high = preview.level + Math.max(...gains)
  return low === high ? `+${low}` : `+${low}～+${high}`
}

/**
 * 強化視窗：列出這種卷軸能強化的所有裝備（身上與背包），每列「+N 名稱 → +N+1」、成功率與安全標記，到上限的灰顯並寫原因；
 * 選一件按「強化」，安全線內單擊生效，過線先彈確認（寫明成功率與失敗會毀損，取消不消耗）。成功率、安全與否與拒絕原因都取核心的
 * previewEnhance。結果顯示在視窗的訊息行；卷軸與目標依快照即時更新，卷軸用完視窗自己關閉。
 */
export function createEnhanceWindow(root: HTMLElement, game: Game): EnhanceWindow {
  let scrollId = ''
  let picking = false
  let selected: string | null = null
  let message: Message | null = null

  function scrollInfo(): { readonly scroll: ItemInfo; readonly quantity: number } | null {
    const entry = game.snapshot().inventory.pack.find(({ item }) => item.id === scrollId)
    return entry ? { scroll: entry.item, quantity: entry.quantity } : null
  }

  function candidates(): readonly Candidate[] {
    const { inventory } = game.snapshot()
    const slotName = (slotId: string) => game.equipmentSlots.find(slot => slot.id === slotId)?.name ?? slotId
    const previewOf = (item: ItemInfo) => previewEnhance(game.enhancementRules, { itemId: item.id, enhancement: item.enhancement }, scrollId)
    const worn = Object.entries(inventory.equipment).flatMap(([slot, cells]) =>
      cells.flatMap((item, index): Candidate[] =>
        item ? [{ key: `slot:${slot}:${index}`, item, where: `身上（${slotName(slot)}）`, count: 1, target: { kind: 'slot', slot, index }, preview: previewOf(item) }] : [],
      ),
    )
    const packed = new Map<string, Candidate>()
    for (const { item } of inventory.pack) {
      const key = packKey(item.id, item.enhancement)
      const found = packed.get(key)
      if (found) packed.set(key, { ...found, count: found.count + 1 })
      else packed.set(key, { key, item, where: '背包', count: 1, target: { kind: 'pack', itemId: item.id, enhancement: item.enhancement }, preview: previewOf(item) })
    }
    // 這種卷軸強化不了的（類別不符、不可強化、堆疊型道具）不列；到上限的留著灰顯。
    return [...worn, ...packed.values()].filter(({ preview }) => preview.ok || preview.reason === 'max-enhancement')
  }

  /** 目前選中的列：記住的那件還在而且能強化就用它，否則取第一個能強化的。 */
  function chosen(list: readonly Candidate[]): Candidate | undefined {
    return list.find(({ key, preview }) => key === selected && preview.ok) ?? list.find(({ preview }) => preview.ok)
  }

  function attempt(candidate: Candidate) {
    const { preview } = candidate
    if (!preview.ok) return
    picking = false
    const run = () => {
      const result = game.dispatch({ type: 'enhance', scrollId, target: candidate.target })
      if (!result.ok) message = { text: rejectMessages[result.reason], color: textColors.damageTaken }
    }
    if (preview.safe) return run()
    const power = weaponPowerText(game, candidate.item, preview)
    confirmDialog(root, {
      label: '確認強化',
      text: `${enhancedName(candidate.item)} → ${nextLabel(preview)}：成功率 ${percentText(preview.successRate)}，失敗會毀損（從${candidate.where}消失、卷軸照樣消耗）。${power ? `成功時${power}。` : ''}確定要強化嗎？`,
      onConfirm: run,
    })
  }

  function row(candidate: Candidate, isChosen: boolean): HTMLElement {
    const { item, where, count, preview } = candidate
    const select = button(isChosen ? '已選' : '選擇', `選擇${enhancedName(item)}`, () => {
      selected = candidate.key
    })
    select.disabled = !preview.ok || isChosen
    return el(
      'li',
      { 'data-testid': 'enhance-target', 'data-selected': String(isChosen), ...(preview.ok ? {} : { class: 'disabled' }) },
      itemName(item, count),
      ...(preview.ok
        ? [el('span', { class: 'next' }, `→ ${nextLabel(preview)}`), el('span', { class: preview.safe ? 'rate safe' : 'rate risky' }, `成功率 ${percentText(preview.successRate)}${preview.safe ? '（安全）' : ''}`)]
        : [el('span', { class: 'reason' }, rejectMessages[preview.reason])]),
      el('span', { class: 'where' }, where),
      select,
    )
  }

  function build(close: () => void): HTMLElement {
    const info = scrollInfo()
    if (!info) throw new Error('卷軸用完時不該重建視窗')
    const list = candidates()
    const current = chosen(list)
    const power = current && weaponPowerText(game, current.item, current.preview)
    const go = button('強化', '強化', () => current && attempt(current))
    go.disabled = !current
    return el(
      'section',
      { class: 'window enhance-window', role: 'dialog', 'aria-label': '強化' },
      windowHeader(`強化：${info.scroll.name}`, close),
      el('p', { class: 'scroll-info' }, scrollText(game, info.scroll) ?? ''),
      el('p', { class: 'scroll-count' }, '剩餘 ', el('span', { 'data-testid': 'enhance-scrolls' }, String(info.quantity)), ' 張', power ? el('strong', {}, `　成功時${power}`) : ''),
      el('p', { class: 'message', role: 'status', 'data-testid': 'enhance-message', ...(message ? { style: `color: ${message.color}` } : {}) }, message?.text ?? ''),
      el('ul', { class: 'items' }, ...(list.length > 0 ? list.map(candidate => row(candidate, candidate === current)) : [el('li', { class: 'empty' }, '（沒有可以強化的裝備）')])),
      el('div', { class: 'actions' }, go),
    )
  }

  const live = createLiveWindow(
    root,
    {
      key: () => {
        const info = scrollInfo()
        if (!info || !game.snapshot().character) return null
        const list = candidates()
        return JSON.stringify([info.quantity, list.map(({ key, item, count, preview }) => [key, item.enhancement, count, preview]), chosen(list)?.key, message])
      },
      build,
    },
    'left',
  )

  return {
    open(id) {
      scrollId = id
      picking = true
      selected = null
      message = null
      live.open()
    },
    pendingScroll() {
      return picking && live.isOpen() ? scrollInfo()?.scroll : undefined
    },
    cancelPick() {
      if (picking) live.close()
      picking = false
    },
    pickPack(item) {
      if (!picking || !live.isOpen()) return
      const candidate = candidates().find(c => c.key === packKey(item.id, item.enhancement))
      if (!candidate?.preview.ok) return
      selected = candidate.key
      attempt(candidate)
    },
    onEvent(event) {
      if (event.type !== 'enhanced') return
      message = describeEvent(event, () => '')
      // 成功的背包裝備換了階，選取跟著它走；毀損的就沒有了。
      selected = event.result === 'success' && event.place.kind === 'pack' && event.after !== null ? packKey(event.item.itemId, event.after) : null
    },
  }
}
