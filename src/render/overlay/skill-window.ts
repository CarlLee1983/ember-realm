import type { Game, Snapshot } from '../../core/game'
import { hotbarPageSize, hotbarSize } from '../../core/hotbar'
import type { ClassSkillSnapshot } from '../../core/learning'
import { itemIcon, skillIcon } from '../art'
import { currentLayout, keyLabels } from '../classic-keys'
import { hotbarPageCount } from '../hotbar-page'
import { button, el } from './dom'
import { book } from './forge-book'
import { createItemCard } from './item-card'
import { artIcon, skillName } from './item-parts'
import { learnStatusLabels, rejectMessages, skillSourceLabels } from './labels'
import './skill-window.css'

type HotbarSlot = Snapshot['hotbar'][number]
type Row = { skill: ClassSkillSnapshot; node: HTMLButtonElement }

const learned = (skill: ClassSkillSnapshot) => skill.status === 'already-learned'
const slotName = (slot: HotbarSlot) => slot?.kind === 'skill' ? slot.skill.name : slot?.item.name
const slotLabel = (index: number) => '第 ' + (Math.floor(index / hotbarPageSize) + 1) + ' 頁 ' + keyLabels()[index % hotbarPageSize + 4]

function rowNote(skill: ClassSkillSnapshot) {
  if (skill.status === 'level-too-low') return '需要 ' + skill.minLevel + ' 級'
  if (!learned(skill)) return learnStatusLabels[skill.status]
  if (skill.weaponMismatch || skill.formBlocked) return '受限'
  return skill.passive ? '常駐' : 'MP ' + skill.mpCost
}

