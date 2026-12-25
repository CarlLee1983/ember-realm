export interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface LabelSpot {
  /** 標籤要指的那一點。 */
  readonly anchor: { readonly x: number; readonly y: number }
  readonly width: number
  readonly height: number
}

const gap = 2
const step = 3

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap

/** 框上離某點最近的位置，引線接到這裡。 */
export const nearestOn = (box: Box, point: { x: number; y: number }) => ({
  x: Math.min(Math.max(point.x, box.x), box.x + box.width),
  y: Math.min(Math.max(point.y, box.y), box.y + box.height),
})

/**
 * 小圖用的排法：標籤分左右兩欄排在地圖外側，欄內照指到的點由上而下，引線才不會互相打結。
 * edges 是左欄右緣與右欄左緣；任一欄排不下就回 undefined。
 */
export function stackColumns(spots: readonly LabelSpot[], edges: { left: number; right: number }, height: number): Box[] | undefined {
  const byX = spots.map((_, i) => i).sort((a, b) => spots[a]!.anchor.x - spots[b]!.anchor.x)
  const boxes: Box[] = []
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

/**
 * 依序替每個標籤找位置：不壓到圖表邊界、標記與已放好的標籤，其中離指到的點越近、蓋掉的重要內容（penalty）越少越好。
 * 有任何一個放不下就回 undefined，由呼叫端換小一點的排法重來。
 */
export function placeLabels(spots: readonly LabelSpot[], chart: { width: number; height: number }, obstacles: readonly Box[], penalty: (box: Box) => number): Box[] | undefined {
  const taken = [...obstacles]
  const placed: Box[] = []
  for (const { anchor, width, height } of spots) {
    let best: Box | undefined
    let lowest = Infinity
    for (let y = 1; y + height <= chart.height - 1; y += step) {
      for (let x = 1; x + width <= chart.width - 1; x += step) {
        const box = { x, y, width, height }
        const near = nearestOn(box, anchor)
        const distance = Math.hypot(near.x - anchor.x, near.y - anchor.y)
        if (distance >= lowest) continue
        const cost = distance + penalty(box)
        if (cost >= lowest || taken.some(other => overlaps(box, other))) continue
        best = box
        lowest = cost
      }
    }
    if (!best) return undefined
    placed.push(best)
    taken.push(best)
  }
  return placed
}
