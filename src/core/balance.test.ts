import { describe, expect, it } from 'vitest'
import { rateRules } from '../data/rates'
import { trainingZones } from '../data/zones'
import { runBalanceBot, type BotRun } from './balance-bot'

const HOUR = 60 * 60_000

/** 練過等級段的窗口：規格要預設倍率下每區約 1 到 1.5 小時。 */
const levelWindow = { min: 1 * HOUR, max: 1.5 * HOUR }
/** 湊齊目標裝備的窗口：規格同樣要預設倍率下每區約 1 到 1.5 小時。 */
const gearWindow = { min: 1 * HOUR, max: 1.5 * HOUR }

/** 固定種子；掉寶運氣差很多，取四個種子的平均。典型玩家超過 12 小時還沒量完每一區就當作卡住。 */
const seeds = [1, 2, 3, 4]
const lazy = <T>(make: () => T) => {
  let value: T | undefined
  return () => (value ??= make())
}
const runs = lazy(() => seeds.map(seed => runBalanceBot({ classId: 'warden', rates: rateRules.defaults, seed, limitMs: 12 * HOUR })))

const measured = (run: BotRun, zone: string) => {
  const times = run.zones.find(entry => entry.zone === zone)
  return { level: times?.levelSegmentMs ?? Number.POSITIVE_INFINITY, gear: times?.targetGearMs ?? Number.POSITIVE_INFINITY }
}
const meanOf = (zone: string, key: 'level' | 'gear') => runs().reduce((sum, run) => sum + measured(run, zone)[key], 0) / seeds.length

/**
 * 平衡回歸測試：不靠分析推算，直接讓腳本化的典型玩家（src/core/balance-bot.ts）用真實的世界與資料經核心入口逐區練功，
 * 在預設倍率下量每個練功區（src/data/zones.ts）的兩項時間：練過等級段、湊齊目標裝備。
 * 改怪物數值、掉寶表、經驗曲線後，這裡會告訴你哪一區的哪一項跑掉了。
 */
describe('平衡模擬：預設倍率下每個練功區的兩項時間', () => {
  it('預設倍率就是資料裡的預設（經驗 10、金幣 10、掉寶 3）', () => {
    expect(rateRules.defaults).toEqual({ exp: 10, gold: 10, drop: 3 })
  })

  for (const zone of trainingZones) {
    it(zone.name + '（' + zone.levels.from + ' 到 ' + zone.levels.to + ' 級）：練過等級段約 1 到 1.5 小時', () => {
      expect(meanOf(zone.id, 'level')).toBeGreaterThan(levelWindow.min)
      expect(meanOf(zone.id, 'level')).toBeLessThan(levelWindow.max)
    })

    it(zone.name + '：湊齊目標裝備（' + zone.targetGear.join('、') + '）約 1 到 1.5 小時', () => {
      expect(meanOf(zone.id, 'gear')).toBeGreaterThan(gearWindow.min)
      expect(meanOf(zone.id, 'gear')).toBeLessThan(gearWindow.max)
    })
  }

  it('每個種子都量完每一區的兩項，也沒死過', () => {
    for (const run of runs()) {
      for (const times of run.zones) expect(times, times.zone).toEqual({ zone: times.zone, levelSegmentMs: expect.any(Number), targetGearMs: expect.any(Number) })
      expect(run.deaths).toBe(0)
    }
  })

  it('同一個種子重跑結果相同（模擬是可重現的回歸測試）', () => {
    const again = runBalanceBot({ classId: 'warden', rates: rateRules.defaults, seed: seeds[0] ?? 1, limitMs: 12 * HOUR })
    expect(again.zones).toEqual(runs()[0]?.zones)
  })
}, 300_000)
