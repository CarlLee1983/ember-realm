import type { Hotbar } from './hotbar'

/** 新角色的起始配備與快捷欄配置。 */
export interface StarterKit {
  readonly gold: number
  readonly items: readonly { readonly itemId: string; readonly quantity: number }[]
  readonly hotbar: Hotbar
}

export const starterKit: StarterKit = {
  gold: 0,
  items: [
    { itemId: 'hp-potion', quantity: 2 },
    { itemId: 'mp-potion', quantity: 1 },
    { itemId: 'return-scroll', quantity: 1 },
  ],
  hotbar: [
    { kind: 'skill', skillId: 'flame-strike' },
    { kind: 'skill', skillId: 'battle-fervor' },
    { kind: 'skill', skillId: 'ash-ward' },
    { kind: 'item', itemId: 'hp-potion' },
    { kind: 'item', itemId: 'mp-potion' },
    { kind: 'item', itemId: 'return-scroll' },
    null,
    null,
  ],
}
