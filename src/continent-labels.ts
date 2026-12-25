import { overlaps, type Rect } from './core/map'

export interface LabelSpot {
  /** 標籤要指的那一點。 */
  readonly anchor: { readonly x: number; readonly y: number }
  readonly width: number
  readonly height: number
}

const gap = 2
const step = 3
/** 框離指到的點超過這麼遠才拉引線。 */
export const leaderFrom = 5
/** 引線穿過別的標籤的代價：比圖表上任何距離都貴，只有無處可放時才接受。 */
const crossingCost = 10_000
const attempts = 8

/** 兩個框相距不到 space 就算撞在一起。 */
export const crowds = (a: Rect, b: Rect, space: number) =>
  overlaps({ x: a.x - space, y: a.y - space, width: a.width + space * 2, height: a.height + space * 2 }, b)

/** 框上離某點最近的位置，引線接到這裡。 */
export const nearestOn = (box: Rect, point: { x: number; y: number }) => ({
  x: Math.min(Math.max(point.x, box.x), box.x + box.width),
  y: Math.min(Math.max(point.y, box.y), box.y + box.height),
})

/**
 * 小圖用的排法：標籤分左右兩欄排在地圖外側，欄內照指到的點由上而下，引線才不會互相打結。
 * edges 是左欄右緣與右欄左緣；任一欄排不下就回 undefined。
 */
export function stackColumns(spots: readonly LabelSpot[], edges: { left: number; right: number }, height: number): Rect[] | undefined {
  const byX = spots.map((_, i) => i).sort((a, b) => spots[a]!.anchor.x - spots[b]!.anchor.x)
  const boxes: Rect[] = []
  for (const [side, column] of [byX.slice(0, Math.ceil(byX.length / 2)), byX.slice(Math.ceil(byX.length / 2))].entries()) {
    column.sort((a, b) => spots[a]!.anchor.y - spots[b]!.anchor.y)
    const tops: number[] = []
    let next = 1
    for (const i of column) {
      const top = Math.max(next, spots[i]!.anchor.y - spots[i]!.height / 2)
      tops.push(top)
      next = top + spots[i]!.height + gap
    }
    // 往下推過頭的再由底部往回收。
    let limit = height - 1
    for (let n = column.length - 1; n >= 0; n--) {
      const i = column[n]!
      const { width, height: tall } = spots[i]!
      const y = Math.min(tops[n]!, limit - tall)
      if (y < 0) return undefined
      boxes[i] = { x: side ? edges.right : edges.left - width, y, width, height: tall }
      limit = y - gap
    }
  }
  return boxes
}

type Point = { x: number; y: number }

/** 線段有沒有穿過框的內部（沿 x、y 兩軸裁切線段，剩得下就是有）。 */
function crosses([from, to]: readonly [Point, Point], box: Rect) {
  let enter = 0
  let leave = 1
  for (const [start, span, low, size] of [[from.x, to.x - from.x, box.x, box.width], [from.y, to.y - from.y, box.y, box.height]] as const) {
    if (!span) {
      if (start <= low || start >= low + size) return false
      continue
    }
    const a = (low - start) / span, b = (low + size - start) / span
    enter = Math.max(enter, Math.min(a, b))
    leave = Math.min(leave, Math.max(a, b))
  }
  return enter < leave
}

/** 照 spots 的順序一個個放；untangle 時另外避開引線與標籤的交疊，tangled 是最後仍交疊的那幾個。 */
function place(spots: readonly LabelSpot[], chart: { width: number; height: number }, obstacles: readonly Rect[], penalty: (box: Rect) => number, untangle: boolean) {
  const taken = [...obstacles]
  const placed: Rect[] = []
  const leaders: (readonly [Point, Point])[] = []
  const tangled: number[] = []
  for (const [n, { anchor, width, height }] of spots.entries()) {
    let best: Rect | undefined
    let lowest = Infinity
    for (let y = 1; y + height <= chart.height - 1; y += step) {
      for (let x = 1; x + width <= chart.width - 1; x += step) {
        const box = { x, y, width, height }
        const near = nearestOn(box, anchor)
        const distance = Math.hypot(near.x - anchor.x, near.y - anchor.y)
        if (distance >= lowest) continue
        let cost = distance + penalty(box)
        if (cost >= lowest || taken.some(other => crowds(box, other, gap))) continue
        if (untangle) {
          const crossings = leaders.filter(leader => crosses(leader, box)).length
            + (distance > leaderFrom ? placed.filter(other => crosses([anchor, near], other)).length : 0)
          cost += crossings * crossingCost
          if (cost >= lowest) continue
        }
        best = box
        lowest = cost
      }
    }
    if (!best) return undefined
    if (lowest >= crossingCost) tangled.push(n)
    placed.push(best)
    taken.push(best)
    const end = nearestOn(best, anchor)
    if (Math.hypot(end.x - anchor.x, end.y - anchor.y) > leaderFrom) leaders.push([anchor, end])
  }
  return { boxes: placed, tangled }
}

/**
 * 依序替每個標籤找位置：不壓到圖表邊界、標記與已放好的標籤，其中離指到的點越近、蓋掉的重要內容（penalty）越少越好。
 * 有任何一個放不下就回 undefined，由呼叫端換小一點的排法重來。
 * untangle 時引線盡量不穿過別的標籤：交疊的那幾個挪到最前面重排，取交疊最少的一次。
 */
export function placeLabels(spots: readonly LabelSpot[], chart: { width: number; height: number }, obstacles: readonly Rect[], penalty: (box: Rect) => number, untangle = false): Rect[] | undefined {
  let order = spots.map((_, i) => i)
  let best: Rect[] | undefined
  let fewest = Infinity
  for (let attempt = 0; attempt < attempts; attempt++) {
    const result = place(order.map(i => spots[i]!), chart, obstacles, penalty, untangle)
    if (!result) break
    if (result.tangled.length < fewest) {
      fewest = result.tangled.length
      const boxes: Rect[] = []
      order.forEach((i, n) => { boxes[i] = result.boxes[n]! })
      best = boxes
    }
    if (!result.tangled.length) break
    const first = result.tangled.map(n => order[n]!)
    order = [...first, ...order.filter(i => !first.includes(i))]
  }
  return best
}
