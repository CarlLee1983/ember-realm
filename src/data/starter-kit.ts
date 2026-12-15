import type { Hotbar } from './hotbar'

/** 新角色的起始配備與快捷欄配置；每個職業各一份，寫在職業資料裡。 */
export interface StarterKit {
  readonly gold: number
  readonly items: readonly { readonly itemId: string; readonly quantity: number }[]
  readonly hotbar: Hotbar
}
