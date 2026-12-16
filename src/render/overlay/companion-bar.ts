import type { CompanionOrder } from '../../core/companions'
import type { CompanionSnapshot } from '../../core/companion-snapshot'
import type { Game } from '../../core/game'
import { monsterIcon } from '../art'
import { companionTargeting, type CompanionTarget } from '../companion-targeting'
import { confirmDialog } from './confirm-dialog'
import { button, el } from './dom'
import { artIcon } from './item-parts'
import { rejectMessages } from './labels'

/** 點選模式中提示怎麼選與怎麼取消，否則顯示上一個指令被拒的原因。 */
const hintOf = (message: string) => (companionTargeting.pending() === null ? message : '點選要攻擊的怪物（Esc 取消）')

/** 剩餘時間以分鐘顯示（進位），同伴列才不會每秒重建而閃爍。 */
const minutes = (ms: number) => Math.ceil(ms / 60_000)

/** 同伴列占用的高度加上與下方視窗的間隔，寫進這個 CSS 變數，左槽視窗的上緣與最大高度據此下移。 */
const heightVariable = '--companion-bar-height'
const gapBelow = 8

interface Row {
  readonly element: HTMLElement
  /** 就地更新每一步都在變的數值（HP 條與護盾），不重建按鈕。 */
  refresh(companion: CompanionSnapshot): void
}

/**
 * 同伴列（DOM 常駐、不是視窗）：畫布左上角，標頭是名額「已用／總額」，每個同伴一列（圖示、名稱、HP 條與增益護盾、剩餘分鐘、
 * 跟隨／攻擊／待命／解散四個按鈕），兩個以上多一列「全部」；沒有同伴就整個不顯示。指令一律經核心的 companion-command，
 * 解散先彈統一確認元件；攻擊在玩家已鎖定怪物時直接下令，否則進入點選模式（場景處理下一次點擊，Esc 取消）。
 */
