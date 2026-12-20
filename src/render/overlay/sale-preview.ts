import { checkUse } from '../../core/consumables'
import { selectableForms } from '../../core/forms'
import type { Game, Snapshot } from '../../core/game'
import type { PackEntrySnapshot } from '../../core/inventory'
import type { ItemInfo } from '../../core/items'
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

function usage(game: Game, {item,learn}: Pick<PackEntrySnapshot, 'item' | 'learn'>) {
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

/** 買入前就能核對效果。未持有的技能書也依目前職業的技能清單顯示學習限制。 */
export function stockPreview(game: Game, snapshot: Snapshot, item: ItemInfo) {
  if (item.kind === 'weapon' || item.kind === 'armor' || item.kind === 'ammo') {
    return tradePreview(game, snapshot, item)
  }
  const pane = el('div', {class:'gear-preview', role:'region', 'aria-label':'商品說明', tabindex:'0', 'data-control':'preview'},
    itemName(item), el('div', {}, rarityLabels[item.rarity] + ' · ' + kindLabels[item.kind]))
  const use = game.enhancementRules.items[item.id]?.use
  if (use?.kind === 'learn-skill') {
    const skill = snapshot.classSkills.find(entry => entry.id === use.skillId)
    pane.append(el('div', {class:skill?.status === 'learnable' ? 'quote-gain' : 'quote-loss'}, skill
      ? learnStatusLabels[skill.status] + ' · 最低 ' + skill.minLevel + ' 級'
      : learnStatusLabels['class-not-allowed']))
    if (skill) pane.append(el('div', {}, skill.description))
  } else {
    const detail = usage(game, {item, learn:null})
    if (detail) pane.append(el('div', {class:'stock-usage'}, detail))
  }
  return {pane}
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
