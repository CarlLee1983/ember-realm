import { describe, expect, it } from 'vitest'
import { deathRules } from '../data/death'
import { rateRules } from '../data/rates'
import { reputationRules } from '../data/reputation'
import { teleportRules } from '../data/teleport'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'
import { settlementsOf } from './zones'
import { runBalanceBot, type BotRun } from './balance-bot'
import { expToNextLevel } from './experience'
import { recoveryPrice } from './recovery'

const HOUR = 60 * 60_000

/** 練過等級段的窗口：規格要預設倍率下每區約 1 到 1.5 小時。 */
const levelWindow = { min: 1 * HOUR, max: 1.5 * HOUR }
/** 八區加起來練到 50 級的總時間窗口：規格估 8 到 12 小時（預設倍率下的典型玩家，沒有 50 級硬上限的特殊處理）。 */
const totalWindow = { min: 8 * HOUR, max: 12 * HOUR }
/** 湊齊目標裝備的窗口：規格同樣要預設倍率下每區約 1 到 1.5 小時；起點是第一次進這一區、終點是必要欄位都穿上這一區的目標裝備。 */
const gearWindow = { min: 1 * HOUR, max: 1.5 * HOUR }

/** 固定種子 1 到 4，取四個種子的平均（掉寶運氣差很多）。典型玩家超過 12 小時還沒量完每一區就當作卡住。 */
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
 * 在預設倍率下量每個練功區（src/data/zones.ts）的兩項時間：練過等級段、湊齊目標裝備（必要欄位都穿上該區目標裝備，前進下一區的條件）。
 * 改怪物數值、掉寶表、經驗曲線後，這裡會告訴你哪一區的哪一項跑掉了。首領史詩的指標二在 balance-boss.test.ts（兩個檔案平行跑）。
 */
/** 復原價格的窗口：一次一般損失的價格約等於該區 5 到 15 分鐘的金幣收入（規格 133）。 */
const recoveryWindowMinutes = { min: 5, max: 15 }

describe('平衡模擬：死亡的復原價格', () => {
  // 整段在豁免等級以內的練功區不會有損失（沒有復原價格可量）；其餘取豁免之上與區間中段的較大者。
  for (const zone of trainingZones.filter(candidate => candidate.levels.to > deathRules.exemptLevel)) {
    const level = Math.max(Math.round((zone.levels.from + zone.levels.to) / 2), deathRules.exemptLevel + 1)
    it(zone.name + '：' + level + ' 級時一次一般損失的復原價格約等於 5 到 15 分鐘的金幣收入', () => {
      const incomes = runs().map(run => run.zoneIncome[zone.id] ?? { gold: 0, ms: 1 })
      const goldPerMinute = incomes.reduce((sum, income) => sum + income.gold, 0) / (incomes.reduce((sum, income) => sum + income.ms, 0) / 60_000)
      const expLost = Math.floor((expToNextLevel(level) ?? 0) * deathRules.expLossFraction * deathRules.grades.normal.expLoss)
      const minutes = recoveryPrice(deathRules.recovery, level, expLost) / goldPerMinute
      expect(minutes).toBeGreaterThan(recoveryWindowMinutes.min)
      expect(minutes).toBeLessThan(recoveryWindowMinutes.max)
    })
  }
}, 600_000)

describe('平衡模擬：預設倍率下每個練功區的兩項時間', () => {
  it('預設倍率就是資料裡的預設（經驗 10、金幣 10、掉寶 3）', () => {
    expect(rateRules.defaults).toEqual({ exp: 10, gold: 10, drop: 3 })
  })

  for (const zone of trainingZones) {
    it(zone.name + '（' + zone.levels.from + ' 到 ' + zone.levels.to + ' 級）：練過等級段約 1 到 1.5 小時', () => {
      expect(meanOf(zone.id, 'level')).toBeGreaterThan(levelWindow.min)
      expect(meanOf(zone.id, 'level')).toBeLessThan(levelWindow.max)
    })

    it(zone.name + '：必要欄位都穿上這一區的目標裝備約 1 到 1.5 小時', () => {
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

  it('典型玩家在主流程沒死過；真死了的話，祭司復原的次數不會比死亡多', () => {
    for (const run of runs()) {
      expect(Object.values(run.deathsByZone).reduce((sum, count) => sum + count, 0)).toBe(run.deaths)
      expect(run.restoredCount).toBeLessThanOrEqual(run.deaths)
    }
  })

  it('典型玩家在限時傳送道具到期以前就走到第二個據點（走路抵達，不靠傳送）', () => {
    const second = settlementsOf(world)[1]
    expect(second).toBeDefined()
    for (const run of runs()) {
      const arrived = run.settlementArrivalMs[second?.mapId ?? ''] ?? Number.POSITIVE_INFINITY
      expect(arrived).toBeGreaterThan(0)
      expect(arrived).toBeLessThan(teleportRules.charmDurationMs)
    }
  })

  it('第三個據點灰冠堡也是走路抵達的，而且比第二個據點晚到', () => {
    const [, second, third] = settlementsOf(world)
    expect(third).toBeDefined()
    for (const run of runs()) {
      const secondMs = run.settlementArrivalMs[second?.mapId ?? ''] ?? Number.POSITIVE_INFINITY
      const thirdMs = run.settlementArrivalMs[third?.mapId ?? ''] ?? Number.POSITIVE_INFINITY
      expect(thirdMs).toBeGreaterThan(secondMs)
      expect(thirdMs).toBeLessThan(totalWindow.max)
    }
  })

  it('八區練到 50 級的總時間：四個種子平均約 8 到 12 小時', () => {
    const totals = runs().map(run => run.reachedMs[50] ?? Number.POSITIVE_INFINITY)
    for (const total of totals) expect(Number.isFinite(total)).toBe(true)
    const mean = totals.reduce((sum, total) => sum + total, 0) / totals.length
    expect(mean).toBeGreaterThan(totalWindow.min)
    expect(mean).toBeLessThan(totalWindow.max)
  })

  it('機器人用商店卷軸強化過身上的裝備，只在安全線以內、沒有毀損', () => {
    for (const run of runs()) {
      expect(run.enhanced).toBeGreaterThan(0)
      expect(run.destroyed).toBe(0)
    }
  })

  it('典型玩家沒打過溫馴生物，練到 10 級就是受敬重，之後聲望只增不減', () => {
    for (const run of runs()) {
      expect(run.reputationAtLevel[10] ?? 0).toBeGreaterThan(reputationRules.respectedAbove)
      run.reputationAtLevel.forEach((value, level) => {
        if (level >= 2) expect(value, '等級 ' + level).toBeGreaterThanOrEqual(run.reputationAtLevel[level - 1] ?? 0)
      })
    }
  })

  it('同一個種子重跑結果相同（模擬是可重現的回歸測試）', () => {
    const again = runBalanceBot({ classId: 'warden', rates: rateRules.defaults, seed: seeds[0] ?? 1, limitMs: 12 * HOUR })
    expect(again.zones).toEqual(runs()[0]?.zones)
  })
}, 600_000)
