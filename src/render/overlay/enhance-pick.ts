import type { EnhanceTarget } from '../../core/enhance'
import { previewEnhance, type EnhancePreview } from '../../core/enhancement'
import type { Game } from '../../core/game'
import { enhancedName, type ItemInfo } from '../../core/items'
import { artUrl, itemIcon } from '../art'
import { confirmDialog } from './confirm-dialog'
import { percentText, weaponPowerText } from './enhance-info'
import { rejectMessages } from './labels'

export interface EnhancePick {
  /** 拿起卷軸：背包的「使用」或快捷欄被拒（需要選目標）時呼叫，接著點一件裝備就用掉一張。 */
  start(scrollId: string): void
  /** 目前拿著的卷軸；沒有在選目標時是 undefined。 */
  pending(): ItemInfo | undefined
  preview(item: ItemInfo): EnhancePreview | undefined
  /** 強化點到的這件。不能強化時只回報原因，卷軸仍拿在手上。 */
  attempt(item: ItemInfo, target: EnhanceTarget, report: (text: string) => void): void
  cancel(): void
}

/** 這一階之後的階數，例如「+3」；熾燃卷軸成功時加幾階不定，寫成範圍。 */
function nextLabel({ level, gains }: Extract<EnhancePreview, { ok: true }>) {
  const levels = gains.map(({ gain }) => level + gain)
  const low = Math.min(...levels)
  const high = Math.max(...levels)
  return low === high ? '+' + low : `+${low}～+${high}`
}

/** 提示框用的一句話，成功率與拒絕原因都取核心的 previewEnhance。 */
export function enhanceHint(preview: EnhancePreview) {
  return preview.ok
    ? `強化到 ${nextLabel(preview)}　成功率 ${percentText(preview.successRate)}${preview.safe ? '（安全）' : '，失敗會毀損'}`
    : rejectMessages[preview.reason]
}

/** 給格子標色：安全、過線會毀損、不能強化。 */
export const enhanceMark = (preview: EnhancePreview) => preview.ok ? (preview.safe ? 'safe' : 'risk') : 'invalid'

/** 強化卷軸的「點選目標」狀態，背包與裝備視窗共用。一次只用一張，安全線內點了就生效，過線先確認。 */
export function createEnhancePick(root: HTMLElement, game: Game): EnhancePick {
  let scrollId: string | undefined

  function pending() {
    if (scrollId === undefined) return
    const scroll = game.snapshot().inventory.pack.find(({ item }) => item.id === scrollId)?.item
    if (!scroll) cancel()
    return scroll
  }

  function preview(item: ItemInfo) {
    return scrollId === undefined ? undefined
      : previewEnhance(game.enhancementRules, { itemId: item.id, enhancement: item.enhancement }, scrollId)
  }

  function cancel() {
    scrollId = undefined
    document.body.classList.remove('picking-enhance')
    window.removeEventListener('keydown', onKey, { capture: true })
  }

  function onKey(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    event.stopImmediatePropagation()
    cancel()
  }

  return {
    start(id) {
      cancel()
      scrollId = id
      const icon = new URL(artUrl(itemIcon(id)), document.baseURI).href
      document.body.style.setProperty('--enhance-cursor', `url("${icon}") 8 8, pointer`)
      document.body.classList.add('picking-enhance')
      window.addEventListener('keydown', onKey, { capture: true })
    },
    pending,
    preview,
    cancel,
    attempt(item, target, report) {
      const used = scrollId
      const quote = preview(item)
      if (used === undefined || !quote) return
      if (!quote.ok) return report(rejectMessages[quote.reason])
      cancel()
      const run = () => {
        const result = game.dispatch({ type: 'enhance', scrollId: used, target })
        if (!result.ok) report(rejectMessages[result.reason])
      }
      if (quote.safe) return run()
      const power = weaponPowerText(game, item, quote)
      const place = target.kind === 'slot' ? '身上' : '背包'
      confirmDialog(root, {
        label: '確認強化',
        text: `${enhancedName(item)} → ${nextLabel(quote)}：成功率 ${percentText(quote.successRate)}，失敗會毀損（從${place}消失、卷軸照樣消耗）。${power ? `成功時${power}。` : ''}確定要強化嗎？`,
        onConfirm: run,
      })
    },
  }
}
