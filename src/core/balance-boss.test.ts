import { describe, expect, it } from 'vitest'
import { rateRules } from '../data/rates'
import { trainingZones } from '../data/zones'
import { runBalanceBot, type BotRun } from './balance-bot'

const HOUR = 60 * 60_000

/** 首領史詩的窗口：規格只要求不為零、不長到不合理（建議 0.25 到 3 小時）。 */
const epicWindow = { min: 0.25 * HOUR, max: 3 * HOUR }
/** 每一區挑戰首領時的死亡次數上限（寬鬆：只擋「機器人打不贏首領」）。 */
const deathLimit = 3

/** 固定種子 1 到 4，取平均（首領史詩要靠運氣，單一種子可能一刀掉寶）；先量完每一區的兩項時間再逐區挑戰首領。 */
const seeds = [1, 2, 3, 4]
const lazy = <T>(make: () => T) => {
  let value: T | undefined
  return () => (value ??= make())
}
const runs = lazy(() => seeds.map(seed => runBalanceBot({ classId: 'warden', rates: rateRules.defaults, seed, limitMs: 24 * HOUR, bosses: true })))

const bossOf = (run: BotRun, zone: string) => run.bosses.find(entry => entry.zone === zone)

/**
 * 指標二（規格「balance-bot 與平衡指標」）：主流程結束後，典型玩家到各區首領所在的地圖反覆挑戰（站在原地等重生、不換地圖），
 * 量到該區第一件史詩掉落的遊戲時間（起點是到達首領所在地圖）。固定種子、預設倍率（掉寶 3）。
 * 首領太強機器人打不贏時調首領的生命與攻擊（src/data/monsters.ts），不放寬窗口。
 */
describe('平衡模擬：每區首領的第一件史詩', () => {
  for (const zone of trainingZones) {
    it(zone.name + '首領：每個種子都掉出史詩，四個種子平均約 0.25 到 3 小時', () => {
      const times = runs().map(run => bossOf(run, zone.id)?.epicMs ?? Number.POSITIVE_INFINITY)
      for (const time of times) expect(Number.isFinite(time), zone.name).toBe(true)
      const mean = times.reduce((sum, time) => sum + time, 0) / times.length
      expect(mean).toBeGreaterThan(epicWindow.min)
      expect(mean).toBeLessThan(epicWindow.max)
    })

    it(zone.name + '首領：機器人打得贏，死亡次數低於寬鬆上限，至少打倒過一次', () => {
      for (const run of runs()) {
        const boss = bossOf(run, zone.id)
        expect(boss?.kills, zone.name).toBeGreaterThan(0)
        expect(boss?.deaths, zone.name).toBeLessThanOrEqual(deathLimit)
      }
    })
  }
}, 600_000)
