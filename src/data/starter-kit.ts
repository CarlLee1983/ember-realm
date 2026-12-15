import type { Hotbar } from './hotbar'

/** 新角色的起始配備與快捷欄配置；每個職業各一份，寫在職業資料裡。 */
export interface StarterKit {
  readonly gold: number
  readonly items: readonly { readonly itemId: string; readonly quantity: number }[]
  /** 建角時直接穿上的裝備（道具 id，各一件）；穿的欄位由道具決定，職業不能用就是資料錯誤。不必另列在 items。 */
  readonly equipped?: readonly string[]
  /** 建角時直接放進彈藥欄的一疊箭。 */
  readonly ammo?: { readonly itemId: string; readonly quantity: number }
  readonly hotbar: Hotbar
}
