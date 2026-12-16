import type { Game } from '../../core/game'
import { hotbarPageSize, hotbarSize, type HotbarEntry } from '../../core/hotbar'
import { describeSlot } from '../hotbar-page'
import { button, el } from './dom'
import { rejectMessages } from './labels'

/** 下拉選單裡一格的文字：第一頁寫數字鍵（1 到 8），之後的頁寫「頁碼-數字鍵」。 */
const optionLabel = (slot: number) => (slot < hotbarPageSize ? String(slot + 1) : `${Math.floor(slot / hotbarPageSize) + 1}-${(slot % hotbarPageSize) + 1}`)

/** 「設到快捷欄」：下拉選一格（全部兩頁）再按鈕；結果文字（成功或被拒的原因）交給 report。 */
export function hotbarAssign(game: Game, entry: HotbarEntry, name: string, report: (message: string) => void): HTMLElement[] {
  const select = el(
    'select',
    { 'aria-label': `${name}要設到的快捷欄格` },
    ...Array.from({ length: hotbarSize }, (_, slot) => el('option', { value: String(slot) }, optionLabel(slot))),
  )
  const assign = button('設到快捷欄', `把${name}設到快捷欄`, () => {
    const slot = Number(select.value)
    const result = game.dispatch({ type: 'set-hotbar', slot, entry })
    report(result.ok ? `已把${name}設到快捷欄${describeSlot(slot)}` : rejectMessages[result.reason])
  })
  return [select, assign]
}
