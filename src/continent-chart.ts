import { terrainColors } from './atlas-chart'
import { nearestOn, placeLabels, stackColumns, type Box, type LabelSpot } from './continent-labels'
import { inRect, type Terrain, type Tile } from './core/map'
import type { Continent, Levels } from './continent'

export const levelText = ({ from, to }: Levels) => 'Lv.' + from + '–' + to

const road = '#fff1ad'
const trail = '#a8341a'

interface Ground {
  readonly paths: string
  /** 累計格數表：[0] 是官道與小徑，[1] 是任何陸地；標籤排版用它避開路線。 */
  readonly sums: readonly [Int32Array, Int32Array]
}

const grounds = new WeakMap<Continent['terrain'], Ground>()

/** 同地形橫向連續的格併成一段，整張地形圖每個世界只算一次。 */
function groundOf({ terrain, width, height, settlements }: Continent): Ground {
  const cached = grounds.get(terrain)
  if (cached) return cached
  const byKind = new Map<Terrain, string>()
  const sums = [new Int32Array((width + 1) * (height + 1)), new Int32Array((width + 1) * (height + 1))] as const
  terrain.forEach((row, y) => {
    // 據點裡的碎石是鋪地，不是戶外小徑。
    const kinds = row.map((kind, x) => kind === 'rubble' && settlements.some(s => inRect(s.rect, { x, y })) ? 'stone' : kind)
    let start = 0
    kinds.forEach((kind, x) => {
      const counts = [kind === 'road' || kind === 'rubble', kind !== null]
      sums.forEach((sum, i) => {
        const at = (y + 1) * (width + 1) + x + 1
        sum[at] = Number(counts[i]) + sum[at - 1]! + sum[at - width - 1]! - sum[at - width - 2]!
      })
      if (kinds[x + 1] === kind) return
      const length = x + 1 - start
      if (kind) byKind.set(kind, (byKind.get(kind) ?? '') + 'M' + (start - .5) + ' ' + (y - .5) + 'h' + length + 'v1h-' + length + 'Z')
      start = x + 1
    })
  })
  const path = (kind: Terrain, attrs: string) => '<path ' + attrs + ' d="' + (byKind.get(kind) ?? '') + '"/>'
  const paths = Array.from(byKind.keys()).filter(kind => kind !== 'road' && kind !== 'rubble')
    .map(kind => path(kind, 'fill="' + terrainColors[kind] + '"')).join('')
    + path('rubble', 'class="continent-trail" fill="' + trail + '" stroke="' + trail + '" stroke-width="1.2" vector-effect="non-scaling-stroke"')
    + path('road', 'fill="none" stroke="#4a2c10" stroke-width="3.6" vector-effect="non-scaling-stroke"')
    + path('road', 'class="continent-road" fill="' + road + '" stroke="' + road + '" stroke-width=".8" vector-effect="non-scaling-stroke"')
  const ground = { paths, sums }
  grounds.set(terrain, ground)
  return ground
}

/** 中日韓字與破折號佔一個字寬，其餘抓寬一點，框寧可大不可小。 */
const textWidth = (text: string, font: number) => Array.from(text).reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2000 ? 1 : .64), 0) * font

interface Named {
  readonly kind: 'settlement' | 'entrance' | 'area'
  readonly mapId: string
  readonly name: string
  readonly levels?: Levels
  readonly at: Tile
}

const centre = ({ x, y, width, height }: Box): Tile => ({ x: x + (width - 1) / 2, y: y + (height - 1) / 2 })

/** 由大到小試的排法：字級與是否把等級折到第二行。 */
const layouts = [[13, false], [12, false], [13, true], [12, true], [11, true], [10, true], [9, true]] as const
type Layout = typeof layouts[number]

const linesOf = ({ name, levels }: Named, folded: boolean) => !levels ? [name] : folded ? [name, levelText(levels)] : [name + ' ' + levelText(levels)]

const sizeOf = (named: Named, [font, folded]: Layout) => {
  const lines = linesOf(named, folded)
  return { width: Math.ceil(Math.max(...lines.map(line => textWidth(line, font)))) + 8, height: lines.length * (font + 2) + 3 }
}

