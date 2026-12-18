import { tileOf, isWalkable, type GameMap, type Terrain, type Tile } from './core/map'
import { key } from './core/world-paths'

export interface Landmark {
  at: Tile
  label: string
  npcId?: string
  exit?: string
  crossing?: Tile
}

const terrain: Record<Terrain,string> = {
  grass:'#b6b77d',road:'#ffde94',water:'#578886',building:'#674831',stone:'#cbb68e',ash:'#c1936d',
  rubble:'#b99873',ruin:'#554334',pit:'#473329',mud:'#969961',cliff:'#654532',vein:'#685046',
}

interface ChartOptions {
  name: string
  map: GameMap
  marks: Landmark[]
  here?: Tile
  monsters: Tile[]
  route?: (at:Tile,crossing?:Tile) => Tile[]
  destination: Tile | null
  choose: (target: Landmark) => void
  walk: (target: Tile) => void
}

export function drawChart(root:HTMLElement, {name,map,marks,here,monsters,route,destination,choose,walk}:ChartOptions) {
  const tiles = new Map<Terrain,string>()
  let details = ''
  map.terrain.forEach((row,y) => row.forEach((kind,x) => {
    const start = 'M' + (x-.5) + ' ' + (y-.5)
    tiles.set(kind,(tiles.get(kind) ?? '') + start + 'h1v1h-1Z')
    if (!isWalkable(map,{x,y})) details += start + 'm.1 .9l.8 -.8'
    else if ((x*31+y*27)%13===1 && kind==='grass') details += start + 'm.26 .65l.21 -.37l.21 .37'
  }))
  const cells = Array.from(tiles,([kind,path]) => '<path fill="' + terrain[kind] + '" d="' + path + '"/>').join('')
  const stamp = (at:Tile,index:number,exit:boolean,label:string) => `
    <g class="stamp" data-n="${index}" transform="translate(${at.x} ${at.y})">
      <title>${label}</title>
      <circle r=".73" fill="${exit ? '#1e5363' : '#7e2c16'}" stroke="#ffebb7" stroke-width=".11"/>
      <text text-anchor="middle" y=".31" font-size=".91" font-weight="700" fill="#fff5da">${index+1}</text>
    </g>`
  const pins = marks.map((m,i) => stamp(m.at,i,!!m.exit,m.label)).join('')
  const player = here ? `<g transform="translate(${here.x} ${here.y})" pointer-events="none">
    <circle r=".81" stroke="#533219" stroke-width=".12" fill="#fff0a9"/>
    <path d="M0 -.72L.55 .56L0 .34L-.55 .56Z" fill="#1a4237"/></g>` : ''
  root.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${name}地形圖"
    viewBox="-1.2 -1.2 ${map.width+1.4} ${map.height+1.4}">
    <defs><pattern id="atlas-grid" x="-.5" y="-.5" width="1" height="1" patternUnits="userSpaceOnUse">
      <path d="M0 1V0H1" stroke="#492409" stroke-opacity=".24" stroke-width=".055" fill="none"/></pattern></defs>
    <g shape-rendering="crispEdges" opacity=".88">${cells}</g>
    <path d="${details}" stroke="#472816" stroke-width=".08" opacity=".55" fill="none"/>
    <rect x="-.5" y="-.5" width="${map.width}" height="${map.height}" fill="url(#atlas-grid)" stroke="#53331b" stroke-width=".12"/>
    <g pointer-events="none" fill="#a4311b" stroke="#fff1ba" stroke-width=".09">
      ${monsters.map(m => `<circle cx="${m.x}" cy="${m.y}" r=".32"/>`).join('')}
    </g>
    <clipPath id="atlas-bounds"><rect x="-.5" y="-.5" width="${map.width}" height="${map.height}"/></clipPath>
    <polyline clip-path="url(#atlas-bounds)" fill="none" stroke="#8c210e" stroke-width=".24" stroke-dasharray=".38 .2" stroke-linecap="round"/>
    <g class="habitat" pointer-events="none"></g>
    ${pins}${player}</svg>`
  const svg = root.querySelector('svg')!
  const trace = svg.querySelector('polyline')!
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
    svg.querySelectorAll('.stamp').forEach((pin,n) => pin.classList.toggle('selected',i === n))
    if (spawns.length) preview(spawns[0])
    else if (i === undefined) reset()
    else preview(marks[i].at,marks[i].crossing)
  }
}
