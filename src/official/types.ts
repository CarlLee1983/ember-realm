import type { Entry } from '../bestiary-data'

export const categories = {
  items: '道具', monsters: '怪物', classes: '職業', skills: '技能', forms: '變身',
  companions: '同伴', npcs: '人物', zones: '地區', quests: '任務',
} as const

export type Category = keyof typeof categories

export interface Reference {
  category: Category
  id: string
}

export interface RecordCard extends Entry, Reference {
  image: string
  detailImage?: string
  links: { label: string; entries: Reference[] }[]
  rarity?: string
  level?: number
  /** 由多張圖組成的練功區逐張列出。 */
  maps?: { name: string; image: string }[]
}
