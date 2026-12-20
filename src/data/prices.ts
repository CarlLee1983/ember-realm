/** 依「等級」查表的價格：段起點（fromLevel）對齊練功區表（src/data/zones.ts）的等級段起點，超過最後一段沿用最後一段。 */
export interface LevelPrice {
  readonly fromLevel: number
  readonly price: number
}

export type PriceTable = readonly LevelPrice[]

/** 取 fromLevel 不超過 level 的最後一段；level 比第一段還低（沒有角色時）取第一段。 */
export function priceAt(table: PriceTable, level: number): number {
  const entry = [...table].reverse().find(candidate => candidate.fromLevel <= level) ?? table[0]
  if (!entry) throw new Error('價格表是空的')
  return entry.price
}

/**
 * 屬性重置道具的購買價（依最高等級）：每段 ≈ 該區每擊殺金幣期望（預設金幣倍率 10：近野外 42.5、野外深處 108、地城 412.5、鏽蝕荒原 833、熄火礦坑 1,812.5、灰沼 3,233.3、焦風峽谷 6,393.8、熄燈聖殿 14,062.5）的 80 倍，取整到百位；
 * 金幣收入隨練功區近似倍增，線性公式追不上。內容測試守 40 到 160 倍的窗口並要求涵蓋每個練功區。
 */
export const resetPrices: PriceTable = [
  { fromLevel: 1, price: 3400 },
  { fromLevel: 5, price: 8600 },
  { fromLevel: 10, price: 33_000 },
  { fromLevel: 15, price: 66_700 },
  { fromLevel: 21, price: 145_000 },
  { fromLevel: 27, price: 258_700 },
  { fromLevel: 34, price: 511_500 },
  { fromLevel: 41, price: 1_125_000 },
  { fromLevel: 50, price: 1_620_000 },
  { fromLevel: 55, price: 1_890_000 },
  { fromLevel: 60, price: 2_229_000 },
  { fromLevel: 65, price: 2_680_000 },
]

/** 祭司贖罪每一步的價格（依最高等級）：每段 ≈ 該區每擊殺金幣期望的 4 倍，取整到十位。 */
export const atonePrices: PriceTable = [
  { fromLevel: 1, price: 170 },
  { fromLevel: 5, price: 430 },
  { fromLevel: 10, price: 1650 },
  { fromLevel: 15, price: 3330 },
  { fromLevel: 21, price: 7250 },
  { fromLevel: 27, price: 12_930 },
  { fromLevel: 34, price: 25_580 },
  { fromLevel: 41, price: 56_250 },
  { fromLevel: 50, price: 81_000 },
  { fromLevel: 55, price: 94_500 },
  { fromLevel: 60, price: 111_450 },
  { fromLevel: 65, price: 134_000 },
]
