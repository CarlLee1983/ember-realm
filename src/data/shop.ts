/** 商店規則；各商品的購買價寫在商人的 NPC 資料（地圖）裡。 */
export const shopRules = {
  /** 身上金幣的上限（見 GLOSSARY「金幣」）；任何增加金幣的路徑加到上限為止，多的丟棄。 */
  goldCap: 2_000_000_000,
  /** 賣給商人的價格 = 道具基準價 × 此比例，無條件捨去。 */
  sellPriceRatio: 0.5,
} as const
