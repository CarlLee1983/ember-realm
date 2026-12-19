import { tileOf, isWalkable, type GameMap, type Terrain, type Tile } from './core/map'
import { key } from './core/world-paths'

export interface Landmark {
  at: Tile
  label: string
  npcId?: string
  exit?: string
  exitName?: string
  boss?: boolean
  crossing?: Tile
}

const terrain: Record<Terrain,string> = {
  grass:'#b6b77d',road:'#ffde94',water:'#578886',building:'#674831',stone:'#cbb68e',ash:'#c1936d',
  rubble:'#b99873',ruin:'#554334',pit:'#473329',mud:'#969961',cliff:'#654532',vein:'#685046',
}

interface ChartOptions {
  name: string
  map: GameMap
  dungeon: boolean
  marks: Landmark[]
  here?: Tile
  monsters: Tile[]
  route?: (at:Tile,crossing?:Tile) => Tile[]
  destination: Tile | null
  choose: (target: Landmark) => void
  walk: (target: Tile) => void
}

export function drawChart(root:HTMLElement, {name,map,marks,dungeon,here,monsters,route,destination,choose,walk}:ChartOptions) {
  const colors = dungeon ? { ...terrain, building:'#393338', stone:'#d3c1a3', road:'#ffdb84',
    pit:'#191820', ruin:'#62535a', vein:'#436675' } : terrain
  let edges = ''
  const tiles = new Map<Terrain,string>()
  let details = ''
  map.terrain.forEach((row,y) => row.forEach((kind,x) => {
    const start = 'M' + (x-.5) + ' ' + (y-.5)
    if (dungeon && isWalkable(map,{x,y})) {
      if (!isWalkable(map,{x,y:y-1})) edges += start + 'h1'
      if (!isWalkable(map,{x,y:y+1})) edges += start + 'm0 1h1'
      if (!isWalkable(map,{x:x-1,y})) edges += start + 'v1'
      if (!isWalkable(map,{x:x+1,y})) edges += start + 'm1 0v1'
    }
    tiles.set(kind,(tiles.get(kind) ?? '') + start + 'h1v1h-1Z')
    if (!isWalkable(map,{x,y})) details += start + 'm.1 .9l.8 -.8'
    else if ((x*31+y*27)%13===1 && kind==='grass') details += start + 'm.26 .65l.21 -.37l.21 .37'
  }))
  const cells = Array.from(tiles,([kind,path]) => '<path fill="' + colors[kind] + '" d="' + path + '"/>').join('')
  // 長圖每格較小，按圖幅放大出口和玩家，並預留邊界給最外圈的標記。
  const scale = Math.max(1,map.height/22,map.width/44)
  const margin = 1.25*scale
  // 長圖兩側的空白可放出口名稱。相鄰的出口分列左右，保留原格的點擊位置。
  const callouts = dungeon || map.height > map.width
  const side = callouts ? 7.5*scale : margin
  const pins = marks.map(({at,exit,exitName,boss},i) => {
    let x = at.x
    let link = '', caption = ''
    if (callouts && exit) {
      const left = -1.8*scale, right = map.width-1+1.8*scale
      const neighbor = marks.find(m => m.exit && m.at !== at && Math.abs(m.at.y-at.y) < 2*scale)
      x = at.x < (neighbor?.at.x ?? map.width/2) ? left : right
      link = `<path d="M${at.x} ${at.y}H${x}" stroke="#125452" stroke-width=".24" pointer-events="none"/>
        <circle cx="${at.x}" cy="${at.y}" r=".55" fill="#125452" stroke="#fff1c7" stroke-width=".13"/>`
      caption = `<text x="${x === left ? -1.12 : 1.12}" y=".34" text-anchor="${x === left ? 'end' : 'start'}"
        font-size=".95" font-weight="700" fill="#103a38">${exitName}</text>`
    }
    return `<g class="stamp${exit ? ' exit' : ''}" data-n="${i}">${link}
      <g class="badge" transform="translate(${x} ${at.y}) scale(${exit || boss ? scale : Math.max(1,scale*.62)})">
        ${exit
          ? '<rect x="-.87" y="-.87" width="1.74" height="1.74" rx=".32" fill="#125452" stroke="#fff1c7" stroke-width=".13"/>'
          : '<circle r=".73" fill="#7e2c16" stroke="#ffebb7" stroke-width=".11"/>'}
        <text text-anchor="middle" y="${exit ? .39 : .31}" font-size="${exit ? 1.12 : .91}" font-weight="700" fill="#fff5da">${i+1}</text>
        ${boss ? '<path d="M-.6 -.66L-.8 -1.28L-.32 -1L0 -1.55L.32 -1L.8 -1.28L.6 -.66Z" fill="#ffca57" stroke="#622313" stroke-width=".12"/>' : ''}
        ${caption}
      </g></g>`
  }).join('')
  const player = here ? `<g class="chart-player" transform="translate(${here.x} ${here.y}) scale(${scale})" pointer-events="none">
    <circle r="1.16" fill="#fff9d8" fill-opacity=".55"/>
    <circle r=".95" stroke="#173b34" stroke-width=".1" fill="#fff9df"/>
    <path d="M0 -.76L.63 .57L0 .28L-.63 .57Z" stroke="#003731" stroke-width=".1" stroke-linejoin="round" fill="#008878"/></g>` : ''
  root.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${name}地形圖"
    viewBox="-${side} -${margin} ${map.width-1+2*side} ${map.height-1+2*margin}">
    <defs><pattern id="atlas-grid" x="-.5" y="-.5" width="1" height="1" patternUnits="userSpaceOnUse">
      <path d="M0 1V0H1" stroke="#492409" stroke-opacity=".24" stroke-width=".055" fill="none"/></pattern></defs>
    <g shape-rendering="crispEdges" opacity=".88">${cells}</g>
    <path d="${edges}" stroke="#4a3022" stroke-width=".18" fill="none"/>
    <path d="${details}" stroke="#472816" stroke-width=".08" opacity=".55" fill="none"/>
    <rect x="-.5" y="-.5" width="${map.width}" height="${map.height}" fill="url(#atlas-grid)" stroke="#53331b" stroke-width=".12"/>
    <g pointer-events="none" fill="#a4311b" stroke="#fff1ba" stroke-width=".09">
      ${monsters.map(m => `<circle cx="${m.x}" cy="${m.y}" r=".32"/>`).join('')}
    </g>
    <clipPath id="atlas-bounds"><rect x="-.5" y="-.5" width="${map.width}" height="${map.height}"/></clipPath>
    <polyline clip-path="url(#atlas-bounds)" fill="none" stroke="#8c210e" stroke-width=".24" stroke-dasharray=".38 .2" stroke-linecap="round"/>
    <g class="habitat" pointer-events="none"></g>
    ${pins}${player}</svg><span class="chart-label" hidden></span>`
  const svg = root.querySelector('svg')!
  const trace = svg.querySelector('polyline')!
  const stamps = svg.querySelectorAll<SVGGElement>('.stamp')
  const label = root.querySelector<HTMLElement>('.chart-label')!
  function showLabel(i?:number) {
    label.hidden = i === undefined
    if (i === undefined) return
    label.textContent = marks[i].label
    const frame = root.getBoundingClientRect()
    const pin = stamps[i].querySelector('.badge')!.getBoundingClientRect()
    const left = pin.left-frame.left + (pin.width-label.offsetWidth)/2
    const above = pin.top-frame.top - label.offsetHeight - 6
    const top = above >= 0 ? above : pin.bottom-frame.top + 6
    label.style.left = Math.max(0,Math.min(left,frame.width-label.offsetWidth)) + 'px'
    label.style.top = Math.max(0,Math.min(top,frame.height-label.offsetHeight)) + 'px'
  }
  stamps.forEach((pin,i) => {
    pin.onpointerenter = () => showLabel(i)
    pin.onpointerleave = () => showLabel()
  })
  const tileAt = (e:MouseEvent) => tileOf(new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM()!.inverse()))
  const pinAt = (e:MouseEvent) => (e.target as Element).closest<SVGGElement>('.stamp')?.dataset.n
  function preview(at?:Tile,crossing?:Tile) {
    trace.setAttribute('points', route && at ? route(at,crossing).map(key).join(' ') : '')
  }
  const reset = () => preview(destination ?? undefined)
  reset()
  let last = ''
  svg.onpointermove = event => {
    if (!route) return
    const at = tileAt(event)
    const pin = pinAt(event)
    const marker = pin === undefined ? undefined : marks[Number(pin)]
    const cell = marker?.at ?? at
    if (last === key(cell)) return
    last = key(cell)
    svg.style.cursor = marker || isWalkable(map,cell) ? 'pointer' : 'not-allowed'
    preview(isWalkable(map,cell) ? cell : undefined,marker?.crossing)
  }
  svg.onpointerleave = () => { last = ''; reset() }
  svg.onclick = event => {
    const pin = pinAt(event)
    if (pin !== undefined) choose(marks[Number(pin)])
    else if (route) walk(tileAt(event))
  }
  const habitat = svg.querySelector('.habitat')!
  return (i?:number, spawns:Tile[] = []) => {
    habitat.innerHTML = spawns.map(cell => '<circle cx="' + cell.x + '" cy="' + cell.y + '" r=".82" stroke="#5c1b04" stroke-width=".21" fill="#ff9e1b"/>').join('')
    showLabel(i)
    stamps.forEach((pin,n) => pin.classList.toggle('selected',i === n))
    if (spawns.length) preview(spawns[0])
    else if (i === undefined) reset()
    else preview(marks[i].at,marks[i].crossing)
  }
}
