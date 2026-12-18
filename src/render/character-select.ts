import type { SaveData } from '../core/save'
import { savedSlotsUsed } from '../core/storage'
import { classArtId, defaultGender } from '../data/appearance'
import { classes } from '../data/classes'
import { huntWorld } from '../data/hunts'
import { items } from '../data/items'
import { storageRules } from '../data/storage'
import { button, el } from './overlay/dom'
import { savedPlace } from './place-name'
import './character-select.css'

export function mountCharacterSelect(saves: readonly SaveData[], onChoose: (index: number | null) => void): void {
  let selected = 0
  const hero = el('img', { class: 'hero', alt: '' })
  const profile = el('article', { 'aria-live': 'polite', 'aria-atomic': 'true' })
  const list = el('div', { class: 'heroes' })
  const rows = saves.map(({ character: { name, classId, gender, level } }, i) => {
    const row = button('', '選擇 ' + name, () => select(i))
    row.tabIndex = -1
    row.setAttribute('aria-pressed', 'false')
    row.append(
      el('img', { alt: '', src: '/detail/portraits/' + classArtId(classId, gender) + '.png' }),
      el('span', {}, el('strong', { dir: 'auto' }, name), classes[classId].name + '　Lv. ' + level),
    )
    row.addEventListener('dblclick', () => finish(i))
    return row
  })
  list.append(...rows)
  const used = savedSlotsUsed(saves[0].storage, items)
  const screen = el('section', { class: 'character-select', role: 'dialog', 'aria-label': '選擇角色' },
    el('aside', {},
      el('h1', {}, '選擇角色'), list,
      button('建立角色', '建立角色', () => finish(null)),
    ),
    el('div', { class: 'stage' }, hero), profile,
    el('footer', {},
      el('span', {}, el('img', { alt: '', src: '/detail/ui/storage.png' }), '共用倉庫　' + used + ' / ' + storageRules.slotLimit),
      el('small', {}, '↑ ↓ 切換角色　·　Enter 進入世界'),
      button('進入世界', '進入世界', () => finish(selected)),
    ),
  )

  function finish(index: number | null) {
    screen.remove()
    onChoose(index)
  }

  function select(index: number) {
    rows[selected].tabIndex = -1
    rows[selected].setAttribute('aria-pressed', 'false')
    selected = index
    rows[index].tabIndex = 0
    rows[index].setAttribute('aria-pressed', 'true')
    const { character, player, savedAt } = saves[index]
    const { classId, name, gender = defaultGender(classId), level } = character
    hero.src = '/detail/classes/' + classArtId(classId, gender) + '.png'
    profile.replaceChildren(
      el('img', { alt: '', src: '/detail/emblems/' + classId + '.png' }),
      el('h2', { dir: 'auto' }, name),
      el('strong', {}, 'Lv. ' + level + '　' + classes[classId].name + ' · ' + (gender === 'male' ? '男' : '女')),
      el('p', {}, el('img', { alt: '', src: '/detail/ui/location.png' }), savedPlace(huntWorld, player)),
      el('time', { datetime: savedAt }, '上次儲存　' + new Date(savedAt).toLocaleDateString('zh-TW')),
    )
  }

  screen.addEventListener('keydown', event => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      select((selected + (event.key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length)
      rows[selected].focus()
    } else if (event.key === 'Enter' && list.contains(document.activeElement)) {
      event.preventDefault()
      finish(selected)
    }
  })
  document.body.append(screen)
  select(0)
  rows[0].focus()
}
