import { terrainColors } from './atlas-chart'
import { leaderFrom, nearestOn } from './continent-labels'
import { layoutContinent, type CoverSums } from './continent-layout'
import { inRect, type Terrain, type Tile } from './core/map'
import type { Continent } from './continent'

const road = '#fff1ad'
const trail = '#a8341a'

interface Ground {
  readonly paths: string
  /** 標籤排版用它避開路線。 */
  readonly sums: CoverSums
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

type Drawing = ReturnType<typeof layoutContinent>

function labelSvg({ font, labels, view }: Drawing) {
  let leaders = ''
  const boxes = labels.map(({ kind, mapId, name, at, box, lines }) => {
    const anchor = view.point(at)
    const near = nearestOn(box, anchor)
    if (Math.hypot(near.x - anchor.x, near.y - anchor.y) > leaderFrom) {
      leaders += '<path d="M' + anchor.x + ' ' + anchor.y + 'L' + near.x + ' ' + near.y + '"/><circle cx="' + anchor.x + '" cy="' + anchor.y + '" r="2.2"/>'
    }
    const text = lines.map((line, n) =>
      '<text x="' + (box.x + box.width / 2) + '" y="' + (box.y + 1.5 + (n + .5) * (font + 2)) + '">' + line + '</text>').join('')
    return '<g class="continent-label" data-kind="' + kind + '" data-map="' + mapId + '" data-place="' + name + '">'
      + '<rect x="' + box.x + '" y="' + box.y + '" width="' + box.width + '" height="' + box.height + '" rx="3"/>' + text + '</g>'
  }).join('')
  return { leaders, boxes }
}

function townSvg({ settlements }: Continent, { left, top, scale }: Drawing['view']) {
  return settlements.map(({ mapId, name, rect }) =>
    '<rect class="continent-town" data-map="' + mapId + '" data-place="' + name + '" x="' + (left + rect.x * scale) + '" y="' + (top + rect.y * scale)
      + '" width="' + rect.width * scale + '" height="' + rect.height * scale + '"/>').join('')
}

function seaSvg({ routes }: Continent, { point }: Drawing['view']) {
  return routes.map(route => {
    const from = point(route.from), to = point(route.to)
    return '<path class="continent-sea" d="M' + from.x + ' ' + from.y + 'Q' + Math.min(from.x, to.x) + ' ' + Math.min(from.y, to.y) + ' ' + to.x + ' ' + to.y + '"/>'
  }).join('')
}

const doorSvg = ({ doors }: Drawing['view']) => doors.map(({ mapId, name, box }) =>
  '<rect class="continent-door" data-map="' + mapId + '" data-place="' + name + '" x="' + box.x + '" y="' + box.y + '" width="' + box.width + '" height="' + box.height + '" rx="2"/>').join('')

const selfSvg = ({ self }: Drawing['view']) => self
  ? '<g class="continent-self" transform="translate(' + (self.x + self.width / 2) + ' ' + (self.y + self.height / 2) + ') scale(' + self.width / 2 + ')">'
    + '<circle r=".92"/><path d="M0 -.72L.6 .54L0 .27L-.6 .54Z"/></g>'
  : ''

/**
 * 大陸圖的 SVG。寬高是圖表區的像素，viewBox 與像素一比一，字級才不會隨圖幅縮放而看不清；
 * 地圖本身置中，兩側留白給放不進地圖的標籤。here 是自己所在的大陸格子。
 */
export function continentSvg(continent: Continent, size: { width: number; height: number; here?: Tile }): string {
  const ground = groundOf(continent)
  const drawing = layoutContinent(continent, ground.sums, size)
  const { view, font } = drawing
  const { scale, left, top } = view
  const { leaders, boxes } = labelSvg(drawing)
  return '<svg xmlns="http://www.w3.org/2000/svg" class="continent" role="img" aria-label="大陸地圖" viewBox="0 0 ' + size.width + ' ' + size.height + '" font-size="' + font + '">'
    + '<g class="continent-map" transform="translate(' + (left + .5 * scale) + ' ' + (top + .5 * scale) + ') scale(' + scale + ')">' + ground.paths + '</g>'
    + seaSvg(continent, view) + townSvg(continent, view) + '<g class="continent-leaders">' + leaders + '</g>' + doorSvg(view) + boxes + selfSvg(view) + '</svg>'
}
