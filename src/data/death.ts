/** 死亡懲罰的規則數值（見 GLOSSARY「死亡懲罰」）；公式形狀在 src/core/death.ts，平衡調整（ticket 13）只改這裡。 */
export const deathRules = {
  /** 扣掉「目前等級升下一級所需經驗」的這個比例。 */
  expLossFraction: 0.1,
  /** 每次死亡有這個機率讓一件身上裝備掉落（休閒模式不會）。 */
  gearDropChance: 0.05,
  /** 掉落的裝備在地上停留多久；比一般掉落物長，給玩家回頭撿的時間。 */
  gearLifetimeMs: 300_000,
} as const
