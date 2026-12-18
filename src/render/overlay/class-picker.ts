import { classArtId, defaultGender, type Gender } from '../../data/appearance'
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

export function detailRows(classDef: ClassDef, { classes, skills, weaponTypes }: ClassPickerData): [string, string][] {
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

export function createAppearancePicker(initialId: string) {
  let id = initialId
  let explicit: Gender | undefined
  const gender = () => explicit ?? defaultGender(id)
  const image = el('img', { class: 'creation-art', alt: '' })
  const element = el('fieldset', { class: 'gender-picker', 'aria-label': '性別' })
  const radios = (['male', 'female'] as const).map(value => {
    const radio = el('input', { type: 'radio', name: 'gender', value })
    // 點選已勾選的預設值也表示玩家要保留這個選擇。
    radio.addEventListener('click', () => {
      explicit = value
      show(id)
    })
    element.append(el('label', {}, radio, el('span', {}, value === 'male' ? '男' : '女')))
    return radio
  })
  function show(classId: string) {
    id = classId
    for (const radio of radios) radio.checked = radio.value === gender()
    const art = classArtId(id, gender())
    image.onerror = () => {
      image.onerror = null
      image.src = '/illustrations/classes/' + art + '.png'
    }
    image.src = '/detail/classes/' + art + '.png'
  }
  return { element, image, gender, show }
}
