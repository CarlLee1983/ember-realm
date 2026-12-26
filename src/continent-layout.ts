import { crowds, placeLabels, stackColumns, type LabelSpot } from './continent-labels'
import type { Rect, Tile } from './core/map'
import { levelText, type Continent, type Levels } from './continent'

/** 地圖比例低於這個值的橫向圖，標籤先試排到兩側。 */
const columnsBelowScale = 2
/** 折行的排法最多讓地圖縮到原來的幾成，好讓出欄寬。 */
const minFoldedScale = .8
/** 標籤蓋住一格路線、一格陸地各抵多少像素的距離。蓋住路線比蓋住陸地糟。 */
const routeCoverCost = .3
const landCoverCost = .06

/** 由大到小試的排法：字級與是否把等級折到第二行。 */
const layouts = [[13, false], [12, false], [13, true], [12, true], [11, true], [10, true], [9, true]] as const
/** 窄圖只寫名稱，字級也從小的試起，才不會把路線蓋滿。 */
const compactLayouts = [[10, false], [9, false]] as const
type Layout = typeof layouts[number] | typeof compactLayouts[number]

interface Named {
  readonly kind: 'settlement' | 'entrance' | 'area'
  readonly mapId: string
  readonly name: string
  readonly levels?: Levels
  readonly at: Tile
}

const centre = ({ x, y, width, height }: Rect): Tile => ({ x: x + (width - 1) / 2, y: y + (height - 1) / 2 })

const linesOf = ({ name, levels }: Named, folded: boolean) => !levels ? [name] : folded ? [name, levelText(levels)] : [name + ' ' + levelText(levels)]

/** 中日韓字與破折號佔一個字寬，其餘抓寬一點，框寧可大不可小。 */
const textWidth = (text: string, font: number) => Array.from(text).reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2000 ? 1 : .64), 0) * font

const sizeOf = (named: Named, [font, folded]: Layout) => {
  const lines = linesOf(named, folded)
  return { width: Math.ceil(Math.max(...lines.map(line => textWidth(line, font)))) + 8, height: lines.length * (font + 2) + 3 }
}

const square = (at: { x: number; y: number }, size: number): Rect => ({ x: at.x - size / 2, y: at.y - size / 2, width: size, height: size })

function project(continent: Continent, scale: number, width: number, height: number, here?: Tile) {
  const left = (width - continent.width * scale) / 2
  const top = (height - continent.height * scale) / 2
  const point = ({ x, y }: Tile) => ({ x: left + (x + .5) * scale, y: top + (y + .5) * scale })
  const doorSize = Math.min(12, Math.max(7, scale * 4))
  const doors = continent.entrances.flatMap(entrance => entrance.doors.map(at => ({ ...entrance, at, box: square(point(at), doorSize) })))
  let self: Rect | undefined
  if (here) {
    // 站在門口時自己會蓋住入口記號，往旁邊挪一個記號的距離。
    const at = point(here)
    const size = Math.min(18, Math.max(11, scale * 6))
    const shift = (doorSize + size) / 2 + 3
    self = [[0, 0], [0, -shift], [0, shift], [shift, 0], [-shift, 0]]
      .map(([dx, dy]) => square({ x: at.x + dx!, y: at.y + dy! }, size))
      .find(box => doors.every(door => !crowds(box, door.box, 1))) ?? square(at, size)
  }
  return { scale, left, top, point, doors, self }
}

type View = ReturnType<typeof project>

/** 累計格數表：[0] 是官道與小徑，[1] 是任何陸地。 */
export type CoverSums = readonly [Int32Array, Int32Array]

export interface ChartSize {
  readonly width: number
  readonly height: number
  /** 自己所在的大陸格子。 */
  readonly here?: Tile
  /** 窄圖：標籤不帶等級段，同一座場景只標一個門口。 */
  readonly compact?: boolean
}

/** 決定大陸圖在 width×height 像素裡的比例、記號位置，以及每個標籤放哪裡、分幾行。 */
export function layoutContinent(continent: Continent, sums: CoverSums, { width, height, here, compact }: ChartSize) {
  const fit = Math.min((width - 8) / continent.width, (height - 8) / continent.height)
  const full = project(continent, fit, width, height, here)
  const towns: Named[] = continent.settlements.map(s => ({ kind: 'settlement', mapId: s.mapId, name: s.name, at: centre(s.rect) }))
  const labelled = compact ? full.doors.filter((door, i) => full.doors.findIndex(other => other.mapId === door.mapId) === i) : full.doors
  const others: Named[] = [
    ...labelled.map(door => ({ kind: 'entrance' as const, mapId: door.mapId, name: door.name, levels: compact ? undefined : door.levels, at: door.at })),
    ...continent.areas.map(a => ({ kind: 'area' as const, mapId: a.mapId, name: a.name, levels: compact ? undefined : a.levels, at: centre(a.rect) })),
  ]
  const tries: readonly Layout[] = compact ? compactLayouts : layouts
  const names = [...towns, ...others]
  const spots = (view: View, list: readonly Named[], layout: Layout): LabelSpot[] =>
    list.map(named => ({ anchor: view.point(named.at), ...sizeOf(named, layout) }))
  const obstacles = (view: View) => [...view.doors.map(door => door.box), ...view.self ? [view.self] : []]

  /** 橫向的小圖把標籤蓋在地圖上就看不到路線了：改排到兩側，排得下才用。 */
  function columns() {
    if (fit >= columnsBelowScale || width <= height) return undefined
    for (const layout of tries) {
      const reserve = Math.max(...others.map(named => sizeOf(named, layout).width)) + 6
      const scale = Math.min(fit, (width - 2 * reserve) / continent.width)
      if (scale < fit * (layout[1] ? minFoldedScale : 1)) continue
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
    const cells = (sum: Int32Array, box: Rect) => {
      const clamp = (value: number, max: number) => Math.min(max, Math.max(0, Math.round(value)))
      const x0 = clamp((box.x - left) / scale, continent.width), x1 = clamp((box.x + box.width - left) / scale, continent.width)
      const y0 = clamp((box.y - top) / scale, continent.height), y1 = clamp((box.y + box.height - top) / scale, continent.height)
      const row = continent.width + 1
      return sum[y1 * row + x1]! - sum[y0 * row + x1]! - sum[y1 * row + x0]! + sum[y0 * row + x0]!
    }
    // 以格數而不是像素計分：圖越小、同一個框蓋掉的格越多，標籤就越往留白走。
    const penalty = (box: Rect) => cells(sums[0], box) * routeCoverCost + cells(sums[1], box) * landCoverCost
    for (const layout of tries) {
      // 直向的圖上下留白多，引線有地方繞開別的標籤。
      const boxes = placeLabels(spots(full, names, layout), { width, height }, obstacles(full), penalty, height > width)
      if (boxes) return { view: full, layout, boxes }
    }
    // 圖表區小到連最小字級都排不下時只畫地圖，名稱仍在右側清單。
    return { view: full, layout: tries[0]!, boxes: [] as Rect[] }
  }

  const { view, layout: [font, folded], boxes } = columns() ?? around()
  return { view, font, labels: boxes.map((box, i) => ({ ...names[i]!, box, lines: linesOf(names[i]!, folded) })) }
}
