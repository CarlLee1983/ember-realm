import { gripConflict, usableBy } from '../../core/equipment'
import type { Game, Snapshot } from '../../core/game'
import { itemInfo } from '../../core/items'
import { countMaterial, previewCraft } from '../../core/smith'
import { coastGear } from '../../data/coast-gear'
import { offhandSlotId, weaponSlotId } from '../../data/equipment'
import { items } from '../../data/items'
import { recipes } from '../../data/smith'
import { button, el } from './dom'
import { itemName } from './item-parts'
import { materialSources } from '../../smith-sources'
import { appendComparison } from './trade-preview'
import { bonusText } from './enhance-info'
import { rarityLabels } from '../item-labels'
import { armorMaterialLabels, rejectMessages } from './labels'
import './smith-window.css'

export function createSmithWindow() {
  let category = '全部'
  let series: '燼紋' | '海岸' | null = null
  let listTop = 0
  let detailTop = 0
  let own = false
  let ready = false
  let selected = ''
  let notice = ''
  let lastCraft = -Infinity

  function show(panel: HTMLElement, game: Game, now: Snapshot & {npc:{id:string}}, focus: string,
    current: () => boolean, redraw: (control: string) => void) {
    const { character, inventory, trackedRecipeId } = now
    const tools = el('div', { class:'smith-tools' })
    function filter(label: string, pressed: boolean, change: () => void) {
      const toggle = button(label, label, () => {
        change()
        listTop = detailTop = 0
        notice = ''
        redraw(label)
      })
      toggle.dataset.control = label
      toggle.setAttribute('aria-pressed', String(pressed))
      tools.append(toggle)
    }
    for (const label of ['全部','武器','防具']) filter(label, category === label, () => { category = label })
    for (const label of ['燼紋','海岸'] as const) filter(label, series === label, () => {
      series = series === label ? null : label
    })
    filter('本職適用', own, () => { own = !own })
    filter('可製作', ready, () => { ready = !ready })
    const rows = recipes.flatMap(recipe => {
      if (series === '燼紋' && !recipe.id.startsWith('brand-')) return []
      if (series === '海岸' && !Object.hasOwn(coastGear, recipe.itemId)) return []
      const item = itemInfo(items, recipe.itemId)!
      if (category !== '全部' && item.kind !== (category === '武器' ? 'weapon' : 'armor')) return []
      const classes = Object.entries(game.classes).filter(([classId, classDef]) =>
        usableBy(item, {classId, classDef, level:character?.level ?? 1}))
      const fits = classes.some(([id]) => id === character?.classId)
      if (own && !fits) return []
      const preview = previewCraft(inventory, recipe.id)
      if (ready && !preview.ok) return []
      return [{recipe, item, preview, classes, fits}]
    })
    const row = rows.find(r => r.recipe.id === (selected || trackedRecipeId)) ?? rows[0]
    if (row && row.recipe.id !== selected) {
      selected = row.recipe.id
      detailTop = 0
    }
    const body = el('div', {class:'smith-body'})
    const list = el('div', {class:'smith-list', role:'group', 'aria-label':'製作配方'})
    list.addEventListener('scroll', () => { if (list.isConnected) listTop = list.scrollTop })
    panel.append(tools, body)
    body.append(list)
    for (const entry of rows) {
      const {recipe, item, preview} = entry
      const control = 'recipe-' + recipe.id
      const choice = button('', '選擇' + item.name, () => {
        selected = recipe.id
        detailTop = 0
        notice = ''
        redraw(control)
      })
      choice.tabIndex = entry === row ? 0 : -1
      choice.dataset.control = control
      choice.dataset.recipe = recipe.id
      choice.setAttribute('aria-pressed', String(entry === row))
      choice.onkeydown = event => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
        event.preventDefault()
        event.stopPropagation()
        const target = event.key === 'ArrowUp' ? choice.previousElementSibling : choice.nextElementSibling
        if (target instanceof HTMLButtonElement) target.click()
      }
      choice.append(itemName(item), el('span', {class:preview.ok ? 'smith-good' : ''},
        (trackedRecipeId === recipe.id ? '追蹤中' : preview.ok ? '可製作' : (item.minLevel ?? 1) + ' 級')))
      list.append(choice)
    }
    queueMicrotask(() => {
      if (!panel.isConnected) return
      list.scrollTop = listTop
      const active = list.querySelector('[aria-pressed=true]')
      if (active) {
        const reveal = () => active.scrollIntoView({block:'nearest'})
        if (focus.startsWith('recipe-') || focus === 'craft' || !listTop) reveal()
        // Opening the bag can change the list height and row wrapping without a snapshot change.
        let width = list.clientWidth
        let height = list.clientHeight
        const observer = new ResizeObserver(() => {
          if (!list.isConnected) return observer.disconnect()
          if (width === list.clientWidth && height === list.clientHeight) return
          width = list.clientWidth
          height = list.clientHeight
          reveal()
        })
        observer.observe(list)
      }
      if (!focus || panel.parentElement?.querySelector('.confirm-scrim')) return
      const target = panel.querySelector<HTMLElement>('[data-control="' + CSS.escape(focus) + '"]:enabled')
      const fallback = list.querySelector<HTMLElement>('[aria-pressed=true]') ?? tools.querySelector('button')
      const control = target ?? fallback
      control?.focus({preventScroll:true})
    })
    const status = el('span', {role:'status', class:'smith-good'}, notice)
    if (!row) {
      body.replaceChildren(el('div', {class:'smith-empty'}, status, '沒有符合的配方，請調整篩選條件。'))
      return
    }
    const {recipe, item, preview, classes, fits} = row
    const detail = el('div', {class:'smith-detail', tabindex:'0', 'data-control':'detail'}, itemName(item))
    detail.addEventListener('scroll', () => { if (detail.isConnected) detailTop = detail.scrollTop })
    queueMicrotask(() => { if (detail.isConnected) detail.scrollTop = detailTop })
    body.append(detail)
    const weapon = item.weaponType && game.weaponTypes[item.weaponType]
    const type = weapon ? weapon.name + ' · ' + (item.range ?? weapon.range) + ' 格 · ' + (item.intervalMs ?? weapon.intervalMs) / 1000 + ' 秒'
      : (item.armorMaterial ? armorMaterialLabels[item.armorMaterial] + '甲 · ' : '') + (game.equipmentSlots.find(slot => slot.id === item.slot)?.name ?? '防具')
    const level = item.minLevel ?? 1
    const hands = inventory.equipment
    const conflict = gripConflict(item, hands[weaponSlotId]?.[0] ?? null, !!hands[offhandSlotId]?.[0], game.weaponTypes)
    const permission = !fits ? '本職不適用' : level > (character?.level ?? 0) ? '等級不足'
      : !conflict ? '可穿戴' : item.slot === weaponSlotId ? '先卸下盾牌' : '先卸下雙手武器'
    const eligible = classes.length === Object.keys(game.classes).length ? '全職業' : classes.map(([,def]) => def.name).join('、')
    detail.append(
      el('div', {class:'smith-type'}, (item.id.startsWith('brand-') ? '工坊限定' : rarityLabels[item.rarity]) + ' · ' + type + ' · 重 ' + item.weight),
      el('div', {class:'smith-bonus'}, bonusText(item) ?? ''),
      el('div', {}, '穿戴 ' + level + ' 級 · ' + eligible + '　', el('strong', {class:permission === '可穿戴' ? 'smith-good' : 'smith-lack'}, permission)),
    )
    const refresh = permission === '可穿戴' ? appendComparison(game, now, item, detail) : undefined
    const alternatives = el('div', {class:'smith-alternatives'})
    for (const {itemId, quantity} of recipe.materials) {
      const count = countMaterial(inventory.pack, itemId)
      const lack = quantity - count
      const ingredient = itemInfo(items, itemId)!
      const material = el('div', {class:'smith-material', 'data-material':itemId},
        el('div', {}, itemName(ingredient), el('strong', {class:lack > 0 ? 'smith-lack' : 'smith-good'},
          count + ' / ' + quantity + (lack > 0 ? '　缺 ' + lack : '　已齊'))))
      const sources = materialSources(itemId).map(source => source.mapName + ' · ' + source.name)
      if (sources.length) material.append(el('div', {class:'smith-source'}, sources[0]))
      if (sources.length > 1) alternatives.append(el('details', {}, el('summary', {}, ingredient.name + ' · 其他獵場 ' + (sources.length - 1) + ' 處'),
        ...sources.slice(1).map(source => el('div', {}, source))))
      detail.append(material)
    }
    detail.append(alternatives)
    const tracking = trackedRecipeId === recipe.id
    const label = tracking ? '取消追蹤' : '追蹤配方'
    const track = button(label, label, () => {
      if (!current() || track.disabled) return
      track.disabled = true
      const result = game.dispatch({type:'track-recipe',recipeId:tracking ? null : recipe.id})
      notice = result.ok ? (tracking ? '已取消追蹤' : '已追蹤 ' + item.name) : rejectMessages[result.reason]
      redraw('smith-track')
    })
    track.dataset.control = 'smith-track'
    track.setAttribute('aria-pressed', String(tracking))
    const craft = button('製作一件', '製作' + item.name, () => {
      // The next frame may select a different recipe if 可製作 is active.
      if (!current() || craft.disabled || performance.now() - lastCraft < 400) return
      craft.disabled = true
      const result = game.dispatch({type:'craft',npcId:now.npc.id,recipeId:recipe.id})
      if (result.ok) lastCraft = performance.now()
      notice = result.ok ? '已製作 ' + item.name + ' ×1' : rejectMessages[result.reason]
      redraw('recipe-' + recipe.id)
    })
    craft.disabled = !preview.ok
    craft.className = 'trade-submit'
    craft.dataset.control = 'smith-craft'
    const short = recipe.fee - inventory.gold
    const cost = '工錢 ' + recipe.fee + ' 金幣' + (short > 0 ? '（缺 ' + short + '）' : '')
    const reason = preview.ok ? '製作後負重 ' + preview.weight : rejectMessages[preview.reason]
    panel.append(el('div', {class:'smith-summary'}, el('strong', {class:short > 0 ? 'smith-lack' : ''}, cost),
      el('span', {class:preview.ok ? 'smith-good' : 'smith-lack'}, reason)),
      el('div', {class:'smith-actions'}, status, track, craft))
    return refresh
  }
  return {show}
}
