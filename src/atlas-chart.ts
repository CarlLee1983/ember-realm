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

export const terrainColors: Record<Terrain,string> = {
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
  const colors = dungeon ? { ...terrainColors, building:'#393338', stone:'#d3c1a3', road:'#ffdb84',
    pit:'#191820', ruin:'#62535a', vein:'#436675' } : terrainColors
  const painted = !dungeon && !map.settlement
  let edges = ''
  const tiles = new Map<Terrain,string>()
  let details = ''
  let canopies = ''
  let canopyShade = ''
  let ridgeShade = ''
  let ridgeLight = ''
  let waterRipples = ''
  let roadStrokes = ''
  let bankEdges = ''
  const hash = (x: number, y: number) => Math.abs(Math.imul(x + 17, 73856093) ^ Math.imul(y + 31, 19349663)) >>> 5
  map.terrain.forEach((row,y) => row.forEach((kind,x) => {
    const start = 'M' + (x-.5) + ' ' + (y-.5)
    if (dungeon && isWalkable(map,{x,y})) {
      if (!isWalkable(map,{x,y:y-1})) edges += start + 'h1'
      if (!isWalkable(map,{x,y:y+1})) edges += start + 'm0 1h1'
      if (!isWalkable(map,{x:x-1,y})) edges += start + 'v1'
      if (!isWalkable(map,{x:x+1,y})) edges += start + 'm1 0v1'
    }
    if (painted && kind === 'building') {
      // 開放地圖樹林改畫圓潤林海團塊，呼應說話之島俯瞰手繪地圖
      const h = hash(x, y)
      const r = (.58 + (h % 4) * .06).toFixed(2)
      const ox = (((h >>> 3) % 5) - 2) * .04
      const oy = (((h >>> 6) % 5) - 2) * .04
      const cx = (x + ox).toFixed(2), cy = (y + oy).toFixed(2)
      canopyShade += `<circle cx="${(x + ox + .14).toFixed(2)}" cy="${(y + oy + .16).toFixed(2)}" r="${r}"/>`
      canopies += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${h % 3 === 0 ? '#3e5e32' : h % 3 === 1 ? '#4b6b38' : '#324d29'}"/>`
      if (h % 2 === 0) canopies += `<circle cx="${(x + ox - .12).toFixed(2)}" cy="${(y + oy - .14).toFixed(2)}" r="${(Number(r) * .48).toFixed(2)}" fill="#708d4f" fill-opacity=".55"/>`
      return
    }
    if (painted && kind === 'road') {
      const e = map.terrain[y]?.[x+1] === 'road'
      const w = map.terrain[y]?.[x-1] === 'road'
      const s = map.terrain[y+1]?.[x] === 'road'
      const n = map.terrain[y-1]?.[x] === 'road'
      if (e) roadStrokes += `M${x} ${y}H${x+1}`
      if (s) roadStrokes += `M${x} ${y}V${y+1}`
      // 斜角補接，讓蜿蜒 S 型土路在世界地圖上平滑連貫無階梯斷點
      if (map.terrain[y+1]?.[x+1] === 'road' && !e && !s) roadStrokes += `M${x} ${y}L${x+1} ${y+1}`
      if (map.terrain[y+1]?.[x-1] === 'road' && !w && !s) roadStrokes += `M${x} ${y}L${x-1} ${y+1}`
      if (!e && !w && !s && !n) roadStrokes += `M${x} ${y}h.01`
      return
    }
    if (painted && kind === 'water') {
      tiles.set('water', (tiles.get('water') ?? '') + start + 'h1v1h-1Z')
      if (map.terrain[y]?.[x+1] === 'water') bankEdges += `M${x} ${y}H${x+1}`
      if (map.terrain[y+1]?.[x] === 'water') bankEdges += `M${x} ${y}V${y+1}`
      if (hash(x, y) % 5 === 0) waterRipples += `M${(x-.24).toFixed(2)} ${(y-.04).toFixed(2)}h.44`
      return
    }
    if (painted && kind === 'cliff') {
      tiles.set('cliff', (tiles.get('cliff') ?? '') + start + 'h1v1h-1Z')
      if (map.terrain[y-1]?.[x] !== 'cliff' || map.terrain[y]?.[x-1] !== 'cliff') {
        ridgeLight += `M${x-.45} ${y+.35}L${x-.1} ${y-.35}L${x+.45} ${y-.2}`
      }
      if (map.terrain[y+1]?.[x] !== 'cliff' || map.terrain[y]?.[x+1] !== 'cliff') {
        ridgeShade += start + 'm.1 .92h.86v-.82'
      }
      return
    }
    tiles.set(kind,(tiles.get(kind) ?? '') + start + 'h1v1h-1Z')
    if (!isWalkable(map,{x,y})) details += start + 'm.1 .9l.8 -.8'
    else if ((x*31+y*27)%13===1 && kind==='grass') details += start + 'm.26 .65l.21 -.37l.21 .37'
  }))
  const cells = Array.from(tiles,([kind,path]) => {
    const fill = painted && kind === 'grass' ? 'url(#atlas-meadow)'
      : painted && kind === 'water' ? 'url(#atlas-water)'
      : painted && kind === 'cliff' ? 'url(#atlas-cliff)'
      : colors[kind]
    return '<path fill="' + fill + '" d="' + path + '"/>'
  }).join('')
  const paintedLayers = painted ? `
    ${bankEdges ? `<path d="${bankEdges}" fill="none" stroke="#b9c08a" stroke-width="1.18" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${bankEdges}" fill="none" stroke="#3c6f73" stroke-width=".94" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
    ${waterRipples ? `<path d="${waterRipples}" fill="none" stroke="#9ad1c9" stroke-opacity=".45" stroke-width=".09" stroke-linecap="round"/>` : ''}
    ${roadStrokes ? `<path d="${roadStrokes}" fill="none" stroke="#a8875a" stroke-width="1.10" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${roadStrokes}" fill="none" stroke="#edd294" stroke-width=".78" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
    ${ridgeLight ? `<path d="${ridgeLight}" fill="none" stroke="#9b7f5a" stroke-opacity=".5" stroke-width=".14" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
    ${ridgeShade ? `<path d="${ridgeShade}" fill="none" stroke="#2c1d13" stroke-opacity=".45" stroke-width=".18"/>` : ''}
    ${canopyShade ? `<g fill="#1c2714" fill-opacity=".42">${canopyShade}</g>${canopies}` : ''}
  ` : ''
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
    const poi = painted && !exit && !boss
    const shape = exit
      ? '<rect x="-.87" y="-.87" width="1.74" height="1.74" rx=".32" fill="#125452" stroke="#fff1c7" stroke-width=".13"/>'
      : poi
        ? '<polygon points="0,-.96 .96,0 0,.96 -.96,0" fill="#1f6f46" stroke="#fff3cf" stroke-width=".13"/>'
        : '<circle r=".73" fill="#7e2c16" stroke="#ffebb7" stroke-width=".11"/>'
    return `<g class="stamp${exit ? ' exit' : poi ? ' poi' : ''}" data-n="${i}">${link}
      <g class="badge" transform="translate(${x} ${at.y}) scale(${exit || boss ? scale : Math.max(1,scale*(poi ? .74 : .62))})">
        ${shape}
        <text text-anchor="middle" y="${exit ? .39 : .31}" font-size="${exit ? 1.12 : poi ? .86 : .91}" font-weight="700" fill="#fff5da">${i+1}</text>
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
    <defs>
      <clipPath id="atlas-bounds"><rect x="-.5" y="-.5" width="${map.width}" height="${map.height}"/></clipPath>
      <pattern id="atlas-grid" x="-.5" y="-.5" width="1" height="1" patternUnits="userSpaceOnUse">
        <path d="M0 1V0H1" stroke="#492409" stroke-opacity="${painted ? '.08' : '.24'}" stroke-width=".055" fill="none"/></pattern>
      <linearGradient id="atlas-meadow" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#b8b874"/><stop offset="48%" stop-color="#9ca365"/><stop offset="100%" stop-color="#7c8750"/></linearGradient>
      <linearGradient id="atlas-water" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#5d9493"/><stop offset="100%" stop-color="#335f63"/></linearGradient>
      <linearGradient id="atlas-cliff" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#846547"/><stop offset="100%" stop-color="#4e3525"/></linearGradient>
    </defs>
    <g shape-rendering="${painted ? 'geometricPrecision' : 'crispEdges'}" opacity="${painted ? '.96' : '.88'}">${cells}</g>
    <g clip-path="url(#atlas-bounds)">${paintedLayers}</g>
    <path d="${edges}" stroke="#4a3022" stroke-width=".18" fill="none"/>
    <path d="${details}" stroke="#472816" stroke-width=".08" opacity="${painted ? '.32' : '.55'}" fill="none"/>
    <rect x="-.5" y="-.5" width="${map.width}" height="${map.height}" fill="url(#atlas-grid)" stroke="#53331b" stroke-width=".16"/>
    <g pointer-events="none" fill="#a4311b" stroke="#fff1ba" stroke-width=".09">
      ${monsters.map(m => `<circle cx="${m.x}" cy="${m.y}" r=".32"/>`).join('')}
    </g>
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
