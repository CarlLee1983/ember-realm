import { describe, expect, it } from 'vitest'
import { balanceStrategies } from '../data/balance-strategies'
import { classes } from '../data/classes'
import { rateRules } from '../data/rates'
import { runBalanceBot, type BotRun } from './balance-bot'

const HOUR = 60 * 60_000

/** 每職業只驗「能跑」：預設倍率、固定種子，從 1 級練到 15 級；超過寬鬆上限（資料決定）還沒練完就當作卡住；15 級是第三區的上緣，三區各約 1 到 1.5 小時，上限取三區窗口上緣的加總 4.5 小時（ticket 30：整程總時間落在各區窗口加總內）。 */
const goalLevel = 15
const limitMs = 4.5 * HOUR
const seed = 1

const cache = new Map<string, BotRun>()
const runOf = (classId: string) => {
  const cached = cache.get(classId)
  if (cached) return cached
  const run = runBalanceBot({ classId, rates: rateRules.defaults, seed, limitMs, untilLevel: goalLevel })
  cache.set(classId, run)
  return run
}

/**
 * 多職業的平衡模擬（規格「balance-bot」）：同一套流程、職業差異全在 src/data/balance-strategies.ts。
 * 守爐衛的按區窗口在 balance-chain.slow.test.ts，這裡不重複；職業乘練功區的完整回歸留給同伴階段。
 */
describe('平衡模擬：每個職業在預設倍率下從 1 級練到 15 級', () => {
  for (const [classId, classDef] of Object.entries(classes)) {
    it(classDef.name + '：練完 15 級、沒卡住、總時間低於 4.5 小時', () => {
      const run = runOf(classId)
      const finishedMs = run.reachedMs[goalLevel]
      expect(finishedMs).toEqual(expect.any(Number))
      expect(finishedMs).toBeGreaterThan(0)
      expect(finishedMs).toBeLessThan(limitMs)
      expect(run.kills).toBeGreaterThan(0)
    }, 600_000)

    it(classDef.name + '：策略裡沒有條件限制的出手項都出過手；吃箭矢的職業會回城補給', () => {
      const strategy = balanceStrategies[classId]
      const run = runOf(classId)
      for (const rule of strategy?.skillRules ?? []) {
        if (rule.targetMaxHpAtLeast === undefined && rule.hpBelow === undefined) expect(run.skillsUsed[rule.skillId], rule.skillId).toBeGreaterThan(0)
      }
      if (strategy?.ammo) expect(run.townTrips).toBeGreaterThan(0)
    }, 600_000)
  }
})
