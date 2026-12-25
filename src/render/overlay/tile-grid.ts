import { el } from './dom'

const columnsOf = (grid: HTMLElement) => getComputedStyle(grid).gridTemplateColumns.split(' ').length

/** 方向鍵在格子間要移動幾格；不是方向鍵時為 undefined。 */
export function arrowStep(grid: HTMLElement, key: string): number | undefined {
  const columns = columnsOf(grid)
  return new Map([['ArrowLeft', -1], ['ArrowRight', 1], ['ArrowUp', -columns], ['ArrowDown', columns]]).get(key)
}

/** 補滿可視範圍與最後一列需要的格數。 */
export function gridCapacity(grid: HTMLElement, filled: number): number {
  const { gridAutoRows, rowGap, paddingTop, paddingBottom } = getComputedStyle(grid)
  const columns = columnsOf(grid)
  const gap = parseFloat(rowGap) || 0
  const inner = grid.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom)
  const visible = Math.floor((inner + gap) / (parseFloat(gridAutoRows) + gap)) || 0
  return columns * Math.max(visible, Math.ceil(filled / columns))
}

/** 讓格子區的子節點照 nodes 排列。位置沒變的節點不動，焦點與按到一半的點擊才留得住。 */
export function arrange(grid: HTMLElement, nodes: readonly HTMLElement[]) {
  const keep = new Set<Element>(nodes)
  for (const child of Array.from(grid.children)) if (!keep.has(child)) child.remove()
  nodes.forEach((node, index) => { if (grid.children[index] !== node) grid.insertBefore(node, grid.children[index] ?? null) })
}

export const emptyTile = () => el('span', { class: 'fb-tile', 'aria-hidden': 'true' })

/** 左側視窗滑過格子時的提示：資訊卡沒開就放在視窗外側，否則放在格子上方。 */
export function createTileTip(panel: HTMLElement, id: string, cardOpen: () => boolean) {
  const tip = el('div', { class: 'fb-tip', role: 'tooltip', id })
  let anchor: HTMLElement | undefined

  function hide() {
    anchor?.removeAttribute('aria-describedby')
    anchor = undefined
    tip.remove()
  }

  function show(tile: HTMLElement, ...content: Node[]) {
    hide()
    tip.replaceChildren(...content)
    anchor = tile
    tile.setAttribute('aria-describedby', id)
    panel.append(tip)
    const cell = tile.getBoundingClientRect()
    const { width, height } = tip.getBoundingClientRect()
    const beside = panel.getBoundingClientRect().right + 8
    const side = !cardOpen() && beside + width <= innerWidth - 6
    const above = cell.top - height - 8
    const top = side ? cell.top + (cell.height - height) / 2 : above >= 6 ? above : cell.bottom + 8
    tip.style.left = (side ? beside : Math.min(innerWidth - width - 6, cell.left)) + 'px'
    tip.style.top = Math.max(6, Math.min(innerHeight - height - 6, top)) + 'px'
  }

  /** 捲動或補位後格子會移到游標下，等游標實際移動才預覽。 */
  function bind(tile: HTMLElement, peek: () => void) {
    tile.onmousemove = () => { if (anchor !== tile) peek() }
    tile.onfocus = peek
    tile.onmouseleave = tile.onblur = () => { if (anchor === tile) hide() }
  }

  return { show, hide, bind }
}
