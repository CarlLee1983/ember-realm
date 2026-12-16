/**
 * 傳送規則（見 GLOSSARY「傳送師」「限時傳送道具」）。傳送費寫在各據點的資料上（`Settlement.teleportFee`）；
 * 限時傳送道具的期限寫在它自己的道具資料（`ItemDef.timed`），數值取自這裡。
 */
export const teleportRules = {
  /** 限時傳送道具的期限（遊戲毫秒）：6 遊戲小時，要讓機器人走到第二據點時還沒到期。 */
  charmDurationMs: 6 * 60 * 60 * 1000,
} as const satisfies { readonly charmDurationMs: number }
