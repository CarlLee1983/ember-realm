import { currentLayout, keyLabels } from '../classic-keys'
import './forge-book.css'
import { classArtId } from '../../data/appearance'
import { showCharacterArt } from './forge-figure'
import { growthRules, type Attributes } from '../../core/character'
import type { Game, Snapshot } from '../../core/game'
import { hotbarPageSize } from '../../core/hotbar'
import type { ClassSkillSnapshot } from '../../core/learning'
import { hotbarPages } from '../hotbar-page'
import { loadLabels, loadSummary, satietyHint } from '../item-labels'
import { reputationColors, textColors } from '../theme'
import { createAllocator, type Allocator } from './allocator'
import { button, el } from './dom'
import { expText } from './exp-text'
import { hotbarAssign } from './hotbar-assign'
import { skillName } from './item-parts'
import { learnStatusLabels, rejectMessages, reputationLabels, skillSourceLabels } from './labels'
import { createStatList } from './stat-preview'
import { claimSlot, type SlotName } from './window-slots'

function book(root: HTMLElement, game: Game, side: SlotName, title: string, refresh: (state: Snapshot, opening: boolean) => void) {
  const kind = side === 'right' ? 'character' : 'skill'
  const panel = el('section', { class: 'window forge-book ' + kind + '-window slot-' + side, role: 'dialog', 'aria-label': title, tabindex: '-1' },
    el('header', {}, el('h2', {}, title), button('', '關閉', close)))
  let frame = 0
  let previous: Element | null = null
  function close() {
    cancelAnimationFrame(frame)
    if (panel.contains(document.activeElement) && previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    panel.remove()
  }
  function sync(opening = false) {
    const state = game.snapshot()
    if (!state.character) return close()
    refresh(state, opening)
    frame = requestAnimationFrame(() => sync())
  }
  function toggle() {
    if (panel.isConnected) return close()
    claimSlot(root, side, close)
    previous = document.activeElement
    root.append(panel)
    sync(true)
    panel.focus({ preventScroll: true })
  }
  return { panel, toggle }
}

function tabs(names: string[], change: (index: number) => void) {
  const buttons = names.map((name, i) => button(name, name, () => select(i)))
  function select(index: number) {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(index === i)))
    change(index)
  }
  const bar = el('div', { class: 'book-tabs' }, ...buttons)
  bar.onkeydown = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    event.stopPropagation()
    const index = (buttons.indexOf(event.target as HTMLButtonElement) + (event.key === 'ArrowLeft' ? -1 : 1) + buttons.length) % buttons.length
    buttons[index].focus()
    select(index)
  }
  return { bar, buttons, select }
}

function write(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text
}

