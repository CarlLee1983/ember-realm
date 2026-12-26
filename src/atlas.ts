import { monsterTexture } from './render/art'
import { enhanceIcon } from './render/icon-detail'
import type { Game } from './core/game'
import { doorwaysOf, tileOf, type Tile } from './core/map'
import { connectionsFrom, regionAt, sameSpace, spaceOf, toLocal, toWorld } from './core/overland'
import { planGuide, type Guide } from './core/guide'
import { crossedWarning } from './render/overlay/labels'
import { atlasRegion, atlasTarget } from './atlas-region'
import { revealedConnections } from './core/stairs'
import { deathGradeLabels } from './render/overlay/labels'
import { isFloorZone, localZoneAt } from './core/zones'
import { monsterKinds } from './data/monsters'
import { huntForm, hunts } from './data/hunts'
import { drawChart, type Landmark } from './atlas-chart'
import { continentOf, levelsOf, levelText, placeName, zonesOn } from './continent'
import { continentLegend, mountContinent } from './continent-page'
import './atlas.css'

export function mountAtlas(game: Game, trigger: HTMLButtonElement): void {
  const dialog = document.createElement('dialog')
  dialog.className = 'ember-atlas'
  dialog.setAttribute('aria-label','世界地圖')
  dialog.innerHTML = `
    <header><img src="/illustrations/ui/location.png" alt=""><h2>世界地圖</h2><span></span><button class="locate">回到目前位置</button><button class="close">關閉　Esc</button></header>
    <nav aria-label="各地圖"></nav>
    <section><div><div class="floors" role="group" aria-label="地城區域"></div><h3></h3><div class="bands"></div></div><div class="chart"></div>
      <div class="legend"><span>▲ 自己</span><span>● 地標</span><span>■ 出口</span><span class="wildlife">• 生物</span><span>▨ 不可走</span></div><output></output></section>
    <aside>
      <div class="categories"><button>出口與地標</button><button>獵場</button></div>
      <div class="places"></div><div class="grounds"></div>
    </aside>`
  enhanceIcon(dialog.querySelector('header img')!)
  document.body.append(dialog)
  const title = dialog.querySelector('h3')!
  const floors = dialog.querySelector<HTMLElement>('.floors')!
  const places = dialog.querySelector<HTMLElement>('.places')!
  const grounds = dialog.querySelector<HTMLElement>('.grounds')!
  const bands = dialog.querySelector<HTMLElement>('.bands')!
  const locate = dialog.querySelector<HTMLButtonElement>('.locate')!
  const categories = dialog.querySelector<HTMLElement>('.categories')!
  const [landmarks, hunting] = categories.querySelectorAll('button')
  const nav = dialog.querySelector('nav')!
  const chart = dialog.querySelector<HTMLElement>('.chart')!
  const legend = dialog.querySelector<HTMLElement>('.legend')!
  const areaLegend = legend.innerHTML
  let overview: ReturnType<typeof mountContinent> | undefined
  const status = dialog.querySelector('output')!
  const world = game.world
  const {maps} = world
  const floorGroups = world.zones
    .filter(z => isFloorZone(world, z))
    .map(z => z.maps.map(m => m.mapId))
  const groupOf = (id:string) => floorGroups.find(group => group.includes(id))
  const name = (id:string) => placeName(world,id)
  const button = (text:string, action:()=>void) => {
    const b = document.createElement('button')
    b.textContent = text
    b.onclick = action
    return b
  }

  function open() {
    const {mapId,player,character,zone,deathGrade,monsters,foundStairs} = game.snapshot()
    if (!character) return
    const level = character.level
    const position = toLocal(world,mapId,tileOf(player))
    // 開著地圖時角色可能還在走，每次都從當下的位置算。
    const guideTo = (id:string, at?:Tile) => {
      const now = game.snapshot()
      return planGuide(world,{mapId:now.mapId,at:now.player,level,foundStairs:now.foundStairs},{mapId:id,at})
    }
    const guideToTile = (to:Tile) => {
      const id = regionAt(world,game.snapshot().mapId,to)
      return guideTo(id,toLocal(world,id,to))
    }
    const blocked = document.querySelector('#overlay .scrim, #overlay .service-window, #overlay .dialogue-window, #overlay .forge-trade')
    const notice = '請先關閉對話或交易視窗，再使用引路。'
    const unavailable = '此處無法通行，請改選道路或空地。'
    /** crossed 給的是整段路要穿過的區；沒給就是走到 to 為止。 */
    const depart = (to:Tile | null, npcId?:string, crossed?:Guide['crossed']) => {
      if (blocked) { status.value = notice; return }
      const guide = to && guideToTile(to)
      if (!to || !guide) { status.value = unavailable; return }
      const go = () => {
        const response = game.dispatch(npcId ? { type:'interact',npcId,guided:true } : { type:'move',to,guided:true })
        if (response.ok) dialog.close()
        else status.value = '現在無法出發。'
      }
      const over = crossed ?? guide.crossed
      if (!over.length) return go()
      status.value = crossedWarning(over)
      const confirm = button('仍要出發',go)
      confirm.className = 'depart'
      status.append(confirm)
    }
    const place = zone && zone.name !== name(mapId) ? name(mapId) + ' · ' + zone.name : name(mapId)
    dialog.querySelector('header span')!.textContent = `▲ ${place}　(${position.x}, ${position.y}) · ${deathGradeLabels[deathGrade]}　Lv.${character.level}`
    function press(id?:string) {
      nav.querySelectorAll('button').forEach(tab => {
        tab.setAttribute('aria-pressed',String(id === tab.dataset.map))
        if (dialog.open && id === tab.dataset.map) tab.scrollIntoView({block:'nearest',inline:'nearest'})
      })
    }
    // 從大陸頁進單區頁時清單整個換掉，焦點交給那張圖的分頁，鍵盤才接得下去。
    function enter(id:string) {
      browse(id)
      nav.querySelector<HTMLButtonElement>('[data-map="' + id + '"]')?.focus()
    }
    function leaveOverview() {
      overview?.dispose()
      overview = undefined
      legend.innerHTML = areaLegend
      legend.classList.remove('continent-legend')
    }
    function showContinent() {
      leaveOverview()
      title.textContent = '大陸'
      title.hidden = false
      floors.hidden = true
      bands.replaceChildren()
      categories.hidden = true
      locate.hidden = false
      places.hidden = false
      grounds.hidden = true
      grounds.replaceChildren()
      legend.innerHTML = continentLegend
      legend.classList.add('continent-legend')
      status.value = '點地圖上的一區、標籤或右側清單，查看那裡的單區地圖。'
      press('continent')
      const {foundStairs,player,mapId} = game.snapshot()
      overview = mountContinent(continentOf(world,foundStairs)!, {
        chart, list:places, enter, here:spaceOf(world,mapId) === 'overland' ? tileOf(player) : undefined,
      })
    }
    function browse(id:string) {
      leaveOverview()
      const area = atlasRegion(world,id)
      const accessible = sameSpace(world,mapId,id)
      const project = (point:Tile) => toLocal(world,id,point)
      const target = (at:Tile) => atlasTarget(world,mapId,id,area,at)
      const go = (at:Tile) => depart(target(at))
      const local = id === mapId
      const guide = guideTo(id)
      const marks: Landmark[] = []
      const shown = revealedConnections(world,foundStairs,id)
      for (const p of doorwaysOf(shown).map(group => group[0]!)) {
        marks.push({
          at:p.at, label:(p.walk ? '步行往 ' : '進入 ') + name(p.to), exit:p.to, exitName:name(p.to),
          crossing:p.walk ? toWorld(world,p.to,p.arrival) : undefined,
        })
      }
      const exitCount = marks.length
      for (const n of area.npcs) marks.push({at:n.at,label:n.name,npcId:n.id})
      marks.push(...area.landmarks ?? [])
      for (const boss of area.bossSpawns) {
        const sign = boss.kind === 'last-watchman' ? '斷刃刻痕 · ' : ''
        marks.push({at:boss.at,boss:true,label:sign + monsterKinds[boss.kind].name + '巢穴'})
      }
      const firstHunt = marks.length
      const quarry = hunts.filter(h => h.mapId === id && area.monsterSpawns.some(s => s.kind === h.kind))
      for (const h of quarry) marks.push({at:h.at,label:h.name})
      title.textContent = name(id)
      locate.hidden = local
      const zones = zonesOn(world,id)
      const group = groupOf(id)
      const dungeon = !!group
      title.hidden = dungeon
      floors.hidden = !dungeon
      floors.replaceChildren(...(group ?? []).map(levelId => {
        const floor = button(name(levelId),() => browse(levelId))
        floor.setAttribute('aria-pressed',String(levelId === id))
        if (levelId === mapId) floor.setAttribute('aria-current','location')
        return floor
      }))
      bands.replaceChildren(...zones.map(z => {
        const band = document.createElement('span')
        const { from, to } = z.levels
        const suitable = level >= from && level < to
        band.dataset.grade = z.deathGrade
        band.textContent = (zones.length > 1 ? z.name + ' ' : '') + levelText(z.levels) +
          ' · ' + deathGradeLabels[z.deathGrade] + (suitable ? ' · 適合目前等級' : '')
        return band
      }))
      status.value = blocked ? notice : local ? '點選空地或地標，步行前往。' :
        guide ? guide.maps.map(name).join(' → ') + (accessible ? '　·　點選空地或地標跨區步行。' : '　·　須經入口換圖。') : '目前沒有認得的路。'
      press(id)
      places.replaceChildren()
      grounds.replaceChildren()
      const heading = (list:HTMLElement,label:string) => {
        const h = document.createElement('h4')
        h.textContent = label
        list.append(h)
      }
      // 只能走還沒找到的下樓口時沒有路，也就不給引路，不洩漏它在哪。
      const door = guide?.door
      if (!accessible && door && !blocked) {
        heading(places,'引路 · 先走一站')
        const walk = button('走向' + name(door.to) + '出口',() => depart(toWorld(world,door.mapId,door.at),undefined,guide.crossed))
        walk.className = 'depart'
        places.append(walk)
      }
      const shownKeys = new Set(shown.map(portal => `${portal.to}:${portal.at.x},${portal.at.y}`))
      const hidden = connectionsFrom(world, id).filter(portal => !shownKeys.has(`${portal.to}:${portal.at.x},${portal.at.y}`))
      if (exitCount || hidden.length > 0) heading(places,'出口')
      if (hidden.length > 0) {
        const label = hidden.some(portal => portal.stairsDirection === 'up') ? '上樓口：尚未找到' : '下樓口：尚未找到'
        const row = button(label,() => {})
        row.disabled = true
        row.className = 'exit unfound'
        places.append(row)
      }
      const choose = (mark:Landmark) => {
        if (accessible) depart(mark.crossing ?? target(mark.at),mark.npcId)
        else if (mark.exit) browse(mark.exit)
      }
      const highlight = drawChart(chart, {
        map:area,name:name(id),marks,dungeon,here:local ? project(player) : undefined,
        monsters:accessible ? monsters.filter(m => m.hp > 0 && regionAt(world,mapId,tileOf(m)) === id).map(project) : [],
        route:accessible ? (at,crossing) => {
          const to = crossing ?? toWorld(world,id,at)
          const here = tileOf(game.snapshot().player)
          return [here,...guideToTile(to)?.tiles ?? []].map(project)
        } : undefined,
        destination:accessible && player.destination ? project(player.destination) : null,choose,walk:go,
      })
      function showList(hunt:boolean) {
        places.hidden = hunt
        grounds.hidden = !hunt
        landmarks.setAttribute('aria-pressed',String(!hunt))
        hunting.setAttribute('aria-pressed',String(hunt))
        highlight()
      }
      categories.hidden = !area.monsterSpawns.length
      landmarks.onclick = () => showList(false)
      hunting.onclick = () => showList(true)
      showList(false)
      marks.forEach((m,i) => {
        if (i === exitCount && i < firstHunt) heading(places,'地標')
        const hunt = quarry[i-firstHunt]
        if (i === firstHunt) heading(grounds,'變身獵物')
        const row = button(m.label,() => !accessible && hunt ? highlight(i) : choose(m))
        row.setAttribute('aria-label', (accessible ? (m.exit ? '' : '前往') : '預覽') + m.label)
        const index = group && m.exit ? group.indexOf(m.exit) : -1
        const via = index >= 0 ? (index > group!.indexOf(id) ? '深入' : '返回') : m.crossing ? '步行' : '換圖'
        const meta = m.exit ? via : m.at.x + ', ' + m.at.y
        row.innerHTML = '<b>' + (i+1) + '</b>' + (m.exitName ?? m.label) + '<small>' + meta + '</small>'
        if (hunt) {
          const portrait = document.createElement('img')
          portrait.src = '/illustrations/forms/' + hunt.formId + '.png'
          portrait.alt = hunt.name
          row.querySelector('b')!.after(enhanceIcon(portrait))
          row.className = 'quarry'
        }
        row.disabled = !accessible && !m.exit && !hunt || accessible && !!blocked
        if (m.exit) row.className = 'exit'
        if (m.boss) row.className = 'lair'
        row.onpointerenter = row.onfocus = () => highlight(i)
        row.onpointerleave = row.onblur = () => highlight()
        if (hunt) grounds.append(row)
        else places.append(row)
      })
      if (area.monsterSpawns.length) {
        const habitat = new Map<string,Tile[]>()
        for (const spawn of area.monsterSpawns) {
          if (huntForm(spawn.kind)) continue
          const cells = habitat.get(spawn.kind) ?? []
          cells.push(spawn.at)
          habitat.set(spawn.kind,cells)
        }
        let previousZone
        const groups = Array.from(habitat, ([kind,cells]) => ({ kind, cells, zone:localZoneAt(world,id,cells[0]) }))
        groups.sort((a,b) => (a.zone?.levels.from ?? 0) - (b.zone?.levels.from ?? 0))
        for (const {kind,cells,zone} of groups) {
          if (!previousZone || previousZone !== zone) {
            heading(grounds,zone ? zone.name + ' ' + levelText(zone.levels) : '生物棲地')
            previousZone = zone
          }
          const label = monsterKinds[kind].name
          const show = () => highlight(undefined,cells)
          const row = button(label,accessible ? () => go(cells[0]) : show)
          row.setAttribute('aria-label',(accessible ? '前往' : '標出') + label + '棲地')
          const depth = zone?.deep.includes(kind) ? '深處' : zone?.tame.includes(kind) ? '溫馴' : '淺處'
          row.innerHTML = '<img src="/' + monsterTexture(kind) + '.png" alt="">' + label + '<small>' + depth + ' × ' + cells.length + '</small>'
          enhanceIcon(row.querySelector('img')!)
          row.disabled = accessible && !!blocked
          row.onpointerenter = row.onfocus = show
          row.onpointerleave = row.onblur = () => highlight()
          grounds.append(row)
        }
      }
      places.scrollTop = grounds.scrollTop = 0
    }
    nav.replaceChildren()
    const continental = !!world.overland
    if (continental) {
      const tab = button('大陸',showContinent)
      const meta = document.createElement('small')
      meta.textContent = '總覽'
      tab.append(meta)
      tab.dataset.map = 'continent'
      tab.setAttribute('aria-label','查看大陸')
      nav.append(tab)
    }
    const regions = [...new Set(Object.keys(maps).flatMap(id =>
      groupOf(id) ?? [id]))]
    for (const id of regions) {
      const tab = button(name(id),() => browse(id))
      const levels = levelsOf(world,id)
      const meta = document.createElement('small')
      meta.textContent = levels ? levelText(levels) : '據點'
      tab.append(meta)
      tab.dataset.map = id
      tab.setAttribute('aria-label','查看'+name(id))
      if (id === mapId) tab.setAttribute('aria-current','location')
      nav.append(tab)
    }
    locate.onclick = () => enter(mapId)
    if (continental && spaceOf(world,mapId) === 'overland') showContinent()
    else browse(mapId)
    dialog.showModal()
    overview?.draw()
    nav.querySelector('[aria-current]')?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  dialog.querySelector('header .close')!.addEventListener('click', () => dialog.close())
  dialog.onkeydown = event => event.stopPropagation()
  trigger.onclick = open
}
