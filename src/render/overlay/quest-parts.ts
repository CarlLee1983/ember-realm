import type { Command } from '../../core/game'
import type { QuestSnapshot } from '../../core/quest-state'
import { confirmDialog } from './confirm-dialog'
import { button, el } from './dom'
import { itemName } from './item-parts'

/** 目標與目前進度，例如「擊殺 灰燼甲蟲　1／2」；完成的任務進度等於需要的量。 */
export const objectiveLine = ({ objective, progress, required }: QuestSnapshot) =>
  el('span', { class: 'objective', 'data-testid': 'quest-objective' }, `${objective.kind === 'collect' ? '收集' : '擊殺'} ${objective.name}　${progress}／${required}`)

/** 獎勵列：道具名稱（帶圖示與稀有度色）與數量。 */
export const rewardLine = ({ rewards }: QuestSnapshot) =>
  el('span', { class: 'rewards', 'data-testid': 'quest-rewards' }, '獎勵：', ...rewards.flatMap(({ item, quantity }, index) => [...(index > 0 ? ['、'] : []), itemName(item, quantity)]))

/** 放棄是不可逆的（清掉進度與任務道具），先彈確認，確認了才送 abandon-quest。 */
export function abandonButton(root: HTMLElement, quest: QuestSnapshot, run: (command: Command) => void): HTMLButtonElement {
  return button('放棄', `放棄${quest.name}`, () =>
    confirmDialog(root, {
      label: '確認放棄任務',
      text: `放棄「${quest.name}」會清掉目前的進度與任務道具，之後可以重新接取。確定要放棄嗎？`,
      onConfirm: () => run({ type: 'abandon-quest', questId: quest.id }),
    }),
  )
}
