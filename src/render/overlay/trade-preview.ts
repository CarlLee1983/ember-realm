import type { DerivedStats } from '../../core/character'
import { usableBy } from '../../core/equipment'
import type { Game, Snapshot } from '../../core/game'
import { enhancedName, type ItemInfo } from '../../core/items'
import { weaponSlotId } from '../../data/equipment'
import { rarityLabels } from '../item-labels'
import { el } from './dom'
import { bonusText, nextStepText } from './enhance-info'
import { itemName } from './item-parts'
import { armorMaterialLabels, statLabels, statusLabels } from './labels'
import { statChanges } from './stat-preview'
import './trade-preview.css'

export type RefreshComparison = (now: Snapshot) => void

export function appendComparison(game: Game, snapshot: Snapshot, item: ItemInfo, pane: HTMLElement, fromPack = false): RefreshComparison | undefined {
  const quote = game.previewEquipment(item.id)
  if (!quote || !snapshot.character) return
  const {slot, index, current, reason} = quote
  // 商品報價只試穿未強化的版本，賣出時必須取同一強化階的背包試穿結果。
  const packStats = (now: Snapshot) => now.inventory.pack.find(entry =>
    entry.item.id === item.id && entry.item.enhancement === item.enhancement)?.statsIfEquipped
  const stats = fromPack ? packStats(snapshot) : quote.stats
  const def = game.equipmentSlots.find(cell => cell.id === slot)
  const label = (def?.name ?? slot) + (def && def.capacity > 1 ? ' ' + (index + 1) : '')
  pane.append(el('div', {'data-testid':'shop-current'}, '現用' + label + ' · ' + (current ? enhancedName(current) : '空欄')))
  if (reason) {
    const why = reason === 'class-not-allowed' ? '本職不適用'
      : reason === 'level-too-low' ? '等級不足，需 ' + item.minLevel + ' 級'
      : slot === weaponSlotId ? '先卸下盾牌' : '先卸下雙手武器'
    pane.append(el('div', {'data-testid':'shop-requirement', class:'quote-loss'}, why))
    return
  }
  if (!fromPack && !stats) return
  const summary = el('div', {'data-testid':'shop-changes'})
  pane.append(summary)
  let previous = ''
  function draw(before: DerivedStats, after: DerivedStats) {
    const changes = statChanges(before, after)
    const key = JSON.stringify(changes)
    if (key === previous) return
    previous = key
    const top = pane.scrollTop
    summary.replaceChildren(...changes.map(({key,before,after,diff}) =>
      el('span', {'data-stat':key, class:diff > 0 ? 'quote-gain' : 'quote-loss'},
        statLabels[key] + ' ' + before + ' → ' + after + ' (' + (diff > 0 ? '+' : '') + diff + ')')))
    if (!changes.length) summary.append(item.id === 'hearth-ring' ? '換裝後屬性數值不變' : '換裝後能力不變')
    pane.scrollTop = top
  }
  if (stats) draw(snapshot.character.derived, stats)
  if (fromPack) return now => {
    const candidate = packStats(now)
    if (now.character && candidate) draw(now.character.derived, candidate)
    else if (previous) {
      previous = ''
      summary.replaceChildren()
    }
  }
  // 候選裝備可能改變低血量被動的門檻，即使角色目前顯示的能力沒變。
  let hp = snapshot.character.hp
  let derived = JSON.stringify(snapshot.character.derived)
  return ({character}) => {
    if (!character) return
    const next = JSON.stringify(character.derived)
    if (hp === character.hp && derived === next) return
    hp = character.hp
    derived = next
    const candidate = game.previewEquipment(item.id)
    if (candidate?.stats) draw(character.derived, candidate.stats)
  }
}

export function tradePreview(game: Game, snapshot: Snapshot, item: ItemInfo, salePane?: HTMLElement) {
  const pane = salePane ?? el('div', {class:'gear-preview', role:'region', 'aria-label':'商品說明', tabindex:'0', 'data-control':'preview'}, itemName(item))
  const bonus = el('div', {'data-testid':'shop-bonuses'})
  if (item.ammo) {
    const {damage, stackLimit, onHit} = item.ammo
    bonus.append('箭矢 · 命中追加傷害 +' + damage)
    pane.append(bonus, el('div', {'data-testid':'shop-specs'}, '每疊上限 ' + stackLimit + ' 支'))
    if (onHit) pane.append(el('div', {}, '命中時有機會附加' + statusLabels[onHit.status] + ' ' + onHit.durationMs / 1000 + ' 秒'))
    const loaded = snapshot.inventory.ammo
    pane.append(el('div', {'data-testid':'shop-current'}, '現用彈藥 · ' + (loaded ? loaded.item.name + ' ×' + loaded.quantity : '空欄')))
    return {pane}
  }
  bonus.append(bonusText(item) ?? '無額外加成')
  pane.append(bonus)
  const refresh = appendComparison(game, snapshot, item, pane, !!salePane)
  const weapon = item.weaponType && game.weaponTypes[item.weaponType]
  const specs = [rarityLabels[item.rarity]]
  if (weapon) {
    const grip = weapon.grip === 'two-handed' ? '雙手' : '單手'
    specs.push(weapon.name.includes(grip) ? weapon.name : weapon.name + '（' + grip + '）',
      '射程 ' + (item.range ?? weapon.range) + ' 格', '間隔 ' + (item.intervalMs ?? weapon.intervalMs) / 1000 + ' 秒')
    if (weapon.ammo) specs.push('需箭矢')
  } else if (item.armorMaterial) specs.push(armorMaterialLabels[item.armorMaterial] + '甲')
  const eligible = Object.entries(game.classes).filter(([classId,classDef]) =>
    usableBy(item, {classId,classDef,level:snapshot.character?.level ?? 1}))
  const who = eligible.length === Object.keys(game.classes).length ? '全職業' : eligible.map(([,def]) => def.name).join('、')
  pane.append(el('div', {'data-testid':'shop-specs'}, specs.join(' · ')),
    el('div', {}, '穿戴 ' + (item.minLevel ?? 1) + ' 級 · ' + who))
  const step = nextStepText(game,item)
  if (step) pane.append(el('div', {'data-testid':'shop-enhance'}, step))
  return {pane, refresh}
}
