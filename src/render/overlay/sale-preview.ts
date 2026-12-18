import { checkUse } from '../../core/consumables'
import { selectableForms } from '../../core/forms'
import type { Game } from '../../core/game'
import type { PackEntrySnapshot } from '../../core/inventory'
import { growthRules } from '../../data/character'
import { items } from '../../data/items'
import { recipes } from '../../data/smith'
import { buffItemHint } from '../buff-text'
import { kindLabels, rarityLabels } from '../item-labels'
import { el } from './dom'
import { scrollText } from './enhance-info'
import { itemName } from './item-parts'
import { learnStatusLabels, rejectMessages } from './labels'
import { tradePreview } from './trade-preview'

function usage(game: Game, {item,learn}: PackEntrySnapshot) {
  const use = game.enhancementRules.items[item.id]?.use
  if (learn) return learnStatusLabels[learn.status] + ' · ' + learn.name +
    (learn.minLevel === null ? '' : ' · 最低 ' + learn.minLevel + ' 級')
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

export function showSalePreview(game: Game, pane: HTMLElement, row: PackEntrySnapshot, price: string) {
  const {item} = row
  pane.replaceChildren(itemName(item), el('div', {class:'sale-unit'}, price + ' · 單重 ' + item.weight))
  pane.scrollTop = 0
  if (item.kind === 'weapon' || item.kind === 'armor' || item.kind === 'ammo') {
    return tradePreview(game,game.snapshot(),item,pane).refresh
  }
  const detail = usage(game,row)
  pane.append(el('div', {}, [rarityLabels[item.rarity], kindLabels[item.kind],
    ...(item.minLevel ? ['最低 ' + item.minLevel + ' 級'] : [])].join(' · ')))
  if (detail) pane.append(el('div', {class:'sale-usage'}, detail))
}
