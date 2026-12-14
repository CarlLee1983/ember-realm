/** 快捷欄的格數；數字鍵 1 到 8 對應第 1 到 8 格。 */
export const hotbarSize = 8

/** 快捷欄一格的內容：技能或消耗品；空格用 null 表示。 */
export type HotbarEntry =
  | { readonly kind: 'skill'; readonly skillId: string }
  | { readonly kind: 'item'; readonly itemId: string }

export type Hotbar = readonly (HotbarEntry | null)[]
