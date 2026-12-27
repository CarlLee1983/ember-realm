import { describe, expect, it } from 'vitest'
import { balanceTargets } from '../data/balance-targets'
import { rateRules } from '../data/rates'
import { trainingZones } from '../data/zones'
import { runBalanceBot, type BotRun } from './balance-bot'
import { seedsOf } from './balance-suite'

declare const process: { readonly env: Readonly<Record<string, string | undefined>> }

const HOUR = 60 * 60_000

/** 首領史詩的窗口與每一區挑戰首領時的死亡次數上限（寬鬆：只擋「機器人打不贏首領」）都讀 balance-targets.ts。 */
const { minMs, maxMs, deathLimit } = balanceTargets.bossEpic

const lazy = <T>(make: () => T) => {
  let value: T | undefined
  return () => (value ??= make())
}

const bossOf = (run: BotRun, zone: string) => run.bosses.find(entry => entry.zone === zone)

/**
 * 指標二（規格「balance-bot 與平衡指標」）：主流程結束後，典型玩家到各區首領所在的地圖反覆挑戰（站在原地等重生、不換地圖），
 * 量到該區第一件史詩掉落的遊戲時間（起點是到達首領所在地圖）。固定種子、預設倍率（掉寶 3）。
 * 首領太強機器人打不贏時調首領的生命與攻擊（src/data/monsters*.ts），不放寬窗口。
 * `zoneCount` 是只量練功區表的前幾區：前三區在 balance-boss.slow.test.ts，全量在 balance-boss-all.slow.test.ts，兩者都不在 `pnpm test`。
 * 種子從 1 編到 `seedCount`，取平均。史詩要靠運氣，單次從幾分鐘到近九小時都有，種子太少時平均會隨任何亂數順序的改動大幅擺動。
 */
export function defineBossMetric(zoneCount: number, seedCount: number, timeoutMs: number): void {
  const seeds = seedsOf(seedCount)
  const runs = lazy(() => seeds.map(seed => {
    const run = runBalanceBot({ classId: 'warden', rates: rateRules.defaults, seed, limitMs: 72 * HOUR, bosses: true, zoneLimit: zoneCount })
    if (process.env.BALANCE_BOSS_REPORT === '1') console.log(JSON.stringify({ zoneCount, seed, bosses: run.bosses.slice(0, zoneCount) }))
    return run
  }))

  describe('平衡模擬：每區首領的第一件史詩（前 ' + zoneCount + ' 區）', () => {
    for (const zone of trainingZones.slice(0, zoneCount)) {
      it(zone.name + '首領：每個種子都掉出史詩，' + seedCount + ' 個種子平均約 0.25 到 3 小時', () => {
        const times = runs().map(run => bossOf(run, zone.id)?.epicMs ?? Number.POSITIVE_INFINITY)
        for (const time of times) expect(Number.isFinite(time), zone.name).toBe(true)
        const mean = times.reduce((sum, time) => sum + time, 0) / times.length
        expect(mean).toBeGreaterThan(minMs)
        expect(mean).toBeLessThan(maxMs)
      })

      it(zone.name + '首領：機器人打得贏，死亡次數低於寬鬆上限，至少打倒過一次', () => {
        for (const run of runs()) {
          const boss = bossOf(run, zone.id)
          expect(boss?.kills, zone.name).toBeGreaterThan(0)
          expect(boss?.deaths, zone.name).toBeLessThanOrEqual(deathLimit)
        }
      })
    }
  }, timeoutMs)
}
