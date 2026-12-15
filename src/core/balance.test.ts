import { describe, expect, it } from 'vitest'
import { runBalanceBot, type BotRun } from './balance-bot'
import { levelCap } from './character'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

/** 預設倍率（經驗 5、金幣 5、掉寶 3）與全 1 倍；數值同 src/data/rates.ts 的預設。 */
const defaultRates = { exp: 5, gold: 5, drop: 3 }
const baseRates = { exp: 1, gold: 1, drop: 1 }

/** 固定種子；掉寶運氣差很多（要等稀有裝備才能深入），預設倍率取三個種子的平均；1 倍跑一次要 7 秒左右，只跑一個種子。 */
const defaultSeeds = [1, 2, 3]
const baseSeeds = [1]

/** 典型玩家直接用核心入口玩到 15 級的遊戲時間；超過 12 小時還沒到就當作卡住。 */
const simulate = (rates: typeof defaultRates, seeds: readonly number[]) => seeds.map(seed => runBalanceBot({ rates, seed, limitMs: 12 * HOUR }))
const totalMs = (run: BotRun) => run.reachedMs[levelCap] ?? Number.POSITIVE_INFINITY
const meanTotalMs = (runs: readonly BotRun[]) => runs.reduce((sum, run) => sum + totalMs(run), 0) / runs.length

/**
 * 平衡回歸測試：不靠分析推算，直接讓腳本化的典型玩家（src/core/balance-bot.ts）用真實的世界與資料經核心入口練到 15 級，
 * 量遊戲時間。改怪物數值、掉寶表、經驗曲線、商店價目後，這裡會告訴你節奏跑掉了沒。
 */
// 切片 C 恢復：成長模型換新後（99 級曲線、倍率 10／10／3），平衡目標改成按練功區量測。
describe.skip('平衡模擬：典型玩家 1 到 15 級的遊戲時間', () => {
  const lazy = <T>(make: () => T) => {
    let value: T | undefined
    return () => (value ??= make())
  }
  const baseRuns = lazy(() => simulate(baseRates, baseSeeds))
  const fastRuns = lazy(() => simulate(defaultRates, defaultSeeds))

  it('倍率全為 1 倍：約 4.4 小時，落在規格的 3 到 5 小時內', () => {
    for (const run of baseRuns()) expect(run.reachedMs.length - 1, '每個種子都練到上限').toBe(levelCap)
    expect(meanTotalMs(baseRuns())).toBeGreaterThan(3 * HOUR)
    expect(meanTotalMs(baseRuns())).toBeLessThan(5 * HOUR)
  })

  /** 規格要預設倍率 1 到 1.5 小時；經驗倍率 5 倍下，打怪時間本質上是 1 倍的 1 / 5，三個種子平均約 1.46 小時，貼著上緣。 */
  it('預設倍率：平均約 1.46 小時，落在規格的 1 到 1.5 小時內，每個種子都練到上限', () => {
    for (const run of fastRuns()) expect(run.reachedMs.length - 1, '每個種子都練到上限').toBe(levelCap)
    expect(meanTotalMs(fastRuns())).toBeGreaterThan(1 * HOUR)
    expect(meanTotalMs(fastRuns())).toBeLessThan(1.5 * HOUR)
  })

  it('前期快、後期明顯變慢：1 倍下前四級（到 5 級）不到總時間的 12%，最後四級超過 40%；預設倍率前四級也不到 12%', () => {
    for (const run of baseRuns()) {
      expect((run.reachedMs[5] ?? 0) / totalMs(run)).toBeLessThan(0.12)
      expect((totalMs(run) - (run.reachedMs[11] ?? 0)) / totalMs(run)).toBeGreaterThan(0.4)
    }
    for (const run of fastRuns()) expect((run.reachedMs[5] ?? 0) / totalMs(run)).toBeLessThan(0.12)
  })

  it('1 倍下每一級都比前一級慢或差不多：1 到 2 級約 3 分鐘，14 到 15 級超過 25 分鐘', () => {
    for (const run of baseRuns()) {
      expect(run.reachedMs[2] ?? 0).toBeGreaterThan(2 * MINUTE)
      expect(run.reachedMs[2] ?? 0).toBeLessThan(4 * MINUTE)
      expect((run.reachedMs[15] ?? 0) - (run.reachedMs[14] ?? 0)).toBeGreaterThan(25 * MINUTE)
    }
  })

  it('同一個種子重跑結果相同（模擬是可重現的回歸測試）', () => {
    const again = runBalanceBot({ rates: defaultRates, seed: defaultSeeds[0] ?? 1, limitMs: 12 * HOUR })
    expect(again.reachedMs).toEqual(fastRuns()[0]?.reachedMs)
  })
}, 180_000)
