import type { ClassDef } from '../../data/classes'
import {
  attributeKeys,
  deriveStats,
  derivedStatKeys,
  mapAttributes,
  type AttributeKey,
  type Attributes,
  type DerivedStats,
} from '../../core/character'
import { button, el } from './dom'
import { attributeLabels, statLabels } from './labels'

export interface AllocatorOptions {
  /** 分配前的屬性。 */
  readonly base: Attributes
  readonly level: number
  readonly classDef: ClassDef
  /** 可分配的總點數。 */
  readonly budget: number
  /** 單項屬性分配後的上限。 */
  readonly capOf: (key: AttributeKey) => number
  /** false 時只顯示數值，不出現 +/− 按鈕。 */
  readonly editable: boolean
  readonly remainingLabel: string
  /** 沿用的預覽分配；總和超過 budget 時不採用。 */
  readonly initial?: Attributes
  readonly onChange: () => void
}

export interface Allocator {
  readonly element: HTMLElement
  /** 目前預覽中的分配量，確認時送進核心。 */
  points(): Attributes
  remaining(): number
}

/** 屬性 +/− 與衍生數值預覽；預覽用核心的 deriveStats，不在畫面重寫公式。 */
export function createAllocator(options: AllocatorOptions): Allocator {
  const { base, level, classDef, budget, capOf, editable, remainingLabel, initial, onChange } = options
  const fits = initial !== undefined && attributeKeys.reduce((sum, key) => sum + initial[key], 0) <= budget
  let pending = initial && fits ? initial : mapAttributes(() => 0)

  const total = (key: AttributeKey) => base[key] + pending[key]
  const remaining = () => budget - attributeKeys.reduce((sum, key) => sum + pending[key], 0)

  function adjust(key: AttributeKey, delta: number) {
    pending = mapAttributes(other => pending[other] + (other === key ? delta : 0))
    refresh()
    onChange()
  }

  const remainingValue = el('span', { 'data-testid': 'remaining' })
  const rows = attributeKeys.map(key => {
    const value = el('span', { class: 'value', 'data-testid': `attribute-${key}` })
    const minus = editable ? button('−', `減少${attributeLabels[key]}`, () => adjust(key, -1)) : null
    const plus = editable ? button('+', `增加${attributeLabels[key]}`, () => adjust(key, 1)) : null
    const item = el('li', {}, el('span', { class: 'label' }, attributeLabels[key]), ...(minus && plus ? [minus, value, plus] : [value]))
    return { key, value, minus, plus, item }
  })
  const stats = derivedStatKeys.map(key => {
    const value = el('dd', { 'data-testid': `stat-${key}` })
    return { key, value, entries: [el('dt', {}, statLabels[key]), value] }
  })

  function refresh() {
    remainingValue.textContent = String(remaining())
    for (const { key, value, minus, plus } of rows) {
      value.textContent = String(total(key))
      if (minus) minus.disabled = pending[key] === 0
      if (plus) plus.disabled = remaining() === 0 || total(key) >= capOf(key)
    }
    const derived: DerivedStats = deriveStats(mapAttributes(total), level, classDef)
    for (const { key, value } of stats) value.textContent = String(derived[key])
  }

  const element = el(
    'div',
    { class: 'allocator' },
    el('p', { class: 'remaining' }, `${remainingLabel} `, remainingValue),
    el('ul', { class: 'attributes' }, ...rows.map(row => row.item)),
    el('dl', { class: 'stats' }, ...stats.flatMap(stat => stat.entries)),
  )
  refresh()

  return { element, points: () => pending, remaining }
}
