import type { Game } from '../../core/game'
import type { HireOffer } from '../../core/hiring'
import { button, el } from './dom'
import { hireBlockedLabels, hireStanceLabels } from './labels'
import { windowHeader } from './live-window'
import { createServiceWindow, type ServiceWindow } from './service-window'

/** 剩餘時間以分鐘顯示（進位），視窗才不會每秒重建而閃爍。 */
const minutes = (ms: number) => Math.ceil(ms / 60_000)

const rangeNote = ({ stance, range }: HireOffer) => (stance === 'ranged' ? `（射程 ${range}）` : '')

/** 金幣不足時寫出差額，其餘照原因的說法。 */
const blockedText = ({ blocked, price }: HireOffer, gold: number) =>
  blocked === null ? '' : hireBlockedLabels[blocked] + (blocked === 'insufficient-gold' ? `，還差 ${price - gold}` : '')

function offerRow(offer: HireOffer, gold: number, run: (id: string) => void): HTMLElement {
  const action = button(offer.renewal ? '續約' : '雇用', `${offer.renewal ? '續約' : '雇用'}${offer.name}`, () => run(offer.id))
  action.disabled = offer.blocked !== null
  return el(
    'li',
    { 'data-testid': 'hire-offer', 'data-offer-id': offer.id },
    el('span', { class: 'item-name' }, offer.name),
    el('span', { class: 'kind' }, `${hireStanceLabels[offer.stance]}${rangeNote(offer)}`),
    el('span', { class: 'weight' }, `${offer.minLevel} 級　${offer.price} 金幣　契約 ${minutes(offer.durationMs)} 分鐘　佔 ${offer.slots} 格`),
    action,
    el('span', { class: 'empty', 'data-testid': 'hire-blocked' }, blockedText(offer, gold)),
  )
}

/**
 * 招募官視窗（左槽的服務視窗）：頂端是目前的傭兵與剩餘分鐘，下面每個條目一列，
 * 同種的按鈕是「續約」，不能雇用的列停用並寫原因；成交與拒絕都走核心的 hire 指令。
 */
export function createRecruiterWindow(root: HTMLElement, game: Game): ServiceWindow {
  return createServiceWindow(root, game, {
    key: ({ inventory, companions, companionSlots }, npc, message) =>
      JSON.stringify([npc.hires, inventory.gold, companionSlots, companions.filter(companion => companion.hireId !== null).map(companion => [companion.name, companion.remainingMs === null ? null : minutes(companion.remainingMs)]), message]),
    build: ({ inventory, companions, companionSlots }, npc, message, run, close) => {
      const hired = companions.find(companion => companion.hireId !== null)
      return el(
        'section',
        { class: 'window service-window desk-window recruiter-window', role: 'dialog', 'aria-label': '招募官' },
        windowHeader(npc.name, close),
        el('div', { class: 'desk-pane' },
          el(
            'dl',
            { class: 'info' },
            el('dt', {}, '金幣'),
            el('dd', { 'data-testid': 'recruiter-gold' }, String(inventory.gold)),
            el('dt', {}, '名額'),
            el('dd', { 'data-testid': 'recruiter-slots' }, `${companionSlots.used} / ${companionSlots.total}`),
            el('dt', {}, '目前傭兵'),
            el('dd', { 'data-testid': 'recruiter-current' }, hired ? `${hired.name}（剩 ${hired.remainingMs === null ? '—' : minutes(hired.remainingMs)} 分鐘）` : '沒有'),
          ),
          el('h3', {}, '傭兵契約'),
          el('ul', { class: 'items', 'data-testid': 'hire-offers' }, ...npc.hires.map(offer => offerRow(offer, inventory.gold, entryId => run({ type: 'hire', entryId })))),
        ),
        el('p', { class: 'message', role: 'status' }, message),
      )
    },
  })
}
