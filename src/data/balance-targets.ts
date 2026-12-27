/**
 * 平衡目標（測試資料，不是遊戲規則；ADR 0004、ticket 30）：預設倍率（經驗 10、金幣 10、掉寶 3）下，每個職業在每個練功區都要達到的數字。
 * 全部職業、全部區共用同一組窗口；平衡回歸（src/core/balance-suite.ts）、整程回歸與首領史詩測試都讀這份，數字只在這裡定。
 * 前一階段的窗口不隨新階段放寬：某階段的內容讓舊格子越窗口，修的是新內容，不是這裡。
 */

const HOUR = 60 * 60_000

export const balanceTargets = {
  /** 每區兩項指標（練過等級段、湊齊目標裝備）在各格種子上的平均值都要落在這個窗口內（遊戲毫秒）。 */
  window: { minMs: 1 * HOUR, maxMs: 1.5 * HOUR },
  /**
   * 這些區的某項原始平均超過窗口上緣時，才扣掉從鎮上走回獵場的部分再比窗口：玩家用歸途戒指可以免掉這段路，機器人不會用。
   * 單一種子上限、模擬時限與上界組縮短幅度一律看原始時間。死亡後走回原樓層的路不能扣（不留記點）。
   */
  returnTripDeductedZones: ['dungeon', 'dead-mine'] as readonly string[],
  /** 單一種子的寬鬆上限 = 窗口上緣乘這個倍數（名目上緣的 2 倍，規格允許 1.5 到 2；防止平均值被一顆好種子拉進窗口而掩蓋壞種子）。 */
  seedCapFactor: 2,
  /** 同一區各職業平均耗時（兩項指標分開比）的最大比：最慢的除以最快的不得超過它。 */
  classRatioMax: 1.5,
  /** 種子數：格子模式（pnpm run test:balance）每格 3 個，完整組（pnpm run test:balance-full）每格 10 個、其中上界組 3 個；種子從 1 起編。 */
  seeds: { cell: 3, full: 10, assist: 3 },
  /**
   * 上界組（輔助全開：變身卷軸加傭兵）練過等級段的時間相對基準縮短的幅度，看各種子的平均。
   * 機器人從卷軸選得到的形態挑攻擊加成乘攻速加成最高的，沒有扣怪物防禦；調數值時另外量同一張卷軸的其他強攻形態。形態封鎖法術，焰語者變身不保證划算，不看下限（floorExempt），但仍要在單一種子上限內練完。
   * 下限只用在練完等級段之前雇得到傭兵的區：近野外雇不到，瓶頸又多半是追怪與等重生，只要求平均不比基準慢。
   */
  assistReduction: { min: 0.1, max: 0.6, floorExempt: ['flamespeaker'] as readonly string[] },
  /** 傭兵契約價格佔「契約時限內該階適用練功區金幣收入」的比例。 */
  hirePriceShare: { min: 0.1, max: 0.2 },
  /** 首領史詩（指標二，長線時間）：種子平均要落在這個窗口內，每區每個種子的死亡次數不得超過 deathLimit。seeds.front 是前三區、seeds.all 是整程終點的種子數。 */
  bossEpic: { minMs: 0.25 * HOUR, maxMs: 3 * HOUR, deathLimit: 3, seeds: { front: 24, all: 24 } },
  /** 一次一般損失的復原價格相當於該區幾分鐘的金幣收入。 */
  recoveryMinutes: { min: 5, max: 15 },
  /** 進場夾具的起始金幣（起始補給之外，讓機器人第一趟補給不必空手）。 */
  fixtureGold: 400,
} as const
