import type { Game } from '../../core/game'
import { hotbarPageSize, type HotbarEntry } from '../../core/hotbar'
import { button, el } from './dom'
import { rejectMessages } from './labels'

/** 「設到快捷欄」：下拉選一格再按鈕；結果文字（成功或被拒的原因）交給 report。 */
export function hotbarAssign(game: Game, entry: HotbarEntry, name: string, report: (message: string) => void): HTMLElement[] {
  const select = el(
    'select',
    { 'aria-label': `${name}要設到的快捷欄格` },
    ...Array.from({ length: hotbarPageSize }, (_, slot) => el('option', { value: String(slot) }, String(slot + 1))),
  )
  const assign = button('設到快捷欄', `把${name}設到快捷欄`, () => {
    const slot = Number(select.value)
    const result = game.dispatch({ type: 'set-hotbar', slot, entry })
    report(result.ok ? `已把${name}設到快捷欄第 ${slot + 1} 格` : rejectMessages[result.reason])
  })
  return [select, assign]
}