const square = (at: { x: number; y: number }, size: number): Box => ({ x: at.x - size / 2, y: at.y - size / 2, width: size, height: size })

const apart = (a: Box, b: Box) => a.x >= b.x + b.width + 1 || b.x >= a.x + a.width + 1 || a.y >= b.y + b.height + 1 || b.y >= a.y + a.height + 1

/** 地圖置中放在圖表區裡時的比例、位置與記號。 */
function project(continent: Continent, scale: number, width: number, height: number, here?: Tile) {
  const left = (width - continent.width * scale) / 2
  const top = (height - continent.height * scale) / 2
  const point = ({ x, y }: Tile) => ({ x: left + (x + .5) * scale, y: top + (y + .5) * scale })
  const doorSize = Math.min(12, Math.max(7, scale * 4))
  const doors = continent.entrances.flatMap(entrance => entrance.doors.map(at => ({ ...entrance, at, box: square(point(at), doorSize) })))
  let self: Box | undefined
  if (here) {
    // 站在門口時自己會蓋住入口記號，往旁邊挪一個記號的距離。
    const at = point(here)
    const size = Math.min(18, Math.max(11, scale * 6))
    const shift = (doorSize + size) / 2 + 3
    self = [[0, 0], [0, -shift], [0, shift], [shift, 0], [-shift, 0]]
      .map(([dx, dy]) => square({ x: at.x + dx!, y: at.y + dy! }, size))
      .find(box => doors.every(door => apart(box, door.box))) ?? square(at, size)
  }
  return { scale, left, top, point, doors, self }
}

/**
 * 大陸圖的 SVG。寬高是圖表區的像素，viewBox 與像素一比一，字級才不會隨圖幅縮放而看不清；
 * 地圖本身置中，兩側留白給放不進地圖的標籤。here 是自己所在的大陸格子。
 */
