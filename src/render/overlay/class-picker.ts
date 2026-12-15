import type { ClassDef, Classes } from '../../data/classes'
import type { Skills } from '../../data/skills'
import type { WeaponTypes } from '../../data/weapons'
import { attributeKeys } from '../../core/character'
import { el } from './dom'
import { armorMaterialLabels, attributeLabels } from './labels'

export interface ClassPickerData {
  readonly classes: Classes
  readonly skills: Skills
  readonly weaponTypes: WeaponTypes
}

/** 成長評級：和所有職業的最高級成長比，最高為「高」、最低為「低」、其餘為「中」；數值全來自職業資料，畫面不寫死門檻。 */
function growthRating(value: number, all: readonly number[]): string {
  if (value === Math.max(...all)) return '高'
  return value === Math.min(...all) ? '低' : '中'
}

function detailRows(classDef: ClassDef, { classes, skills, weaponTypes }: ClassPickerData): [string, string][] {
  const all = Object.values(classes)
  const lastHp = (def: ClassDef) => def.hpGrowth.at(-1)?.[1] ?? 0
  const lastMp = (def: ClassDef) => def.mpGrowth.at(-1)?.[1] ?? 0
  return [
    ['基礎屬性', attributeKeys.map(key => `${attributeLabels[key]} ${classDef.attributes[key]}`).join('　')],
    ['HP 成長', growthRating(lastHp(classDef), all.map(lastHp))],
    ['MP 成長', growthRating(lastMp(classDef), all.map(lastMp))],
    ['可用武器', classDef.weaponTypes.map(type => weaponTypes[type]?.name ?? type).join('、')],
    ['可穿防具', classDef.armorMaterials.map(material => armorMaterialLabels[material]).join('、')],
    ['起手技能', classDef.skills.filter(entry => entry.starter).map(entry => skills[entry.skillId]?.name ?? entry.skillId).join('、')],
  ]
}

/** 建角第二步的職業選擇：左邊清單（名稱加定位），右邊詳情；選哪個由 onSelect 通知。 */
export function createClassPicker(data: ClassPickerData, selectedId: string, onSelect: (classId: string) => void): { readonly element: HTMLElement } {
  const detail = el('dl', { class: 'class-detail', 'data-testid': 'class-detail' })
  const summary = el('p', { class: 'class-summary', 'data-testid': 'class-summary' })
  const tags = el('p', { class: 'class-tags', 'data-testid': 'class-tags' })
  const entries = Object.entries(data.classes).map(([classId, classDef]) => {
    const choice = el('button', { type: 'button', class: 'class-choice', 'data-testid': `class-${classId}`, 'aria-pressed': 'false' }, el('strong', {}, classDef.name), el('span', {}, classDef.role))
    return { classId, classDef, choice }
  })

  function show(classId: string) {
    for (const entry of entries) entry.choice.setAttribute('aria-pressed', String(entry.classId === classId))
    const chosen = entries.find(entry => entry.classId === classId)
    if (!chosen) return
    detail.replaceChildren(...detailRows(chosen.classDef, data).flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, value)]))
    summary.textContent = chosen.classDef.summary
    tags.textContent = chosen.classDef.tags.join('　')
  }

  for (const { classId, choice } of entries) {
    choice.addEventListener('click', () => {
      show(classId)
      onSelect(classId)
    })
  }
  show(selectedId)

  return {
    element: el('div', { class: 'class-picker' }, el('div', { class: 'class-list' }, ...entries.map(entry => entry.choice)), el('div', { class: 'class-info' }, tags, detail, summary)),
  }
}
