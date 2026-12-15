/**
 * 傳送規則（見 GLOSSARY「傳送師」「限時傳送道具」）。傳送費依目的地據點在世界資料裡的順序查（沿單一路徑由近到遠，見 `settlementsOf`），
 * 世界的據點數不得多於這張表（`checkWorld` 擋）；限時傳送道具的期限寫在它自己的道具資料（`ItemDef.timed`），數值取自這裡。
 */
export const teleportRules = {
  /** 傳送費（金幣）：第一、第二、第三據點；按預設金幣倍率平衡，是金幣出口之一（ADR 0004）。 */
  fees: [150, 600, 2000],
  /** 限時傳送道具的期限（遊戲毫秒）：6 遊戲小時，要讓機器人走到第二據點時還沒到期。 */
  charmDurationMs: 6 * 60 * 60 * 1000,
} as const satisfies { readonly fees: readonly number[]; readonly charmDurationMs: number }
