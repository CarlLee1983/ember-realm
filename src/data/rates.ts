/** 倍率的預設值與可調範圍（見 GLOSSARY「倍率」）；規則形狀在 src/core/rates.ts，平衡調整（ticket 13）只改這裡。 */
export const rateRules = {
  /** 新存檔的倍率：經驗 10、金幣 5、掉寶 3。 */
  defaults: { exp: 10, gold: 5, drop: 3 },
  /** 指令接受的範圍（含頭尾）；1 倍就是不加成。 */
  min: 1,
  max: 20,
  /** 選項視窗下拉選單的選項，都落在範圍內且含預設值。 */
  steps: [1, 2, 3, 5, 10, 20] as readonly number[],
} as const
