import { describe, expect, it } from 'vitest'
import { balanceTargets } from '../data/balance-targets'
import { deathRules } from '../data/death'
import { rateRules } from '../data/rates'
import { reputationRules } from '../data/reputation'
import { teleportRules } from '../data/teleport'
import { world } from '../data/world'
import { trainingZones } from '../data/zones'
import { settlementsOf } from './zones'
import { runBalanceBot } from './balance-bot'
import { chainZoneCounts, templeZoneCount } from './balance-suite'
import { expToNextLevel } from './experience'
import { recoveryPrice } from './recovery'

/** 第一條用到 runs() 的測試要跑完四個種子的整程，機器忙時實測 728 到 991 秒。 */
const runTimeoutMs = 1_800_000

/** 守爐衛固定種子 1 到 4（掉寶運氣差很多），整程模式（每職業一個種子的窗口斷言在 balance-chain-<職業>.slow.test.ts）之外守爐衛才有的整程斷言：復原價格、據點抵達、強化、聲望。 */
const seeds = [1, 2, 3, 4]
const lazy = <T>(make: () => T) => {
  let value: T | undefined
  return () => (value ??= make())
}
const { recoveryMinutes } = balanceTargets

for (const zoneLimit of chainZoneCounts) {
  const zones = trainingZones.slice(0, zoneLimit)
  const totalMaxMs = balanceTargets.window.maxMs * zoneLimit
  const runs = lazy(() => seeds.map(seed => runBalanceBot({ classId: 'warden', rates: rateRules.defaults, seed, zoneLimit, limitMs: totalMaxMs })))

  describe('平衡模擬（前 ' + zoneLimit + ' 區）：死亡的復原價格', () => {
    // 整段在豁免等級以內的練功區不會有損失（沒有復原價格可量）；其餘取豁免之上與區間中段的較大者。
    for (const zone of zones.filter(candidate => candidate.levels.to > deathRules.exemptLevel)) {
      const level = Math.max(Math.round((zone.levels.from + zone.levels.to) / 2), deathRules.exemptLevel + 1)
      it(zone.name + '：' + level + ' 級時一次一般損失的復原價格約等於 5 到 15 分鐘的金幣收入', () => {
        const incomes = runs().map(run => run.zoneIncome[zone.id] ?? { gold: 0, ms: 1 })
        const goldPerMinute = incomes.reduce((sum, income) => sum + income.gold, 0) / (incomes.reduce((sum, income) => sum + income.ms, 0) / 60_000)
        const expLost = Math.floor((expToNextLevel(level) ?? 0) * deathRules.expLossFraction * deathRules.grades.normal.expLoss)
        const minutes = recoveryPrice(deathRules.recovery, level, expLost) / goldPerMinute
        expect(minutes).toBeGreaterThan(recoveryMinutes.min)
        expect(minutes).toBeLessThan(recoveryMinutes.max)
      })
    }
  }, runTimeoutMs)

  describe('平衡模擬（前 ' + zoneLimit + ' 區）：守爐衛整程的其他斷言', () => {
    it('預設倍率就是資料裡的預設（經驗 10、金幣 10、掉寶 3）', () => {
      expect(rateRules.defaults).toEqual({ exp: 10, gold: 10, drop: 3 })
    })

    it('典型玩家在主流程沒死過；真死了的話，祭司復原的次數不會比死亡多', () => {
      for (const run of runs()) {
        expect(run.deaths).toBe(0)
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
        expect(thirdMs).toBeLessThan(balanceTargets.window.maxMs * templeZoneCount)
      }
    })

    const lastLevel = zones[zones.length - 1].levels.to
    it('在整程期限內練到 ' + lastLevel + ' 級', () => {
      for (const run of runs()) expect(run.reachedMs[lastLevel]).toBeLessThanOrEqual(totalMaxMs)
    })

    if (zoneLimit > templeZoneCount) {
      it('通過熄燈聖殿後抵達引燈港，抵達時間早於最後一區的終點', () => {
        for (const run of runs()) {
          const arrived = run.settlementArrivalMs.port ?? Number.POSITIVE_INFINITY
          expect(arrived).toBeGreaterThanOrEqual(run.reachedMs[50])
          expect(arrived).toBeGreaterThan(run.settlementArrivalMs.keep)
          expect(arrived).toBeLessThan(run.reachedMs[lastLevel])
        }
      })
    }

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

    it('整程模式的機器人接過並回報等級任務（每個據點的任務都由機器人自己做完）', () => {
      for (const run of runs()) expect(run.questsDone.length).toBeGreaterThan(0)
    })
  }, runTimeoutMs)
}
