import type { Snapshot } from '../../core/game'
import { isWalkable, tileOf, type Point, type Terrain } from '../../core/map'
import { physicalMap, toLocal, toWorld } from '../../core/overland'
import { revealedConnections } from '../../core/stairs'
import type { World } from '../../core/world'
import { project, VIEW } from '../iso'
import { el } from './dom'
import './minimap.css'

const colors: Record<Terrain, string> = {
  grass: '#53634b', road: '#b09970', water: '#233f50', building: '#231c18',
  stone: '#887354', ash: '#856c5c', rubble: '#766a61', ruin: '#302d30',
  pit: '#171619', mud: '#74694b', cliff: '#312d29', vein: '#493b36',
}

function svg(tag: string, attributes: Record<string, string>) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  return node
}

export type HudBounds = { left: number; right: number; top: number; bottom: number }

export function mountMinimap(world: World, canvas: HTMLCanvasElement) {
  const label = el('span')
  const toggle = el('button', { type: 'button' })
  const root = el('section', { class: 'minimap', 'aria-label': '小地圖' }, label, toggle)
  const chart = svg('svg', { viewBox: '-96 -54 192 108', role: 'img', 'aria-label': '附近地形、出口、居民與首領' })
  const terrain = svg('g', { 'shape-rendering': 'crispEdges' })
  const exits = svg('g', {})
  const markers = svg('g', { stroke: '#171416', 'stroke-width': '1.5' })
  const arrow = svg('path', { d: 'M8 0L-5 5L-3 0L-5 -5Z', fill: '#fff99f', stroke: '#251800', 'stroke-width': '1.5' })
  chart.append(terrain, markers, exits, arrow)
  root.append(chart)
  document.getElementById('overlay')!.append(root)

  // 右上區域資訊與小地圖共用畫布座標。跟著小地圖低頻更新，收合時立即失效。
  let bounds: HudBounds[] | undefined
  function cornerBounds() {
    if (!bounds) {
      const frame = canvas.getBoundingClientRect()
      const scale = VIEW.width / frame.width
      bounds = []
      for (const panel of [root, document.querySelector('#overlay .premise')]) {
        const box = panel?.getBoundingClientRect()
        if (!box?.width) continue
        bounds.push({
          left: (box.left - frame.left) * scale, right: (box.right - frame.left) * scale,
          top: (box.top - frame.top) * scale, bottom: (box.bottom - frame.top) * scale,
        })
      }
    }
    return bounds
  }

  function expand(open: boolean) {
    bounds = undefined
    toggle.textContent = open ? '−' : '＋'
    toggle.setAttribute('aria-expanded', String(open))
    toggle.setAttribute('aria-label', open ? '收合小地圖' : '展開小地圖')
    root.classList.toggle('collapsed', !open)
  }
  expand(true)
  toggle.onclick = () => expand(root.classList.contains('collapsed'))

  let previous: Point | undefined
  let lastMap = ''
  let lastFound = 0
  let lastMarkers = ''
  let markerTime = -Infinity
  function update(state: Snapshot) {
    if (root.hidden !== !state.character) root.hidden = !state.character
    if (!state.character) return
    const { player, mapId } = state
    const center = tileOf(player)
    const moved = lastMap !== mapId || previous?.x !== center.x || previous.y !== center.y
    // 讀檔站在下樓口旁時，第一步才找到而角色沒動，也要重畫出口。
    const changed = moved || state.foundStairs.length !== lastFound
    // 原地時只需低頻追蹤首領，不必每幀掃過整個戶外空間。
    if (!changed && state.timeMs >= markerTime && state.timeMs - markerTime < 150) return
    bounds = undefined
    markerTime = state.timeMs
    const map = physicalMap(world, mapId)
    // 每格 8×4，只重畫視窗內的地面。跨區落點不算行走方向。
    function offset(point: Point) {
      const p = project({ x: point.x - center.x, y: point.y - center.y })
      return { x: p.x / 8, y: p.y / 8 }
    }
    if (changed) {
      const local = toLocal(world, mapId, center)
      const region = world.maps[mapId]
      label.textContent = (region.settlement?.name ?? region.name) + '  ' + local.x + ', ' + local.y
      if (moved && previous && lastMap === mapId) {
        const from = offset(previous)
        arrow.setAttribute('transform', 'rotate(' + Math.atan2(-from.y, -from.x) * 180 / Math.PI + ')')
      }
      previous = center
      lastMap = mapId
      lastFound = state.foundStairs.length
      let rim = ''
      const paths = new Map<Terrain, string>()
      for (let y = center.y - 27; y <= center.y + 27; y++) {
        for (let x = center.x - 27; x <= center.x + 27; x++) {
          const kind = map.terrain[y]?.[x]
          if (!kind) continue
          const at = offset({ x, y })
          if (Math.abs(at.x) > 100 || Math.abs(at.y) > 56) continue
          if (isWalkable(map,{x,y})) {
            const start = 'M' + at.x + ' ' + (at.y-2)
            if (!isWalkable(map,{x:x-1,y})) rim += start+'l-4 2'
            if (!isWalkable(map,{x,y:y-1})) rim += start+'l4 2'
            if (!isWalkable(map,{x:x+1,y})) rim += start+'m4 2l-4 2'
            if (!isWalkable(map,{x,y:y+1})) rim += start+'m-4 2l4 2'
          }
          paths.set(kind, (paths.get(kind) ?? '') + `M${at.x} ${at.y - 2}l4 2-4 2-4-2Z`)
        }
      }
      terrain.replaceChildren(...Array.from(paths, ([kind, d]) => svg('path', { fill: colors[kind], d })))
      terrain.append(svg('path', { d: rim, stroke:'#ebca90', 'stroke-width':'.85', fill:'none' }))
      exits.replaceChildren()
      const destinations = new Set<string>()
      const captions: Point[] = []
      for (const link of revealedConnections(world,state.foundStairs,mapId)) {
        const point = toWorld(world,mapId,link.at)
        const { x,y } = offset(point)
        if (Math.abs(x)>94 || Math.abs(y)>52 || destinations.has(link.to)) continue
        destinations.add(link.to)
        const area = world.maps[link.to]
        const text = area.settlement?.name ?? area.name
        const margin = 92 - text.length*6
        const tx = Math.max(-margin, Math.min(margin,x))
        let ty = y < -32 || (y>0 && y<32) ? y+17 : y-10
        if (captions.some(p => Math.abs(tx-p.x)<48 && Math.abs(ty-p.y)<15)) ty += ty>0 ? -21 : 21
        captions.push({x:tx,y:ty})
        const name = svg('text',{x:String(tx),y:String(ty),'text-anchor':'middle'})
        name.textContent = text
        exits.append(mark(point,'#7ee8ff','M0 -5L5 0L0 5L-5 0Z'),name)
      }
    }

    const bosses = state.monsters.filter(m => m.boss)
    const key = [...state.npcs, ...bosses].map(p => p.x + ',' + p.y).join('|')
    if (!changed && key === lastMarkers) return
    lastMarkers = key
    function mark(point: Point, fill: string, d: string) {
      const { x, y } = offset(point)
      return svg('path', { transform: `translate(${x} ${y})`, stroke:'#171416', fill, d })
    }
    markers.replaceChildren(
      ...state.npcs.map(n => mark(n, '#94f6a7', 'M-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0')),
      ...bosses.map(b => mark(b, '#ff705b', 'M-5 -4L-2 0L0 -5L2 0L5 -4L4 4H-4Z')),
    )
  }
  return { update, cornerBounds, destroy: () => root.remove() }
}