export function mountCompanionBar(root: HTMLElement, game: Game): void {
  let panel: HTMLElement | null = null
  let shown = ''
  let message = ''
  let rows: readonly (Row & { readonly id: number })[] = []

  function order(who: CompanionTarget, next: CompanionOrder) {
    companionTargeting.cancel()
    const result = game.dispatch({ type: 'companion-command', companionId: who, order: next })
    message = result.ok ? '' : rejectMessages[result.reason]
  }

  function attack(who: CompanionTarget) {
    const { target } = game.snapshot().player
    if (target !== null) return order(who, { kind: 'attack', monsterId: target })
    message = ''
    companionTargeting.begin(who)
  }

  function dismiss(who: CompanionTarget, name: string) {
    confirmDialog(root, { label: `確認解散${name}`, text: `${name}解散後立刻離開，雇用的契約不退費、召喚的要重新施放。確定要解散嗎？`, onConfirm: () => order(who, { kind: 'dismiss' }) })
  }

  /** 四個指令按鈕；who 是單一同伴編號或 'all'，name 是按鈕名稱裡的對象（同伴名稱或「全部」）。 */
  function commandButtons(who: CompanionTarget, name: string, mode: CompanionSnapshot['mode'] | null, pickingNow: boolean): HTMLElement {
    const withMode = (text: string, active: boolean, onClick: () => void) => {
      const element = button(text, `${text}${name}`, onClick)
      element.setAttribute('aria-pressed', String(active))
      return element
    }
    return el(
      'div',
      { class: 'companion-commands' },
      withMode('跟隨', mode === 'follow', () => order(who, { kind: 'follow' })),
      withMode('攻擊', pickingNow || mode === 'attack', () => attack(who)),
      withMode('待命', mode === 'hold', () => order(who, { kind: 'hold' })),
      button('解散', `解散${name}`, () => dismiss(who, name)),
    )
  }

  function rowOf(companion: CompanionSnapshot): Row & { readonly id: number } {
    const picking = companionTargeting.pending()
    const fill = el('div', { class: 'hp-fill' })
    const hpText = el('span', { class: 'hp-text', 'data-testid': 'companion-hp' })
    const shield = el('span', { class: 'chip shield', 'data-testid': 'companion-shield' })
    const refresh = ({ hp, maxHp, shield: amount }: CompanionSnapshot) => {
      fill.style.width = `${Math.round((hp / maxHp) * 100)}%`
      hpText.textContent = `${hp} / ${maxHp}`
      shield.textContent = `護盾 ${amount}`
    }
    refresh(companion)
    const element = el(
      'div',
      { class: 'companion-row', 'data-testid': 'companion-row', 'data-companion-id': String(companion.id), 'data-mode': companion.mode },
      el(
        'div',
        { class: 'companion-line' },
        artIcon(monsterIcon(companion.art)),
        el('span', { class: 'companion-name', 'data-testid': 'companion-name' }, companion.name),
        ...(companion.remainingMs === null ? [] : [el('span', { class: 'companion-minutes', 'data-testid': 'companion-minutes' }, `剩 ${minutes(companion.remainingMs)} 分鐘`)]),
      ),
      el(
        'div',
        { class: 'companion-line' },
        el('div', { class: 'hp-bar' }, fill, hpText),
        ...companion.buffs.map(buff => el('span', { class: 'chip buff', 'data-testid': 'companion-buff', title: buff.name }, buff.name)),
        ...(companion.shield > 0 ? [shield] : []),
      ),
      commandButtons(companion.id, companion.name, companion.mode, picking === companion.id),
    )
    return { id: companion.id, element, refresh }
  }

  function build({ companions, companionSlots }: { companions: readonly CompanionSnapshot[]; companionSlots: { used: number; total: number } }): HTMLElement {
    rows = companions.map(rowOf)
    const picking = companionTargeting.pending()
    return el(
      'section',
      { class: 'companion-bar', 'aria-label': '同伴列', 'data-testid': 'companion-bar' },
      el('header', {}, el('h2', {}, '同伴'), el('span', { class: 'companion-slots', 'data-testid': 'companion-slots' }, `名額 ${companionSlots.used} / ${companionSlots.total}`)),
      ...(companions.length >= 2 ? [el('div', { class: 'companion-row companion-all', 'data-testid': 'companion-all' }, el('span', { class: 'companion-name' }, '全部'), commandButtons('all', '全部', null, picking === 'all'))] : []),
      el('div', { class: 'companion-list' }, ...rows.map(({ element }) => element)),
      el('p', { class: 'message', role: 'status', 'data-testid': 'companion-message' }, hintOf(message)),
    )
  }

  const keyOf = ({ companions, companionSlots }: { companions: readonly CompanionSnapshot[]; companionSlots: { used: number; total: number } }) =>
    JSON.stringify([
      companions.map(({ id, name, mode, remainingMs, buffs, shield }) => [id, name, mode, remainingMs === null ? null : minutes(remainingMs), buffs.map(buff => buff.skillId), shield > 0]),
      companionSlots,
      companionTargeting.pending(),
      hintOf(message),
    ])

  function setHeight(height: number) {
    const value = `${height}px`
    if (root.style.getPropertyValue(heightVariable) !== value) root.style.setProperty(heightVariable, value)
  }

  function sync() {
    const snapshot = game.snapshot()
    const picking = companionTargeting.pending()
    // 點選模式的對象已經不在了（解散、到期、死亡）就退出。
    if (picking !== null && (snapshot.companions.length === 0 || (picking !== 'all' && !snapshot.companions.some(({ id }) => id === picking)))) companionTargeting.cancel()
    if (snapshot.companions.length === 0) {
      panel?.remove()
      panel = null
      shown = ''
      setHeight(0)
    } else {
      const key = keyOf(snapshot)
      if (!panel || key !== shown) {
        const next = build(snapshot)
        if (panel) panel.replaceWith(next)
        else root.append(next)
        panel = next
        shown = key
        setHeight(panel.offsetHeight + gapBelow)
      } else {
        for (const row of rows) {
          const companion = snapshot.companions.find(({ id }) => id === row.id)
          if (companion) row.refresh(companion)
        }
      }
    }
    requestAnimationFrame(sync)
  }

  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') companionTargeting.cancel()
  })
  sync()
}
