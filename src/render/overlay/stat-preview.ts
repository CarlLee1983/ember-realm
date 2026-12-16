import type { ClassDef } from '../../data/classes'
import { derivedStatKeys, nextThreshold, type AttributeKey, type DerivedStats } from '../../core/character'
import { el } from './dom'
import { statLabels } from './labels'

/** 全部衍生數值的清單；testIdPrefix 讓同時開著的視窗（例如角色資訊與重置彈出層）各有自己的測試識別。 */
export function createStatList(testIdPrefix: string): { readonly element: HTMLElement; update(derived: DerivedStats): void } {
  const cells = derivedStatKeys.map(key => ({ key, value: el('dd', { 'data-testid': `${testIdPrefix}stat-${key}` }) }))
  const element = el('dl', { class: 'stats' }, ...cells.flatMap(({ key, value }) => [el('dt', {}, statLabels[key]), value]))
  return {
    element,
    update(derived) {
      for (const { key, value } of cells) value.textContent = String(derived[key])
    },
  }
}

/** 屬性距下一個門檻的提示：還差幾點、到了哪些數值會變動；門檻由核心的 nextThreshold 查，畫面不讀斷點表。 */
export function createThresholdHint(testId: string, classDef: ClassDef): { readonly element: HTMLElement; update(attribute: AttributeKey, value: number): void } {
  const element = el('span', { class: 'hint', 'data-testid': testId })
  return {
    element,
    update(attribute, value) {
      const next = nextThreshold(attribute, value, classDef)
      element.textContent = next ? `再 ${next.at - value} 點：${next.stats.map(stat => statLabels[stat]).join('、')}` : '已沒有更高的門檻'
    },
  }
}
