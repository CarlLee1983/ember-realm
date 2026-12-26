import { moveInPack, type PackRef } from '../../core/inventory'
import type { Snapshot } from '../../core/game'

const packMime = 'application/x-ember-pack'

const sameKind = (a: Pick<PackRef, 'itemId' | 'enhancement'>, b: PackRef) => a.itemId === b.itemId && a.enhancement === b.enhancement

/** 把 source 移到 target 之後，原本 chosen 指的那一件是同一種的第幾筆。 */
export function refAfterMove(pack: Snapshot['inventory']['pack'], source: PackRef, target: PackRef | null, chosen: PackRef): PackRef {
  const before = pack.map(({ item, quantity }) => ({ itemId: item.id, enhancement: item.enhancement, quantity }))
  const entry = before.filter(other => sameKind(other, chosen))[chosen.nth]
  const after = moveInPack(before, source, target) ?? before
  return { ...chosen, nth: after.filter(other => sameKind(other, chosen)).indexOf(entry!) }
}

interface Links {
  /** 目前看得到的格子，key 對應格子節點的 data-key。 */
  cells(): readonly { key: string; ref: PackRef }[]
  /** 強化點選、賣單與倉庫存入時不能排序。 */
  blocked(): boolean
  /** to 為 null 是移到最後。 */
  move(item: PackRef, to: PackRef | null): void
  report(text: string): void
}

/** 背包格子之間拖放排序。事件掛在格子區上，拖到一半格子更新也收得到。 */
export function bagReorder(grid: HTMLElement, { cells, blocked, move, report }: Links) {
  let dragged: { ref: PackRef; same: number } | undefined
  const sameAs = (item: PackRef) => cells().filter(({ ref }) => sameKind(ref, item)).length
  const tileOf = (event: DragEvent) => {
    if (!dragged || blocked() || !event.dataTransfer?.types.includes(packMime) || !(event.target instanceof Element)) return
    return event.target.closest<HTMLElement>('.fb-tile') ?? undefined
  }
  const unmark = () => grid.querySelector('[data-drop]')?.removeAttribute('data-drop')

  grid.addEventListener('dragover', event => {
    const tile = tileOf(event)
    if (!tile) return
    event.preventDefault()
    unmark()
    tile.dataset.drop = 'true'
  })
  grid.addEventListener('dragleave', unmark)
  grid.addEventListener('dragend', unmark)
  grid.addEventListener('drop', event => {
    const tile = tileOf(event)
    unmark()
    if (!tile || !dragged) return
    event.preventDefault()
    const { ref, same } = dragged
    dragged = undefined
    // 同一種道具少了一件，第幾件就指不準了。
    if (sameAs(ref) < same) return report('背包內容變了，請再拖一次')
    const to = cells().find(({ key }) => key === tile.dataset.key)?.ref ?? null
    // 放回原位多半是手滑，不算排序。
    if (to && sameKind(to, ref) && to.nth === ref.nth) return
    move(ref, to)
  })

  return function start(event: DragEvent, ref: PackRef) {
    dragged = { ref, same: sameAs(ref) }
    event.dataTransfer?.setData(packMime, '')
  }
}
