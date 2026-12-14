import type { Game } from '../../core/game'
import type { Rates } from '../../core/rates'
import { rateRules } from '../../data/rates'
import { rejectMessages } from './labels'
import { button, el } from './dom'

const rateLabels: Readonly<Record<keyof Rates, string>> = { exp: '經驗倍率', gold: '金幣倍率', drop: '掉寶倍率' }

/** 倍率的三個下拉選單加「全部設為 1」；選了就立即套用，被拒的原因顯示在 message。 */
export function createRatesField(game: Game, message: HTMLElement): HTMLElement {
  const selects = (Object.keys(rateLabels) as (keyof Rates)[]).map(key => {
    const select = el('select', { 'aria-label': rateLabels[key] })
    select.addEventListener('change', () => {
      const result = game.dispatch({ type: 'set-rates', [key]: Number(select.value) })
      message.textContent = result.ok ? '' : rejectMessages[result.reason]
      sync()
    })
    return { key, select }
  })

  /** 下拉選單顯示目前的倍率；存檔裡不在選項內的值（例如匯入的）臨時補一個選項。 */
  function sync() {
    const { rates } = game.snapshot()
    for (const { key, select } of selects) {
      const steps = rateRules.steps.includes(rates[key]) ? [...rateRules.steps] : [...rateRules.steps, rates[key]].sort((a, b) => a - b)
      select.replaceChildren(...steps.map(step => el('option', { value: String(step) }, `${step} 倍`)))
      select.value = String(rates[key])
    }
  }

  sync()
  const reset = button('全部設為 1', '全部倍率設為 1', () => {
    game.dispatch({ type: 'set-rates', exp: 1, gold: 1, drop: 1 })
    sync()
  })
  return el('div', { class: 'rates-field' }, ...selects.map(({ key, select }) => el('label', {}, rateLabels[key], select)), reset)
}
