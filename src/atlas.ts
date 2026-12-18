import { enhanceIcon } from './render/icon-detail'
import type { Game } from './core/game'
import { tileOf, type Tile } from './core/map'
import { connectionsFrom, physicalMap, regionAt, sameSpace, spaceOf, toLocal, toWorld } from './core/overland'
import { atlasRegion, atlasTarget } from './atlas-region'
import { deathGradeLabels } from './render/overlay/labels'
import { Pathfinder } from './core/pathfinding'
import { withinReach } from './core/movement'
import { monsterKinds } from './data/monsters'
import { huntForm, hunts } from './data/hunts'
import { drawChart, type Landmark } from './atlas-chart'
import './atlas.css'

export function mountAtlas(game: Game, trigger: HTMLButtonElement): void {
  const dialog = document.createElement('dialog')
  dialog.className = 'ember-atlas'
  dialog.setAttribute('aria-label','世界地圖')
  dialog.innerHTML = `
    <header><img src="/illustrations/ui/location.png" alt=""><h2>世界地圖</h2><span></span><button>關閉　Esc</button></header>
    <nav aria-label="各地圖"></nav>
    <section><h3></h3><div class="chart"></div>
      <div class="legend"><span>▲ 自己</span><span>● 地標</span><span>● 出口</span><span class="wildlife">• 生物</span><span>▨ 不可走</span></div><output></output></section>
    <aside></aside>`
  enhanceIcon(dialog.querySelector('header img')!)
  document.body.append(dialog)
  const title = dialog.querySelector('h3')!
  const list = dialog.querySelector('aside')!
  const nav = dialog.querySelector('nav')!
  const status = dialog.querySelector('output')!
  const world = game.world
  const {maps} = world
  const name = (id:string) => maps[id].settlement?.name ?? maps[id].name
  const button = (text:string, action:()=>void) => {
    const b = document.createElement('button')
    b.textContent = text
    b.onclick = action
    return b
  }

  function open() {
    const {mapId,player,character,zone,deathGrade,monsters} = game.snapshot()
    if (!character) return
    const map = physicalMap(world,mapId)
    const finder = new Pathfinder(map,{avoidPortals:spaceOf(world,mapId) === 'overland'})
    const here = tileOf(player)
    const position = toLocal(world,mapId,here)
    const blocked = document.querySelector('#overlay .scrim, #overlay .service-window, #overlay .dialogue-window, #overlay .forge-trade')
    const notice = '請先關閉對話或交易視窗，再使用引路。'
    const unavailable = '此處無法通行，請改選道路或空地。'
    const depart = (to:Tile | null, npcId?:string) => {
      if (blocked) { status.value = notice; return }
      if (!to) { status.value = unavailable; return }
      const end = finder.findNearest(here,to).at(-1) ?? here
      if (npcId ? !withinReach(map,end,to) : end.x !== to.x || end.y !== to.y) {
        status.value = unavailable
        return
      }
      const response = game.dispatch(npcId ? { type:'interact',npcId } : { type:'move',to })
      if (response.ok) dialog.close()
      else status.value = '現在無法出發。'
    }
    const place = zone && zone.name !== name(mapId) ? name(mapId) + ' · ' + zone.name : name(mapId)
    dialog.querySelector('header span')!.textContent = `所在位置　${place}　(${position.x}, ${position.y}) · ${deathGradeLabels[deathGrade]}`
    const routes = new Map<string,string[]>([[mapId,[mapId]]])
    for (const [id,route] of routes) {
      for (const p of connectionsFrom(world,id)) if (!routes.has(p.to)) routes.set(p.to,[...route,p.to])
    }

    function browse(id:string) {
      const area = atlasRegion(world,id)
      const accessible = sameSpace(world,mapId,id)
      const project = (point:Tile) => toLocal(world,id,point)
      const target = (at:Tile) => atlasTarget(world,mapId,id,area,at)
      const go = (at:Tile) => depart(target(at))
      const local = id === mapId
      const route = routes.get(id) ?? []
      const marks: Landmark[] = area.npcs.map(n => ({at:n.at,label:n.name,npcId:n.id}))
      for (const boss of area.bossSpawns) marks.push({at:boss.at,label:monsterKinds[boss.kind].name + '巢穴'})
      for (const p of connectionsFrom(world,id)) {
        if (!marks.some(m => m.exit === p.to)) marks.push({
          at:p.at, label:(p.walk ? '步行往 ' : '進入 ') + name(p.to), exit:p.to,
          crossing:p.walk ? toWorld(world,p.to,p.arrival) : undefined,
        })
      }
      const firstHunt = marks.length
      const quarry = hunts.filter(h => h.mapId === id && area.monsterSpawns.some(s => s.kind === h.kind))
      for (const h of quarry) marks.push({at:h.at,label:h.name})
      title.textContent = name(id)
      status.value = blocked ? notice : local ? '點選空地或地標，步行前往。' :
        route.length ? route.map(name).join(' → ') + (accessible ? '　·　點選空地或地標跨區步行。' : '　·　須經入口換圖。') : '沒有相通的出口。'
      nav.querySelectorAll('button').forEach(tab => tab.setAttribute('aria-pressed',String(id === tab.dataset.map)))
      list.replaceChildren()
      const heading = (label:string) => {
        const h = document.createElement('h4')
        h.textContent = label
        list.append(h)
      }
      if (!accessible && route.length > 1 && !blocked) {
        const next = route[1]
        const exit = connectionsFrom(world,mapId).find(p => p.to === next)!
        heading('引路 · 先走一站')
        const walk = button('走向' + name(next) + '出口',() => depart(exit.walk ? toWorld(world,next,exit.arrival) : toWorld(world,mapId,exit.at)))
        walk.className = 'depart'
        list.append(walk)
      }
      heading(local ? '地標與出口' : '當地地標')
      const choose = (mark:Landmark) => {
        if (accessible) depart(mark.crossing ?? target(mark.at),mark.npcId)
        else if (mark.exit) browse(mark.exit)
      }
      const highlight = drawChart(dialog.querySelector<HTMLElement>('.chart')!, {
        map:area,name:name(id),marks,here:local ? project(player) : undefined,
        monsters:accessible ? monsters.filter(m => m.hp > 0 && regionAt(world,mapId,tileOf(m)) === id).map(project) : [],
        route:accessible ? (at,crossing) => {
          const to = crossing ?? toWorld(world,id,at)
          return [here,...finder.findNearest(here,to)].map(project)
        } : undefined,
        destination:accessible && player.destination ? project(player.destination) : null,choose,walk:go,
      })
      marks.forEach((m,i) => {
        const hunt = quarry[i-firstHunt]
        if (i === firstHunt) heading('變身獵物')
        const row = button(m.label,() => !accessible && hunt ? highlight(i) : choose(m))
        row.setAttribute('aria-label', (accessible ? (m.exit ? '' : '前往') : '預覽') + m.label)
        row.innerHTML = '<b>' + (i+1) + '</b>' + m.label + '<small>' + m.at.x + ', ' + m.at.y + '</small>'
        if (hunt) {
          const portrait = document.createElement('img')
          portrait.src = '/illustrations/forms/' + hunt.formId + '.png'
          portrait.alt = hunt.name
          row.querySelector('b')!.after(enhanceIcon(portrait))
          row.className = 'quarry'
        }
        row.disabled = !accessible && !m.exit && !hunt || accessible && !!blocked
        if (m.exit) row.className = 'exit'
        row.onpointerenter = row.onfocus = () => highlight(i)
        row.onpointerleave = row.onblur = () => highlight()
        list.append(row)
      })
      if (area.monsterSpawns.length) {
        const levels = game.world.zones.filter(z => z.maps.some(m => m.mapId === id)).map(z => z.levels)
        const band = levels.length ? ' · Lv.' + levels[0].from + '–' + levels[levels.length-1].to : ''
        heading('生物棲地' + band)
        const habitat = new Map<string,Tile[]>()
        for (const spawn of area.monsterSpawns) {
          if (huntForm(spawn.kind)) continue
          const cells = habitat.get(spawn.kind) ?? []
          cells.push(spawn.at)
          habitat.set(spawn.kind,cells)
        }
        for (const [kind,cells] of habitat) {
          const label = monsterKinds[kind].name
          const show = () => highlight(undefined,cells)
          const row = button(label,accessible ? () => go(cells[0]) : show)
          row.setAttribute('aria-label',(accessible ? '前往' : '標出') + label + '棲地')
          row.innerHTML = '<img src="/illustrations/monsters/' + kind + '.png" alt="">' + label + '<small>× ' + cells.length + '</small>'
          enhanceIcon(row.querySelector('img')!)
          row.disabled = accessible && !!blocked
          row.onpointerenter = row.onfocus = show
          row.onpointerleave = row.onblur = () => highlight()
          list.append(row)
        }
      }
      list.scrollTop = 0
    }
    nav.replaceChildren()
    for (const id of Object.keys(maps)) {
      const tab = button(name(id),() => browse(id))
      tab.dataset.map = id
      tab.setAttribute('aria-label','查看'+name(id))
      if (id === mapId) tab.setAttribute('aria-current','location')
      nav.append(tab)
    }
    browse(mapId)
    dialog.showModal()
  }
  dialog.querySelector('header button')!.addEventListener('click', () => dialog.close())
  dialog.onkeydown = event => event.stopPropagation()
  trigger.onclick = open
}
