import { button, el } from './dom'
import './quantity-field.css'

export interface QuantityField {
  node: HTMLElement
  /** 值改變時（打字或按按鈕）發出 input 事件。 */
  input: HTMLInputElement
  /** 框內可以停焦點的控制項，依畫面順序。 */
  stops: readonly (HTMLInputElement | HTMLButtonElement)[]
  /** 不是整數字串時為 NaN；範圍由呼叫端判斷。 */
  count(): number
  set(value: number): void
  /** 依目前的值與上限停用按鈕。 */
  paint(): void
}

/** 數量輸入：減、輸入框、加、全部。上限每次向 max 查，持有數變了按鈕也跟著變。 */
export function quantityField(max: () => number): QuantityField {
  const input = el('input', { type: 'number', 'aria-label': '數量', min: '1', step: '1', value: '1' })
  const count = () => /^\d+$/.test(input.value) ? Number(input.value) : NaN
  const set = (value: number) => {
    input.value = String(value)
    input.dispatchEvent(new Event('input'))
  }
  const less = button('−', '減少數量', () => set(Math.max(1, (count() || 1) - 1)))
  const more = button('+', '增加數量', () => set((count() || 0) + 1))
  const all = button('全部', '選取全部數量', () => set(max()))
  return {
    node: el('div', { class: 'ic-count' }, less, input, more, all),
    input,
    stops: [less, input, more, all],
    count,
    set,
    paint() {
      const quantity = count()
      const limit = max()
      less.disabled = quantity <= 1
      more.disabled = quantity >= limit
      all.disabled = !limit || quantity === limit
    },
  }
}
