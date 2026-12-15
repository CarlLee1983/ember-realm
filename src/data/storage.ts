/** 倉庫規則（見 GLOSSARY「倉庫」）：格數上限與領取手續費；固定金額，不隨金幣倍率與聲望變。 */
export const storageRules = {
  /** 堆疊型道具每種一格、裝備每個實例一格。 */
  slotLimit: 100,
  /** 每次領取動作收一次，不論領幾個；存入免費。 */
  withdrawFee: 50,
} as const