/** 技能清單佔滿視窗，說明與兩頁快捷鍵在旁邊的資訊卡。 */
export function createForgeSkills(root: HTMLElement, game: Game) {
  const { panel, toggle } = book(root, game, 'left', '技能', refresh)
  const list = el('div', { class: 'book-list' })
  panel.append(list)
  const card = createItemCard(root, panel, 'right', () => {
    picked = undefined
    mark()
  }, '技能')
  const status = el('div', { class: 'ic-slot-note', role: 'status' })
  let picked: ClassSkillSnapshot | undefined
  let rows: Row[] = []
  let shown = ''
  let slotKey = ''

  const slots = Array.from({ length: hotbarSize }, (_, index) => {
    const slot = button('', '', () => assign(index))
    slot.className = 'ic-slot'
    return slot
  })
  const bench = el('div', { class: 'ic-slots', role: 'group', 'aria-label': '放到快捷欄' },
    ...Array.from({ length: hotbarPageCount }, (_, page) => el('div', { class: 'ic-slot-page' },
      el('span', {}, '頁' + (page + 1)), ...slots.slice(page * hotbarPageSize, (page + 1) * hotbarPageSize))))

  function assign(index: number) {
    if (!picked) return
    const { id } = picked
    const before = game.snapshot().hotbar[index]
    const replaced = before?.kind === 'skill' && before.skill.id === id ? undefined : slotName(before)
    const result = game.dispatch({ type: 'set-hotbar', slot: index, entry: { kind: 'skill', skillId: id } })
    status.textContent = result.ok ? '已放到' + slotLabel(index) + (replaced ? '，取代' + replaced : '') : rejectMessages[result.reason]
    updateSlots(game.snapshot().hotbar)
  }

  function updateSlots(hotbar: Snapshot['hotbar']) {
    slots.forEach((node, index) => {
      const slot = hotbar[index]
      const icon = slot && (slot.kind === 'skill' ? skillIcon(slot.skill.id) : itemIcon(slot.item.id))
      node.replaceChildren(el('kbd', {}, keyLabels()[index % hotbarPageSize + 4]), ...(icon ? [artIcon(icon)] : []))
      node.setAttribute('aria-label', '把' + (picked?.name ?? '技能') + '放到' + slotLabel(index) + '，目前' + (slotName(slot) ?? '是空的'))
      node.title = slotName(slot) ?? '空'
      node.setAttribute('aria-pressed', String(slot?.kind === 'skill' && slot.skill.id === picked?.id))
    })
  }

  function describe(skill: ClassSkillSnapshot) {
    const weapons = skill.requiresWeapon.map(key => game.weaponTypes[key]?.name ?? key)
    const limits = [skill.weaponMismatch && '手上的武器不符', skill.formBlocked && '形態封鎖中，解除後才能使用'].filter(Boolean)
    const source = skill.starter ? '起手技能' : '技能書　' + (skill.sources.map(s => skillSourceLabels[s]).join('、') || '尚無取得管道')
    return [
      el('div', { class: 'ic-text' }, skill.description),
      ...(weapons.length ? [el('div', { 'data-testid': 'skill-weapon' }, '限定武器　' + weapons.join('、'))] : []),
      ...(limits.length ? [el('div', { class: 'loss', 'data-testid': 'skill-reason' }, limits.join('，'))] : []),
      el('div', {}, source),
      ...(learned(skill) ? skill.passive ? [el('div', {}, '已學會，常駐生效，不佔快捷欄')] : []
        : [el('div', { class: skill.status === 'learnable' ? 'gain' : 'loss' }, '最低 ' + skill.minLevel + ' 級，' + learnStatusLabels[skill.status]),
          el('div', {}, '取得技能書後，在背包使用即可學習')]),
    ]
  }

  function inspect({ skill, node }: Row) {
    if (picked?.id !== skill.id) status.textContent = '點格子放入，也可把技能拖到快捷欄'
    picked = skill
    const { id, name, passive, mpCost, cooldownMs } = skill
    updateSlots(game.snapshot().hotbar)
    card.show(node, {
      icon: skillIcon(id),
      title: el('div', { class: 'ic-title' }, el('strong', {}, name),
        el('span', {}, passive ? '被動，常駐' : 'MP ' + mpCost + '，冷卻 ' + cooldownMs / 1000 + ' 秒')),
      lines: describe(skill),
      actions: learned(skill) && !passive ? [bench, status] : [],
    })
    mark()
  }

  function mark() {
    for (const { skill, node } of rows) node.setAttribute('aria-pressed', String(skill.id === picked?.id))
  }

  function makeRow(skill: ClassSkillSnapshot): Row {
    const node = button('', skill.name, () => {})
    const blocked = learned(skill) && (skill.weaponMismatch || skill.formBlocked)
    node.dataset.testid = (learned(skill) ? '' : 'locked-') + (skill.passive ? 'passive-item' : 'skill-item')
    node.append(skillName(skill.id, skill.name), el('span', { class: blocked ? 'book-warning' : '' }, rowNote(skill)))
    const row = { skill, node }
    node.addEventListener('click', ({ detail }) => {
      inspect(row)
      if (!detail) card.focus()
    })
    if (learned(skill) && !skill.passive) {
      node.draggable = true
      node.ondragstart = event => event.dataTransfer?.setData('application/x-ember-slot', JSON.stringify({ kind: 'skill', skillId: skill.id }))
    }
    return row
  }

  function draw(skills: readonly ClassSkillSnapshot[]) {
    const active = skills.filter(skill => !skill.passive)
    const sections: [string, ClassSkillSnapshot[]][] = [
      ['已學', active.filter(learned)], ['未學', active.filter(skill => !learned(skill))], ['被動', skills.filter(skill => skill.passive)]]
    const focused = rows.find(({ node }) => node === document.activeElement)?.skill.id
    const scroll = list.scrollTop
    rows = []
    list.replaceChildren(...sections.filter(([, group]) => group.length).flatMap(([title, group]) => {
      const added = group.map(makeRow)
      rows = [...rows, ...added]
      return [el('h3', {}, title, el('span', {}, String(group.length))), ...added.map(({ node }) => node)]
    }))
    list.scrollTop = scroll
    rows.find(({ skill }) => skill.id === focused)?.node.focus({ preventScroll: true })
    const same = rows.find(({ skill }) => skill.id === picked?.id)
    if (same) inspect(same)
  }

  panel.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    if (event.target !== panel && !list.contains(event.target as Node)) return
    event.preventDefault()
    event.stopPropagation()
    const index = rows.findIndex(({ node }) => node === event.target)
    const next = index < 0 ? rows.at(0) : rows[index + (event.key === 'ArrowUp' ? -1 : 1)]
    if (!next) return
    next.node.focus()
    if (card.isOpen()) inspect(next)
  })

  function refresh({ classSkills, hotbar }: Snapshot, opening: boolean) {
    if (opening) {
      card.close()
      picked = undefined
      list.scrollTop = 0
    }
    const key = JSON.stringify(classSkills)
    if (opening || key !== shown) {
      shown = key
      draw(classSkills)
    }
    const keys = currentLayout() + JSON.stringify(hotbar.map(slot => slot?.kind === 'skill' ? slot.skill.id : slot?.item.id))
    if (keys !== slotKey) {
      slotKey = keys
      updateSlots(hotbar)
    }
  }

  return { toggle }
}
