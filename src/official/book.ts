import './book.css'
import { gearPower } from './book-power'
import { bookHash, filterBook, parseBook } from './book-filter'
import { catalog } from './catalog'
import { categories, type Category, type RecordCard } from './types'

const keys = Object.keys(categories) as Category[]
const records = keys.flatMap(key => catalog[key])

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}

function link(href: string, label: string) {
  const a = element('a', label)
  a.href = href
  return a
}

function image(card: RecordCard, detail = false) {
  const img = element('img')
  img.alt = ''
  if (!detail) img.loading = 'lazy'
  if (detail && card.detailImage) {
    img.onerror = () => {
      img.onerror = null
      img.src = card.image
    }
    img.src = card.detailImage
  } else img.src = card.image
  return img
}

function profile(card: RecordCard, back?: string) {
  const article = element('article')
  article.dataset.category = card.category
  if (back) {
    const anchor = link(back, '‹　返回列表')
    anchor.setAttribute('aria-label', '返回列表')
    article.append(anchor)
  }
  const header = element('header')
  const caption = element('div')
  const title = element('h2', card.name)
  title.tabIndex = -1
  caption.append(element('small', categories[card.category]), title, element('p', card.subtitle))
  header.append(image(card, true), caption)
  const facts = element('dl')
  for (const [label, value] of card.lines) facts.append(element('dt', label), element('dd', value))
  article.append(header)
  const power = card.category === 'items' && gearPower(card.id)
  if (power) {
    const block = element('div')
    block.className = 'gear-power'
    const heading = element('h3', '強化後的' + power.label)
    heading.id = 'gear-power-title'
    const levels = element('ol')
    levels.setAttribute('aria-labelledby', heading.id)
    power.values.forEach((value, level) => {
      const step = element('li', '+' + level + ' ')
      step.append(element('strong', String(value)))
      if (level > power.safeLevel) step.className = 'beyond-safe'
      levels.append(step)
    })
    block.append(heading, levels, element('p', '安全線 +' + power.safeLevel + '。超過此階，強化失敗會毀損裝備。'))
    article.append(block)
  }
  article.append(facts)
  if (card.maps) {
    const gallery = element('div')
    gallery.className = 'zone-maps'
    for (const { name, image } of card.maps) {
      const figure = element('figure')
      const img = element('img')
      img.loading = 'lazy'
      img.alt = ''
      img.src = image
      figure.append(img, element('figcaption', name))
      gallery.append(figure)
    }
    article.append(gallery)
  }
  for (const { label, entries } of card.links) {
    const section = element('section')
    section.append(element('h3', label))
    for (const ref of entries) {
      const target = catalog[ref.category].find(record => record.id === ref.id)
      if (!target) continue
      const anchor = link(bookHash(ref.category, {}, ref), target.name)
      anchor.prepend(image(target))
      section.append(anchor)
    }
    article.append(section)
  }
  return article
}

export function renderBook(root: HTMLElement) {
  const { scope, pool, filters, selected, invalid } = parseBook(location.hash, records)
  const previous = root.querySelector<HTMLAnchorElement>('.reading .results [aria-current]')?.hash
  const heading = element('h1', '餘燼圖鑑')
  const menu = element('nav')
  menu.className = 'categories'
  menu.setAttribute('aria-label', '圖鑑分類')
  const choices = [undefined, ...keys]
  const categoriesLinks = choices.map(key => {
    const a = link('', key ? categories[key] : '全部')
    a.append(element('small', String(key ? catalog[key].length : records.length)))
    if (scope === key) a.setAttribute('aria-current', 'page')
    menu.append(a)
    return a
  })

  const panel = element('div')
  panel.className = 'lookup'
  const controls = element('div')
  controls.className = 'filters'
  const input = element('input')
  input.type = 'search'
  input.value = filters.q ?? ''
  input.placeholder = '搜尋名稱、掉落或效果'
  input.setAttribute('aria-label', '搜尋圖鑑')
  controls.append(input)
  const fields = { group: '種類', zone: '地區', rarity: '稀有度' }
  if (scope) {
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
      const values = new Set(pool.map(record => record[key]).filter(Boolean))
      if (values.size < 2) continue
      const select = element('select')
      select.setAttribute('aria-label', fields[key])
      select.add(new Option('所有' + fields[key], ''))
      for (const value of values) if (value) select.add(new Option(value, value))
      select.value = filters[key] ?? ''
      select.onchange = () => {
        filters[key] = select.value
        update()
      }
      controls.append(select)
    }
  }
  const count = element('span')
  count.setAttribute('role', 'status')
  const reset = link(bookHash(scope), '清除條件')
  const summary = element('div')
  summary.append(count, reset)
  const list = element('nav')
  list.className = 'results'
  list.setAttribute('aria-label', '查詢結果')
  panel.append(controls, summary, list)
  const pages = element('div')
  pages.className = 'pages'
  pages.append(panel)
  root.replaceChildren(heading, menu, pages)

  function draw(active?: RecordCard, stale = false) {
    document.title = (active ? active.name + ' · ' : '') + '餘燼圖鑑 · 餘燼之地'
    choices.forEach((key, i) => categoriesLinks[i].href = bookHash(key, { q: filters.q }))
    const results = filterBook(pool, filters)
    count.textContent = '共 ' + results.length + ' 筆'
    reset.hidden = !stale && !Object.values(filters).some(Boolean)
    list.replaceChildren()
    list.scrollTop = 0
    pages.querySelector('article')?.remove()
    pages.classList.toggle('reading', !!active)
    const preview = active ?? (stale ? undefined : results[0])
    if (preview) pages.append(profile(preview, active ? bookHash(scope, filters) : undefined))
    if (stale) list.append(element('p', '連結已失效，請重新選擇條目。'))
    if (!results.length) list.append(element('p', '查無結果，請換個關鍵字或清除條件。'))
    const counts = new Map<string, number>()
    for (const { name } of results) counts.set(name, (counts.get(name) ?? 0) + 1)
    for (const record of results) {
      const a = link(bookHash(scope, filters, record), '')
      if (counts.get(record.name) === 1) a.setAttribute('aria-label', record.name)
      const text = element('span', record.name)
      text.append(element('small', scope ? record.subtitle : categories[record.category] + ' · ' + record.group))
      a.append(image(record), text)
      if (record === preview) a.setAttribute('aria-current', 'true')
      list.append(a)
    }
  }

  function update() {
    filters.q = input.value
    history.replaceState(history.state, '', bookHash(scope, filters))
    draw()
  }
  input.oninput = event => {
    if (!(event instanceof InputEvent && event.isComposing)) update()
  }
  input.addEventListener('compositionend', update)
  draw(selected, invalid)
  root.scrollIntoView({ block: 'start', behavior: 'instant' })

  if (selected) {
    const row = list.querySelector<HTMLElement>('[aria-current]')
    if (row) list.scrollTop = row.offsetTop - list.clientHeight / 3
    pages.querySelector('h2')?.focus({ preventScroll: true })
  } else if (previous) {
    const row = Array.from(list.querySelectorAll('a')).find(a => a.hash === previous)
    if (row) {
      list.scrollTop = row.offsetTop - list.clientHeight / 3
      row.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      row.focus({ preventScroll: true })
    } else menu.querySelector<HTMLAnchorElement>('a[aria-current]')?.focus({ preventScroll: true })
  }
}
