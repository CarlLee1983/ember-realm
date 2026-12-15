import type { RecoveryRecord } from '../../core/recovery'
import type { Game } from '../../core/game'
import { button, el } from './dom'
import { windowHeader } from './live-window'
import { createServiceWindow, type ServiceWindow } from './service-window'

/** 剩餘時間以分鐘顯示（進位），視窗才不會每秒重建而閃爍。 */
const minutesLeft = (record: RecoveryRecord) => Math.ceil(record.remainingMs / 60_000)

function recordRow(record: RecoveryRecord, gold: number, restore: (id: number) => void): HTMLElement {
  const action = button('復原', `復原 ${record.expLost} 點經驗`, () => restore(record.id))
  action.disabled = record.price > gold
  return el(
    'li',
    { 'data-testid': 'recovery-record', 'data-record-id': String(record.id) },
    `損失 ${record.expLost} 點經驗（${record.level} 級時）　${record.price} 金幣　剩 ${minutesLeft(record)} 分鐘`,
    action,
  )
}

/** 祭司視窗：經驗復原區（最多 3 筆紀錄，單擊生效、金幣不足的列停用）。 */
export function createPriestWindow(root: HTMLElement, game: Game): ServiceWindow {
  return createServiceWindow(root, game, {
    key: ({ character, inventory }, _npc, message) => JSON.stringify([character?.recoveryRecords.map(record => [record.id, record.price, minutesLeft(record)]), inventory.gold, message]),
    build: ({ character, inventory }, npc, message, run, close) => {
      const records = character?.recoveryRecords ?? []
      return el(
        'section',
        { class: 'window service-window priest-window', role: 'dialog', 'aria-label': '祭司' },
        windowHeader(npc.name, close),
        el('dl', { class: 'info' }, el('dt', {}, '金幣'), el('dd', { 'data-testid': 'priest-gold' }, String(inventory.gold))),
        el('p', { class: 'message', role: 'status' }, message),
        el('h3', {}, '經驗復原'),
        el(
          'ul',
          { class: 'items', 'data-testid': 'recovery-records' },
          ...(records.length > 0 ? records.map(record => recordRow(record, inventory.gold, id => run({ type: 'restore-experience', recordId: id }))) : [el('li', { class: 'empty' }, '目前沒有可以復原的經驗損失。')]),
        ),
      )
    },
  })
}