export function createForgeCharacter(root: HTMLElement, game: Game, showEquipped: () => void) {
  const { panel, toggle } = book(root, game, 'right', '角色資訊', refresh)
  const cell = (id: string) => el('span', { 'data-testid': 'info-' + id })
  const name = cell('name'), job = cell('class'), level = cell('level')
  const hp = cell('hp'), mp = cell('mp')
  const portrait = el('img', { class:'icon', alt:'' })
  const banner = el('div', { class: 'book-banner' }, portrait,
    el('div', {}, el('strong', {}, name), job, '  Lv. ', level),
    el('div', { class: 'book-vitals' }, el('div', {}, 'HP ', hp), el('div', {}, 'MP ', mp)))
  const summary = el('dl', { class: 'book-summary' })
  function row(label: string, id: string) {
    const value = cell(id)
    summary.append(el('dt', {}, label), el('dd', {}, value))
    return value
  }
  const exp = row('經驗值', 'exp'), rep = row('聲望', 'reputation'), load = row('負重', 'load')
  const hunger = row('飽食度', 'satiety'), party = row('同伴名額', 'companion-slots')
  const essence = row('餘燼精華已用', 'essence'), form = row('形態', 'form')
  const stats = createStatList('current-')
  const attrs = el('div')
  const pages = [summary, stats.element, attrs]
  const body = el('div', { class: 'book-body' })
  const status = el('span', { role: 'status' })
  const confirm = button('確認分配', '確認分配', () => {
    const points = Object.fromEntries(Object.entries(allocator.points()).filter(([, value]) => value > 0))
    const result = game.dispatch({ type: 'allocate-points', points })
    if (result.ok) {
      shape = ''
      refresh(game.snapshot(), false)
      status.textContent = '已分配點數'
    } else status.textContent = rejectMessages[result.reason]
  })
  const gear = button('查看裝備', '查看裝備', showEquipped)
  let allocator: Allocator
  let shape = '', derived = '', page = 0, budget = 0
  const menu = tabs(['概況', '戰鬥數值', '屬性'], index => {
    page = index
    body.replaceChildren(pages[page])
    body.scrollTop = 0
    status.textContent = ''
    actions()
  })
  function actions() {
    confirm.hidden = page !== 2 || !budget
    gear.hidden = !confirm.hidden
    confirm.disabled = allocator.remaining() === budget
  }
  function rebuild(state: NonNullable<Snapshot['character']>, initial?: Attributes) {
    budget = state.unspentPoints
    menu.buttons[2].textContent = budget ? '配點 (' + budget + ')' : '屬性'
    menu.buttons[2].setAttribute('aria-label', budget ? '配點' : '屬性')
    allocator = createAllocator({
      base: state.attributes, level: state.level, classDef: game.classes[state.classId], budget,
      capOf: () => growthRules.attributeHardCap, editable: budget > 0, remainingLabel: '未分配點數', initial,
      onChange: () => { status.textContent = ''; actions() },
    })
    attrs.replaceChildren(allocator.element)
    const preview = allocator.element.querySelector('.stats')!
    if (budget) preview.before(el('p', {}, '配點後的基礎數值（不含裝備）'))
    else preview.remove()
    actions()
  }
  function refresh({ character: c, inventory, companionSlots, form: active, casualMode }: Snapshot, opening: boolean) {
    if (!c) return
    const key = JSON.stringify([c.level, c.unspentPoints, c.attributes, c.classId])
    if (opening || key !== shape) {
      rebuild(c, !opening && shape ? allocator.points() : undefined)
      shape = key
      if (opening) menu.select(0)
    }
    const current = JSON.stringify(c.derived)
    if (current !== derived) {
      derived = current
      stats.update(c.derived)
    }
    write(name, c.name)
    const art = classArtId(c.classId, c.gender)
    if (portrait.dataset.job !== art) {
      portrait.dataset.job = art
      showCharacterArt(portrait, 'illustrations/portraits/' + art)
    }
    write(job, c.className)
    write(level, String(c.level))
    write(hp, c.hp + ' / ' + c.derived.hpMax)
    write(mp, c.mp + ' / ' + c.derived.mpMax)
    const progress = expText(c)
    write(exp, [progress.value, progress.ratio].filter(Boolean).join('　'))
    write(rep, c.reputation + '（' + reputationLabels[c.reputationTier] + '）')
    rep.style.color = reputationColors[c.reputationTier]
    write(load, loadSummary(inventory.weight, inventory.capacity) + ' ' + loadLabels[inventory.load])
    write(hunger, Math.floor(c.satiety * 100 / c.satietyMax) + '%')
    const hint = satietyHint(c.satiety, casualMode)
    if (hunger.title !== hint) hunger.title = hint
    hunger.style.color = c.satietyLow ? textColors.levelUp : ''
    write(party, companionSlots.used + ' / ' + companionSlots.total)
    write(essence, c.essenceUsed + ' / ' + c.essenceLimit)
    write(form, active ? active.name + '（剩 ' + Math.ceil(active.remainingMs / 60000) + ' 分鐘）' : '原形')
  }
  panel.append(banner, menu.bar, body, el('div', { class: 'book-actions' }, status, gear, confirm))
  return { toggle }
}

const learned = (skill: ClassSkillSnapshot) => skill.status === 'already-learned'

