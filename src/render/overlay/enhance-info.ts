import { effectiveBonuses, enhanceClassOf, previewEnhance, type EnhancePreview } from '../../core/enhancement'
import type { Game } from '../../core/game'
import type { ItemInfo } from '../../core/items'
import { bonusKeys, hearthRingHint } from '../../data/items'
import { el } from './dom'
import { bonusLabels, enhanceClassLabels } from './labels'

/** 成功率的百分比文字，例如 0.45 → 「45%」。 */
export const percentText = (rate: number) => `${Math.round(rate * 100)}%`

/** 從實際加成找出強化會改變的數值，熾燃卷軸依可能的階數逐一列出。 */
export function weaponPowerText(game: Game, item: ItemInfo, preview: EnhancePreview): string | null {
  if (item.kind !== 'weapon' || !preview.ok) return null
  const outcomes = preview.gains.map(({ gain }) => effectiveBonuses(game.enhancementRules, { itemId: item.id, enhancement: preview.level + gain }))
  const key = bonusKeys.find(key => outcomes.some(after => after[key] !== item.bonuses[key]))
  if (!key) return null
  return `${bonusLabels[key]} ${item.bonuses[key] ?? 0} → ${outcomes.map(after => after[key]).join('／')}`
}

/** 這件裝備下一階的強化預覽（用同類別的普通卷軸算，成功率與卷軸種類無關）；不能強化的道具回傳 null。 */
export function nextEnhancement(game: Game, item: ItemInfo): EnhancePreview | null {
  const rules = game.enhancementRules
  const enhanceClass = enhanceClassOf(rules, item.id)
  if (enhanceClass === null) return null
  const scrollId = Object.entries(rules.items).find(([, def]) => def.use?.kind === 'enhance' && def.use.enhanceClass === enhanceClass && def.use.blaze !== true)?.[0]
  return scrollId === undefined ? null : previewEnhance(rules, { itemId: item.id, enhancement: item.enhancement }, scrollId)
}

/** 下一階的一句話：「下一階 +3：成功率 45%」、安全線內標「安全」、到頂寫「已強化到上限」；不能強化回傳 null。 */
export function nextStepText(game: Game, item: ItemInfo): string | null {
  const preview = nextEnhancement(game, item)
  if (!preview) return null
  if (!preview.ok) return preview.reason === 'max-enhancement' ? '已強化到上限' : null
  return preview.safe ? `下一階 +${preview.nextLevel}：安全（必成功）` : `下一階 +${preview.nextLevel}：成功率 ${percentText(preview.successRate)}`
}

/** 裝備效果（已含強化階）：「武器攻擊 +5、防禦 +2」；沒有效果回傳 null。 */
export function bonusText(item: ItemInfo): string | null {
  if (item.id === 'hearth-ring') return hearthRingHint
  const parts = bonusKeys.flatMap(key => {
    const value = item.bonuses[key] ?? 0
    return value === 0 ? [] : [`${bonusLabels[key]} ${value > 0 ? '+' : ''}${value}`]
  })
  return parts.length > 0 ? parts.join('、') : null
}

/** 強化卷軸的說明：可強化的類別、安全線，熾燃卷軸另寫成功時加幾階；不是強化卷軸回傳 null。 */
export function scrollText(game: Game, item: ItemInfo): string | null {
  if (item.enhanceClass === undefined) return null
  const rules = game.enhancementRules
  const { enhancement } = rules
  const overrides = Object.entries(rules.items).flatMap(([id, def]) => (def.safeLevel !== undefined && enhanceClassOf(rules, id) === item.enhanceClass ? [`${def.name} +${def.safeLevel}`] : []))
  const overrideText = overrides.length > 0 ? `（個別裝備另有安全線：${overrides.join('、')}）` : ''
  const base = `可強化${enhanceClassLabels[item.enhanceClass]}：安全線 +${enhancement.classes[item.enhanceClass].safeLevel}${overrideText}，過線失敗會毀損`
  return item.blaze === true ? `${base}；熾燃：成功時一次加 1 到 ${enhancement.blazeWeights.length} 階` : base
}

/** 道具旁的說明行（背包清單與裝備欄共用）：有效加成、下一階成功率，強化卷軸另有卷軸說明；沒有的就不列。 */
export function itemDetails(game: Game, item: ItemInfo): HTMLElement[] {
  const bonuses = bonusText(item)
  const lines: readonly (readonly [string, string | null])[] = [
    ['item-bonuses', item.id === 'hearth-ring' ? bonuses : bonuses && `加成：${bonuses}`],
    ['item-next-step', nextStepText(game, item)],
    ['scroll-info', scrollText(game, item)],
  ]
  return lines.flatMap(([testId, text]) => (text === null ? [] : [el('span', { class: 'detail', 'data-testid': testId }, text)]))
}
