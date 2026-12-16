import type { Game, Snapshot } from '../../core/game'
import type { TeleportSource } from '../../core/events'
import type { SettlementSnapshot } from '../../core/snapshot'
import { button, el } from './dom'
import { rejectMessages } from './labels'
import { createLiveWindow, windowHeader } from './live-window'
import { createServiceWindow, type ServiceWindow } from './service-window'

const minutesOf = (ms: number) => Math.ceil(ms / 60_000)

/**
 * 背包裡限時傳送道具的剩餘分鐘（有幾個取剩最久的）；沒有為 null。限時的道具目前只有限時傳送道具，
 * 核心把「是不是傳送道具」放在道具的使用效果上、不進快照，所以這裡以「帶剩餘時間」辨認。
 */
function charmMinutes({ inventory }: Snapshot): number | null {
  const left = inventory.pack.flatMap(({ remainingMs }) => (remainingMs === null ? [] : [remainingMs]))
  return left.length > 0 ? minutesOf(Math.max(...left)) : null
}

function option(settlement: SettlementSnapshot, source: TeleportSource, gold: number, go: (settlementId: string) => void): HTMLElement {
  const short = source === 'teleporter' && settlement.fee > gold
  const action = button('傳送', `傳送到${settlement.name}`, () => go(settlement.id))
  action.disabled = settlement.here || short
  return el(
    'li',
    { 'data-testid': 'teleport-option', 'data-settlement-id': settlement.id, class: settlement.here ? 'disabled' : '' },
    el('span', { class: 'item-name' }, settlement.name),
    settlement.here
      ? el('span', { class: 'note', 'data-testid': 'teleport-here' }, '目前所在')
      : el('span', { class: short ? 'price warn' : 'price', 'data-testid': 'teleport-price' }, source === 'charm' ? '免費' : `${settlement.fee} 金幣`),
    ...(short ? [el('span', { class: 'warn', 'data-testid': 'teleport-short' }, `還差 ${settlement.fee - gold} 金幣`)] : []),
    action,
  )
}

/**
 * 傳送清單的內容，兩個入口（傳送師的對話、限時傳送道具）共用：列出到訪過的據點與傳送費（道具來源免費）；
 * 玩家所在的據點灰顯，傳送師來源金幣不足的列價格標警示並停用按鈕；沒有別的到訪據點時顯示空狀態文字。
 */
function teleportBody({ settlements, inventory }: Snapshot, source: TeleportSource, message: string, header: HTMLElement, go: (settlementId: string) => void): HTMLElement {
  const visited = settlements.filter(settlement => settlement.visited)
  const empty = visited.every(settlement => settlement.here)
  return el(
    'section',
    { class: 'window service-window teleport-window', role: 'dialog', 'aria-label': '傳送' },
    header,
    el('dl', { class: 'info' }, el('dt', {}, '金幣'), el('dd', { 'data-testid': 'teleport-gold' }, String(inventory.gold))),
    el('p', { class: 'message', role: 'status' }, message),
    empty
      ? el('p', { class: 'empty', 'data-testid': 'teleport-empty' }, '還沒有可以傳送的據點：先親自走到別的據點，才能從這裡傳送過去。')
      : el('ul', { class: 'items', 'data-testid': 'teleport-list' }, ...visited.map(settlement => option(settlement, source, inventory.gold, go))),
  )
}

/** 傳送師的視窗：站在傳送師旁邊才開著，走遠了自己關閉（服務視窗的共同行為）。 */
export function createTeleporterWindow(root: HTMLElement, game: Game): ServiceWindow {
  return createServiceWindow(root, game, {
    key: ({ settlements, inventory }, _npc, message) => JSON.stringify([settlements, inventory.gold, message]),
    build: (snapshot, npc, message, run, close) => teleportBody(snapshot, 'teleporter', message, windowHeader(npc.name, close), settlementId => run({ type: 'teleport', settlementId, source: 'teleporter' })),
  })
}

export interface CharmTeleportWindow {
  open(): void
  close(): void
}

/** 限時傳送道具開出的視窗：標題顯示剩餘分鐘，不必靠近傳送師；傳送成功或道具到期就關閉。 */
export function createCharmTeleportWindow(root: HTMLElement, game: Game): CharmTeleportWindow {
  let message = ''
  const live = createLiveWindow(
    root,
    {
      key: () => {
        const snapshot = game.snapshot()
        const left = charmMinutes(snapshot)
        return left === null ? null : JSON.stringify([snapshot.settlements, snapshot.inventory.gold, left, message])
      },
      build: close => {
        const snapshot = game.snapshot()
        const go = (settlementId: string) => {
          const result = game.dispatch({ type: 'teleport', settlementId, source: 'charm' })
          if (result.ok) close()
          else message = rejectMessages[result.reason]
        }
        return teleportBody(snapshot, 'charm', message, windowHeader(`傳送（限時傳送道具剩 ${charmMinutes(snapshot) ?? 0} 分鐘）`, close), go)
      },
    },
    'left',
  )
  return {
    open() {
      message = ''
      live.open()
    },
    close: live.close,
  }
}
