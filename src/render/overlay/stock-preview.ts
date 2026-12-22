import { checkUse } from '../../core/consumables'
import { selectableForms } from '../../core/forms'
import type { Game, Snapshot } from '../../core/game'
import type { ItemInfo } from '../../core/items'
import { growthRules } from '../../data/character'
import { items } from '../../data/items'
import { recipes } from '../../data/smith'
import { buffItemHint } from '../buff-text'
import { el } from './dom'
import { bonusText, scrollText } from './enhance-info'
import { learnStatusLabels, rejectMessages } from './labels'
import { stockPane, tradePreview } from './trade-preview'

/** 沒有數值加成的道具能做什麼；背包與商店共用同一句說明。 */
export function itemUsage(game: Game, item: ItemInfo) {
  const use = game.enhancementRules.items[item.id]?.use
  switch (use?.kind) {
    case 'restore': return use.hp ? '回復 HP ' + use.hp : '回復 MP ' + use.mp
    case 'eat': return '飽食度 +' + use.satiety
    case 'buff': return buffItemHint(item.id)
    case 'enhance': return scrollText(game,item)
    case 'transform': {
      const level = game.snapshot().character?.level ?? 0
      const choices = selectableForms(game.forms, game.formRules, use.tier, level)
      const current = Math.max(0, ...choices.map(form => form.tier ?? 0))
      const next = game.formRules.tierMinLevels[current]
      return ['卷軸上限 ' + use.tier + ' 階', current ? '目前最高 ' + current + ' 階' : '目前沒有可選形態',
        ...(current < use.tier && next !== undefined ? [(current + 1) + ' 階需 ' + next + ' 級'] : []),
        '持續 ' + use.durationMs/60000 + ' 分鐘'].join(' · ')
    }
    case 'return-to-settlement': return '返回據點'
    case 'open-teleport': return '開啟傳送清單'
    case 'reset-attributes': return '重新分配屬性點數'
    case 'grant-points': {
      const character = game.snapshot().character
      if (!character) return
      const reason = checkUse(item, use, character)
      return '已使用 ' + character.essenceUsed + ' / ' + character.essenceLimit + ' · ' +
        (reason ? rejectMessages[reason] : '可分配屬性點數 +' + growthRules.pointsPerEssence)
    }
  }
  const products = recipes.filter(recipe => recipe.materials.some(m => m.itemId === item.id))
  if (products.length) return '製作材料 · 可製作' +
    products.slice(0,3).map(recipe => items[recipe.itemId].name).join('、') +
    (products.length > 3 ? '等 ' + products.length + ' 種裝備' : '')
}

const skillTaught = (game: Game, snapshot: Snapshot, item: ItemInfo) => {
  const use = game.enhancementRules.items[item.id]?.use
  if (use?.kind !== 'learn-skill') return
  const skill = snapshot.classSkills.find(entry => entry.id === use.skillId)
  return {skill, text: skill
    ? learnStatusLabels[skill.status] + ' · 最低 ' + skill.minLevel + ' 級'
    : learnStatusLabels['class-not-allowed']}
}

/** 滑過商品格時的一行說明。 */
export const stockHint = (game: Game, snapshot: Snapshot, item: ItemInfo) =>
  bonusText(item) ?? skillTaught(game, snapshot, item)?.text ?? itemUsage(game, item)

/** 買入前就能核對效果。未持有的技能書也依目前職業的技能清單顯示學習限制。 */
export function stockPreview(game: Game, snapshot: Snapshot, item: ItemInfo) {
  if (item.kind === 'weapon' || item.kind === 'armor' || item.kind === 'ammo') {
    return tradePreview(game, snapshot, item)
  }
  const pane = stockPane()
  const taught = skillTaught(game, snapshot, item)
  if (taught) {
    const {skill, text} = taught
    pane.append(el('div', {class:skill?.status === 'learnable' ? 'quote-gain' : 'quote-loss'}, text))
    if (skill) pane.append(el('div', {}, skill.description))
  } else {
    const detail = itemUsage(game, item)
    if (detail) pane.append(el('div', {}, detail))
  }
  return {pane}
}