export function continentSvg(continent: Continent, { width, height, here }: { width: number; height: number; here?: Tile }): string {
  const ground = groundOf(continent)
  const fit = Math.min((width - 8) / continent.width, (height - 8) / continent.height)
  const full = project(continent, fit, width, height, here)
  const towns: Named[] = continent.settlements.map(s => ({ kind: 'settlement', mapId: s.mapId, name: s.name, at: centre(s.rect) }))
  const others: Named[] = [
    ...full.doors.map(door => ({ kind: 'entrance' as const, mapId: door.mapId, name: door.name, levels: door.levels, at: door.at })),
    ...continent.areas.map(a => ({ kind: 'area' as const, mapId: a.mapId, name: a.name, levels: a.levels, at: centre(a.rect) })),
  ]
  const names = [...towns, ...others]
  const spots = (view: typeof full, list: readonly Named[], layout: Layout): LabelSpot[] =>
    list.map(named => ({ anchor: view.point(named.at), ...sizeOf(named, layout) }))
  const obstacles = (view: typeof full) => [...view.doors.map(door => door.box), ...view.self ? [view.self] : []]

  /** 橫向的小圖把標籤蓋在地圖上就看不到路線了：改排到兩側，排得下才用。折行的排法容許地圖縮一點讓出欄寬。 */
  function columns() {
    if (fit >= 2 || width <= height) return undefined
    for (const layout of layouts) {
      const reserve = Math.max(...others.map(named => sizeOf(named, layout).width)) + 6
      const scale = Math.min(fit, (width - 2 * reserve) / continent.width)
      if (scale < fit * (layout[1] ? .8 : 1)) continue
      const view = project(continent, scale, width, height, here)
      const side = stackColumns(spots(view, others, layout), { left: view.left - 4, right: width - view.left + 4 }, height)
      // 據點名稱短，留在自己的範圍旁。
      const own = side && placeLabels(spots(view, towns, layout), { width, height }, [...obstacles(view), ...side], () => 0)
      if (side && own) return { view, layout, boxes: [...own, ...side] }
    }
    return undefined
  }

  /** 大圖與直向的圖：標籤就近放在地圖上或旁邊的留白。 */
  function around() {
    const { left, top, scale } = full
    const cells = (sum: Int32Array, box: Box) => {
      const clamp = (value: number, max: number) => Math.min(max, Math.max(0, Math.round(value)))
      const x0 = clamp((box.x - left) / scale, continent.width), x1 = clamp((box.x + box.width - left) / scale, continent.width)
      const y0 = clamp((box.y - top) / scale, continent.height), y1 = clamp((box.y + box.height - top) / scale, continent.height)
      const row = continent.width + 1
      return sum[y1 * row + x1]! - sum[y0 * row + x1]! - sum[y1 * row + x0]! + sum[y0 * row + x0]!
    }
    // 蓋住路線比蓋住陸地糟。以格數而不是像素計分：圖越小、同一個框蓋掉的格越多，標籤就越往留白走。
    const penalty = (box: Box) => cells(ground.sums[0], box) * .3 + cells(ground.sums[1], box) * .06
    for (const layout of layouts) {
      const boxes = placeLabels(spots(full, names, layout), { width, height }, obstacles(full), penalty)
      if (boxes) return { view: full, layout, boxes }
    }
    // 圖表區小到連最小字級都排不下時只畫地圖，名稱仍在右側清單。
    return { view: full, layout: layouts[0], boxes: [] as Box[] }
  }

  const { view, layout: [font, folded], boxes } = columns() ?? around()
  const { scale, left, top, point, doors, self } = view

  let leaders = ''
  const labels = boxes.map((box, i) => {
    const named = names[i]!
    const anchor = point(named.at)
    const near = nearestOn(box, anchor)
    if (Math.hypot(near.x - anchor.x, near.y - anchor.y) > 5) {
      leaders += '<path d="M' + anchor.x + ' ' + anchor.y + 'L' + near.x + ' ' + near.y + '"/><circle cx="' + anchor.x + '" cy="' + anchor.y + '" r="2.2"/>'
    }
    const text = linesOf(named, folded).map((line, n) =>
      '<text x="' + (box.x + box.width / 2) + '" y="' + (box.y + 1.5 + (n + .5) * (font + 2)) + '">' + line + '</text>').join('')
    return '<g class="continent-label" data-kind="' + named.kind + '" data-map="' + named.mapId + '" data-place="' + named.name + '">'
      + '<rect x="' + box.x + '" y="' + box.y + '" width="' + box.width + '" height="' + box.height + '" rx="3"/>' + text + '</g>'
  }).join('')

  const footprints = continent.settlements.map(({ mapId, name, rect }) =>
    '<rect class="continent-town" data-map="' + mapId + '" data-place="' + name + '" x="' + (left + rect.x * scale) + '" y="' + (top + rect.y * scale)
      + '" width="' + rect.width * scale + '" height="' + rect.height * scale + '"/>').join('')
  // 兩個方向是同一條航線，只畫一次，虛線才不會疊成實線。
  const sea = continent.routes.filter((_, i) => i % 2 === 0).map(route => {
    const from = point(route.from), to = point(route.to)
    return '<path class="continent-sea" d="M' + from.x + ' ' + from.y + 'Q' + Math.min(from.x, to.x) + ' ' + Math.min(from.y, to.y) + ' ' + to.x + ' ' + to.y + '"/>'
  }).join('')
  const gates = doors.map(({ mapId, name, box }) =>
    '<rect class="continent-door" data-map="' + mapId + '" data-place="' + name + '" x="' + box.x + '" y="' + box.y + '" width="' + box.width + '" height="' + box.height + '" rx="2"/>').join('')
  const player = self
    ? '<g class="continent-self" transform="translate(' + (self.x + self.width / 2) + ' ' + (self.y + self.height / 2) + ') scale(' + self.width / 2 + ')">'
      + '<circle r=".92"/><path d="M0 -.72L.6 .54L0 .27L-.6 .54Z"/></g>'
    : ''

  return '<svg xmlns="http://www.w3.org/2000/svg" class="continent" role="img" aria-label="大陸地圖" viewBox="0 0 ' + width + ' ' + height + '" font-size="' + font + '">'
    + '<g class="continent-map" transform="translate(' + (left + .5 * scale) + ' ' + (top + .5 * scale) + ') scale(' + scale + ')">' + ground.paths + '</g>'
    + sea + footprints + '<g class="continent-leaders">' + leaders + '</g>' + gates + labels + player + '</svg>'
}