export function createForgeSkills(root: HTMLElement, game: Game) {
  const { panel, toggle } = book(root, game, 'left', '技能', refresh)
  const list = el('div', { class: 'book-list' })
  const detail = el('div', { class: 'book-detail' })
  const actions = el('div', { class: 'book-actions' })
  const status = el('div', { class: 'book-note', role: 'status' })
  let shown = '', page = 0, selected = ''
  let groups: ClassSkillSnapshot[][] = []
  const names = ['已學', '未學', '被動']
  const menu = tabs(names, index => {
    page = index
    selected = ''
    list.scrollTop = 0
    draw()
  })
  panel.append(menu.bar, list, detail, actions, status)
  panel.addEventListener('keydown', event => {
    if (event.target !== panel && !menu.bar.contains(event.target as Node)) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      list.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus()
    }
  })
  function updateSlots(select: HTMLSelectElement, slots: Snapshot['hotbar']) {
    Array.from(select.options).forEach((option, i) => {
      const slot = slots[i]
      const name = slot?.kind === 'skill' ? slot.skill.name : slot?.item.name ?? '空'
      write(option, (Math.floor(i / hotbarPageSize) + 1) + ' 頁 ' + keyLabels()[i % hotbarPageSize + 4] + '　' + name)
    })
  }
  function preview(skill: ClassSkillSnapshot) {
    const { id, name, passive, description, mpCost, cooldownMs, minLevel, sources } = skill
    selected = id
    for (const row of Array.from(list.children)) row.setAttribute('aria-pressed', String(row.getAttribute('data-id') === id))
    detail.replaceChildren(el('div', { class: 'book-title' }, skillName(id, name),
      el('span', {}, passive ? '被動・常駐' : 'MP ' + mpCost + '　冷卻 ' + cooldownMs / 1000 + ' 秒')), el('p', {}, description))
    const weapons = skill.requiresWeapon.map(key => game.weaponTypes[key]?.name ?? key)
    if (weapons.length) detail.append(el('div', { 'data-testid': 'skill-weapon' }, '限定武器　' + weapons.join('、')))
    const reasons = [skill.weaponMismatch && '手上的武器不符', skill.formBlocked && '形態封鎖中，解除後才能使用'].filter(Boolean)
    if (reasons.length) detail.append(el('div', { class: 'book-warning', 'data-testid': 'skill-reason' }, reasons.join('，')))
    const source = skill.starter ? '起手技能' : '技能書　' + (sources.map(s => skillSourceLabels[s]).join('、') || '尚無取得管道')
    detail.append(el('div', {}, source))
    detail.scrollTop = 0
    actions.replaceChildren()
    if (!learned(skill)) {
      actions.append(el('strong', {}, '最低 ' + minLevel + ' 級'), learnStatusLabels[skill.status])
      status.textContent = '取得技能書後，在背包使用即可學習'
    } else if (passive) {
      actions.append('已學會，常駐生效')
      status.textContent = '被動技能不佔快捷欄'
    } else {
      status.textContent = '可直接將上方技能拖到快捷欄'
      const [picker, submit] = hotbarAssign(game, { kind: 'skill', skillId: id }, name, text => { status.textContent = text })
      const slots = game.snapshot().hotbar
      const target = slots.findIndex(slot => slot?.kind === 'skill' && slot.skill.id === id)
      const free = slots.findIndex((slot, i) => !slot && Math.floor(i / hotbarPageSize) === hotbarPages.current())
      const chosen = target >= 0 ? target : free >= 0 ? free : hotbarPages.slotOf(0)
      const select = picker as HTMLSelectElement
      updateSlots(select, slots)
      select.selectedIndex = chosen
      actions.append(select, submit)
    }
  }
  function draw() {
    const items = groups[page]
    const scroll = list.scrollTop
    const focused = list.contains(document.activeElement)
    const rows = items.map(skill => {
      const row = button('', skill.name, () => preview(skill))
      row.dataset.id = skill.id
      row.dataset.testid = (learned(skill) ? '' : 'locked-') + (skill.passive ? 'passive-item' : 'skill-item')
      const blocked = skill.weaponMismatch || skill.formBlocked
      row.append(skillName(skill.id, skill.name), el('span', { class: blocked ? 'book-warning' : '' },
        !learned(skill) ? 'Lv. ' + skill.minLevel + '　' + learnStatusLabels[skill.status] :
          blocked ? '受限' : skill.passive ? '常駐' : 'MP ' + skill.mpCost))
      if (learned(skill) && !skill.passive) {
        row.draggable = true
        row.ondragstart = event => event.dataTransfer?.setData('application/x-ember-slot', JSON.stringify({ kind: 'skill', skillId: skill.id }))
      }
      row.onkeydown = event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
        event.preventDefault()
        event.stopPropagation()
        const next = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling
        if (next instanceof HTMLButtonElement) { next.focus(); next.click() }
      }
      return row
    })
    list.replaceChildren(...rows)
    list.scrollTop = scroll
    const index = Math.max(0, items.findIndex(skill => skill.id === selected))
    if (items.length) {
      preview(items[index])
      if (focused) rows[index].focus()
    } else {
      detail.replaceChildren()
      actions.replaceChildren()
      status.textContent = ''
      list.append(el('p', {}, ['尚未學會主動技能', '已學會所有主動技能', '此職業沒有被動技能'][page]))
    }
  }
  let slotKey = ''
  function refresh({ classSkills, hotbar }: Snapshot, opening: boolean) {
    const ids = currentLayout() + JSON.stringify(hotbar.map(slot => slot?.kind === 'skill' ? slot.skill.id : slot?.item.id))
    if (slotKey !== ids) {
      const select = actions.querySelector('select')
      if (select) updateSlots(select, hotbar)
      slotKey = ids
    }
    const key = JSON.stringify(classSkills)
    if (!opening && key === shown) return
    shown = key
    const active = classSkills.filter(skill => !skill.passive)
    groups = [active.filter(learned), active.filter(skill => !learned(skill)), classSkills.filter(skill => skill.passive)]
    menu.buttons.forEach((b, i) => { b.textContent = names[i] + ' ' + groups[i].length })
    if (opening) menu.select(0)
    else draw()
  }
  return { toggle }
}
