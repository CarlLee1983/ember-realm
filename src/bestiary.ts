import { enhanceIcon } from './render/icon-detail'
import { monsters, transformations, allies, residents, type Entry } from './bestiary-data'
import { inventory } from './book-items'
import { abilities, professions } from './book-abilities'
import { classArtId, defaultGender } from './data/appearance'
import { items } from './data/items'
import { conditions, effects } from './book-effects'
import './bestiary.css'
import { bookMotion } from './book-motion'
import { statusDemo } from './book-status-demo'
import { itemDemo } from './book-item-demo'
import { effectDemo, skillDemo } from './book-spell-demo'

export function mountBestiary(trigger: HTMLButtonElement): void {
  const book = document.createElement('dialog')
  book.className = 'bestiary'
  book.setAttribute('aria-labelledby','book-title')
  book.innerHTML = `
    <header><img src="/illustrations/ui/quest.png" alt=""><h2 id="book-title">餘燼之地圖鑑</h2>
      <div class="volumes"></div><button class="leave" aria-label="關閉圖鑑">關閉　Esc</button>
    </header>
    <section>
      <div class="filters">
        <input type="search" aria-label="搜尋圖鑑" placeholder="搜尋名稱、技能或掉落物">
        <select aria-label="種類"></select><select aria-label="地區"></select>
      </div>
      <div class="sheet"><output></output><span>方向鍵選取</span></div>
      <div class="hunt-note"></div>
      <div class="plates"></div>
    </section>
    <aside><article aria-live="polite"></article>
    </aside>`
  enhanceIcon(book.querySelector('header img')!)
  document.body.append(book)
  const motion = bookMotion(book)
  const gallery = book.querySelector<HTMLElement>('.plates')!
  const detail = book.querySelector('article')!
  const note = book.querySelector<HTMLElement>('.hunt-note')!
  const query = book.querySelector('input')!
  const group = book.querySelectorAll('select')[0]
  const zone = book.querySelectorAll('select')[1]
  let supply: Entry[] | undefined
  const catalogue = () => supply ??= inventory()
  const shapes = transformations()
  const quarry = shapes.filter(e => e.hunt).length
  const volumes = [
    {key:'monster',name:'生物',entries:monsters()},
    {key:'form',name:'形態',entries:shapes},
    {key:'companion',name:'同伴',entries:allies()},
    {key:'npc',name:'居民',entries:residents()},
    {key:'class',name:'職業',entries:professions()},
    {key:'item',name:'道具',get entries() {return catalogue()}},
    {key:'skill',name:'技能',entries:abilities()},
    {key:'status',name:'狀態',entries:conditions()},
    {key:'effect',name:'特效',entries:effects()},
  ] as const
  let current: (typeof volumes)[number] = volumes[0]
  const image = (e:Entry, folder = e.folder ?? (current.key === 'class' ? 'classes' : current.key + 's'), lazy = false, alt = '', id = e.id) =>
    '<img decoding="async" alt="' + alt + '" ' + (lazy ? 'loading="lazy" ' : '') + 'src="/illustrations/' + folder + '/' + id + '.png">'
  let selected: HTMLButtonElement | undefined
  function select(e: Entry, button: HTMLButtonElement) {
    selected?.setAttribute('aria-pressed','false')
    if (selected) selected.tabIndex = -1
    selected = button
    button.setAttribute('aria-pressed','true')
    button.tabIndex = 0
    show(e)
  }
  function show(e:Entry, folder?:string) {
    motion.cancel()
    const pair = e.pair
    detail.innerHTML = `<div class="plate${pair ? ' pair' : ''}"></div>
      <h3>${e.name}</h3><div class="origin">${e.subtitle}</div>
      <dl>${e.lines.map(([label,text]) => '<dt>'+label+'</dt><dd>'+text+'</dd>').join('')}</dl>`
    const plate = detail.querySelector<HTMLElement>('.plate')!
    function illustrate(artId = e.id) {
      plate.innerHTML = pair ? pair.titles.map((label,i) =>
        '<figure><div>' + image(e,i ? pair.folder : folder,false,e.name + label,i ? pair.id ?? artId : artId) + '</div><figcaption>' + label + '</figcaption></figure>'
      ).join('') : image(e,folder,false,e.name)
      plate.querySelectorAll('img').forEach(enhanceIcon)
    }
    illustrate()
    if (current.key === 'class') {
      const initial = defaultGender(e.id)
      const switchMotion = motion.offer(detail,current.key,e.id,e.name,initial)
      const group = document.createElement('div')
      group.className = 'class-look'
      group.setAttribute('role','group')
      group.setAttribute('aria-label','職業外觀')
      for (const gender of ['male','female'] as const) {
        const button = document.createElement('button')
        button.textContent = gender === 'male' ? '男' : '女'
        button.setAttribute('aria-pressed',String(initial === gender))
        button.onclick = () => {
          if (button.getAttribute('aria-pressed') === 'true') return
          group.querySelector('[aria-pressed=true]')!.setAttribute('aria-pressed','false')
          button.setAttribute('aria-pressed','true')
          illustrate(classArtId(e.id,gender))
          switchMotion(gender)
        }
        group.append(button)
      }
      detail.querySelector('h3')!.after(group)
    } else if (!folder && ['monster','form','companion','npc'].includes(current.key)) motion.offer(detail,current.key,e.id,e.name)
    if (current.key === 'status') motion.offerDemo(detail,e,statusDemo)
    if (current.key === 'item' || folder === 'items') motion.offerDemo(detail,e,itemDemo)
    if (current.key === 'skill') motion.offerDemo(detail,e,skillDemo)
    if (current.key === 'effect') motion.offerDemo(detail,e,effectDemo)
    if (current.key === 'effect' || pair?.folder === 'effects' || pair?.folder === 'casts' && e.group !== '被動') {
      const stage = detail.querySelector<HTMLElement>('.plate')!
      stage.classList.add('fx-preview')
      if (current.key === 'effect') stage.dataset.effect = e.id
      const replay = document.createElement('button')
      replay.className = 'replay'
      replay.textContent = '重播特效'
      replay.onclick = () => {
        const target = stage.querySelector('figure:last-child img, .fx-preview > img')!
        target.replaceWith(enhanceIcon(target.cloneNode() as HTMLImageElement))
      }
      stage.after(replay)
    }
    if (e.drops?.length) {
      const loot = document.createElement('div')
      loot.className = 'drops'
      loot.innerHTML = '<strong>掉落物</strong>'
      e.drops.forEach((d,i) => {
        const jump = document.createElement('button')
        jump.className = d.rarity
        jump.setAttribute('aria-label','查看'+d.name)
        jump.innerHTML = '<img loading="lazy" alt="' + d.name + '" src="/illustrations/items/' + d.id + '.png">' + d.name
        jump.onclick = () => {
          const item = catalogue().find(item => item.id === d.id)!
          const scroll = detail.scrollTop
          show(item,'items')
          const back = document.createElement('button')
          back.className = 'return-entry'
          back.textContent = '返回' + e.name
          back.onclick = () => {
            show(e)
            detail.scrollTop = scroll
            detail.querySelectorAll<HTMLButtonElement>('.drops button')[i].focus({preventScroll:true})
          }
          detail.prepend(back)
          back.focus()
        }
        enhanceIcon(jump.querySelector('img')!)
        loot.append(jump)
      })
      detail.append(loot)
    }
    detail.scrollTop = 0
  }
  function refresh() {
    motion.cancel()
    const {entries} = current
    const keyword = query.value.trim().toLowerCase()
    const visible = entries.filter(e => (!group.value || e.group === group.value) &&
      (!zone.value || e.zone === zone.value) &&
      [e.name,e.group,e.subtitle,...e.lines.flat(),...(e.drops ?? []).map(d => d.name)].some(text => text.toLowerCase().includes(keyword)))
    const count = (name: string) => visible.filter(e => e.group === name).length
    const breakdown: Record<string,string> = {
      status:'基本 ' + count('基本') + ' · 增益 ' + count('增益'),
      monster:'首領 ' + count('首領') + ' · 溫馴 ' + count('溫馴'),
      form:'卷軸 ' + (visible.length - count('覺醒')) + ' · 覺醒 ' + count('覺醒'),
      companion:'召喚物 ' + count('召喚物') + ' · 傭兵 ' + count('傭兵'),
      npc:'據點 ' + new Set(visible.map(e => e.zone)).size,
    }
    book.querySelector('output')!.value = visible.length + ' / ' + entries.length + '　' + (breakdown[current.key] ?? '')
    gallery.replaceChildren()
    gallery.scrollTop = 0
    if (!visible.length) {
      selected = undefined
      gallery.textContent = '找不到符合的條目，請更換關鍵字或篩選條件。'
      detail.replaceChildren()
    }
    visible.forEach((e,i) => {
      const button = document.createElement('button')
      button.innerHTML = image(e,undefined,true) + '<b>' + e.name + '</b><small>' + (current.key === 'form' ? e.subtitle : e.group) + '</small>'
      enhanceIcon(button.querySelector('img')!)
      button.tabIndex = -1
      button.onclick = () => select(e,button)
      gallery.append(button)
      if (i === 0) select(e,button)
    })
  }
  gallery.onkeydown = event => {
    if (!selected) return
    const columns = getComputedStyle(gallery).gridTemplateColumns.split(' ').length
    const steps: Record<string,number> = {ArrowRight:1,ArrowLeft:-1,ArrowUp:-columns,ArrowDown:columns}
    if (!steps[event.key]) return
    event.preventDefault()
    const next = gallery.children[Array.from(gallery.children).indexOf(selected) + steps[event.key]]
    if (next instanceof HTMLButtonElement) { next.click(); next.focus() }
  }
  function openVolume(volume: (typeof volumes)[number]) {
    current = volume
    query.value = ''
    note.textContent = current.key === 'monster' && quarry ? quarry + ' 種變身獵物另列於形態頁' : ''
    query.placeholder = current.key === 'monster' ? '搜尋名稱、技能或掉落物' : current.key === 'npc' ? '搜尋居民、服務或商品' : current.key === 'item' ? '搜尋道具、用途或來源' : '搜尋名稱、職業或效果'
    group.replaceChildren(new Option('全部種類',''))
    zone.replaceChildren(new Option('全部地區',''))
    zone.hidden = current.key !== 'monster' && current.key !== 'npc'
    for (const kind of new Set(current.entries.map(e => e.group))) group.add(new Option(kind,kind))
    for (const area of new Set(current.entries.map(e => e.zone))) if (area) zone.add(new Option(area,area))
    book.querySelectorAll('.volumes button').forEach((el,i) => el.setAttribute('aria-pressed', String(volumes[i] === current)))
    refresh()
  }
  for (const volume of volumes) {
    const tab = document.createElement('button')
    tab.textContent = volume.name + ' ' + (volume.key === 'item' ? Object.keys(items).length + 1 : volume.entries.length)
    tab.onclick = () => openVolume(volume)
    book.querySelector('.volumes')!.append(tab)
  }
  query.oninput = group.onchange = zone.onchange = refresh
  function closeBook() { motion.cancel(); book.close() }
  book.querySelector<HTMLButtonElement>('.leave')!.onclick = closeBook
  book.onkeydown = event => {
    event.stopPropagation()
    if (event.key !== 'Escape') return
    event.preventDefault()
    if (!motion.cancel(true)) book.close()
  }
  book.onclose = () => motion.cancel()
  trigger.onclick = () => {
    if (!group.length) openVolume(current)
    book.showModal()
  }
}
