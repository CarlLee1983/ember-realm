/** 快捷欄每頁的格數；數字鍵 1 到 8 對應目前頁的第 1 到 8 格。 */
export const hotbarPageSize = 8

/** 快捷欄的格數：兩頁（存檔存全部格，目前頁不存）。 */
export const hotbarSize = hotbarPageSize * 2

/** 快捷欄一格的內容：技能或消耗品；空格用 null 表示。 */
export type HotbarEntry =
  | { readonly kind: 'skill'; readonly skillId: string }
  | { readonly kind: 'item'; readonly itemId: string }

export type Hotbar = readonly (HotbarEntry | null)[]
