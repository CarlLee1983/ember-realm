/** 倍率的預設值與可調範圍（見 GLOSSARY「倍率」）；規則形狀在 src/core/rates.ts，平衡調整只改這裡。 */
export const rateRules = {
  /** 新存檔的倍率：經驗 10、金幣 10、掉寶 3（ADR 0004）。 */
  defaults: { exp: 10, gold: 10, drop: 3 },
  /** 指令接受的範圍（含頭尾）；1 倍就是不調整。 */
  min: 1,
  max: 50,
  /** 選項視窗下拉選單的選項，都落在範圍內且含最小值、最大值與預設值。 */
  steps: [1, 2, 3, 5, 10, 20, 50] as readonly number[],
} as const
