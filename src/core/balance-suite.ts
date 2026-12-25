import { afterAll, describe, expect, it } from 'vitest'
import { balanceLowerBounds, balanceStrategies } from '../data/balance-strategies'
import { balanceTargets } from '../data/balance-targets'
import { classes } from '../data/classes'
import { hireEntries } from '../data/mercenaries'
import { rateRules } from '../data/rates'
import { world } from '../data/world'
import { trainingZones, type TrainingZone } from '../data/zones'
import { runBalanceBot, type BotRun, type BotStall } from './balance-bot'

/**
 * 平衡回歸的共用函式（與 balance-bot*.ts 同屬非遊戲規則，不計覆蓋率；ticket 30）：依職業與練功區資料生成測試，
 * 每個職業一個測試檔（balance-cells-<職業>.slow.test.ts 是每格 3 種子的日常平衡檢查、balance-full-<職業>.slow.test.ts 是每格 10 種子的完整組、balance-chain-<職業>.slow.test.ts 是整程），
 * 新增職業或練功區只補資料。窗口、上限與種子數都讀 src/data/balance-targets.ts，窗口斷言只有 expectWindow 一份實作。
 * 環境變數：BALANCE_REPORT=1 印職業 × 區的平均耗時（原始與採用）、死亡與回據點次數表（只給人看）。
 */
declare const process: { readonly env: Readonly<Record<string, string | undefined>> }

const HOUR = 60 * 60_000
const { window: targetWindow, seedCapFactor, seeds: seedCounts } = balanceTargets

/** 熄燈聖殿以前的整程與首領基準仍獨立驗收。 */
export const templeZoneCount = trainingZones.filter(zone => zone.levels.to <= 50).length
/** 每個終點都要重新起跑，避免後段才發生的行為掩蓋前段退化。 */
export const chainZoneCounts = [...new Set([templeZoneCount, trainingZones.length])]

/** 單一種子的寬鬆上限，也是格子模擬的遊戲時間上限（跑到上限還沒量完就算卡住）。 */
export const seedCapMs = targetWindow.maxMs * seedCapFactor
/** 主流程死了這麼多次就放棄這一格（打不過的格子不必模擬到時限）。 */
const MAX_DEATHS = 30
const CELL_TIMEOUT_MS = 3_600_000

export const seedsOf = (count: number): readonly number[] => Array.from({ length: count }, (_, index) => index + 1)

const lazy = <T>(make: () => T) => {
  let value: T | undefined
  return () => (value ??= make())
}

const meanOf = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

/** 沒量完的種子為什麼卡住，接在斷言訊息後面；量得完只是超時的不附，免得把後面區的停住算到它頭上。 */
const stallNote = (time: number, stalled: BotStall | null) =>
  stalled === null || Number.isFinite(time) ? '' : '（機器人從第 ' + (stalled.sinceMs / HOUR).toFixed(2) + ' 小時停在 ' + stalled.mapId + '：拿著' + stalled.weapon + '、傷害 ' + stalled.damage + '，打不動這一區的怪，也沒有卷軸可強化）'

/** 一個種子的耗時：time 是原始值（沒量到是無限大），huntWalkMs 是其中平均超標時可以扣掉的走回獵場時間。 */
interface Sample {
  readonly time: number
  readonly huntWalkMs?: number
  readonly stalled: BotStall | null
}

/** 比窗口用的平均：原始平均超過窗口上緣時，才扣掉走回獵場的部分重算。 */
export function windowMean(samples: readonly Sample[]) {
  const raw = meanOf(samples.map(sample => sample.time))
  const adopted = raw > targetWindow.maxMs ? meanOf(samples.map(sample => sample.time - (sample.huntWalkMs ?? 0))) : raw
  return { raw, adopted }
}

export function meanReport(samples: readonly Sample[]) {
  const { raw, adopted } = windowMean(samples)
  const hours = (ms: number) => (ms / HOUR).toFixed(2) + ' h'
  return '原始 ' + hours(raw) + '、採用 ' + hours(adopted) + (adopted < raw ? '（扣走回獵場 ' + hours(raw - adopted) + '）' : '')
}

/**
 * 窗口斷言（格子與整程共用的唯一實作）：每個種子的原始時間都不超過單一種子上限（和模擬時限一致），採用的平均落在窗口內；沒量完的種子是無限大，所以卡住的格子一定紅。
 * 整程模式每區只有一個種子，只看上限（mean 為 false）。
 */
export function expectWindow(samples: readonly Sample[], label: string, { mean = true }: { readonly mean?: boolean } = {}) {
  for (const { time, stalled } of samples) expect(time, label + '：單一種子上限' + stallNote(time, stalled)).toBeLessThanOrEqual(seedCapMs)
  if (!mean) return
  const { adopted } = windowMean(samples)
  expect(adopted, label + '：平均').toBeGreaterThan(targetWindow.minMs)
  expect(adopted, label + '：平均').toBeLessThan(targetWindow.maxMs)
}

const metricName = { levelSegment: '練過等級段', targetGear: '湊齊目標裝備' } as const
type Metric = keyof typeof metricName

/** 只有 balanceTargets 列出的區帶得到可扣的走回獵場時間。 */
export function sampleOf(run: Pick<BotRun, 'zones' | 'stalled'>, zone: string, metric: Metric) {
  const milestone = run.zones.find(other => other.zone === zone)?.[metric]
  const deductible = balanceTargets.returnTripDeductedZones.includes(zone)
  return { time: milestone?.ms ?? Number.POSITIVE_INFINITY, huntWalkMs: deductible ? (milestone?.huntWalkMs ?? 0) : 0, stalled: run.stalled }
}

const settlementOfEntry = (entryId: string) =>
  Object.values(world.maps).find(map => map.npcs.some(npc => npc.role === 'recruiter' && npc.offers.includes(entryId)))?.settlement?.id

/** 在練到等級段終點前就能於本區據點雇用的契約。近野外到 5 級就結束，尚無適用契約。 */
const contracts = Object.entries(hireEntries).map(([entryId, entry]) => {
  const settlement = settlementOfEntry(entryId)
  const zones = trainingZones.filter(zone => zone.settlement === settlement && zone.levels.to > entry.minLevel)
  return { entryId, entry, zones }
})

/** 一個職業的格子模式：每個練功區各自從進場夾具起跑、釘在該區，每格 count 個種子。full 時另有上界組（輔助全開）。 */
export function defineCellSuite(classId: string, mode: 'cells' | 'full') {
  const classDef = classes[classId]
  const strategy = balanceStrategies[classId]
  if (!classDef || !strategy) throw new Error('職業資料或策略表沒有這個職業：' + classId)
  const seeds = seedsOf(mode === 'full' ? seedCounts.full : seedCounts.cell)
  const runCell = (zone: TrainingZone, seed: number, options: { readonly assist?: true; readonly lowerBound?: true } = {}) =>
    runBalanceBot({ classId, rates: rateRules.defaults, seed, limitMs: seedCapMs, maxDeaths: MAX_DEATHS, untilLevel: options.assist ? zone.levels.to : undefined, cell: { zone: zone.id, ...options } })
  const cellOf = new Map(trainingZones.map(zone => [zone.id, lazy(() => seeds.map(seed => runCell(zone, seed)))] as const))
  const baseline = (zone: TrainingZone) => cellOf.get(zone.id)?.() ?? []

  afterAll(() => {
    if (process.env.BALANCE_REPORT !== '1') return
    const rows = trainingZones.map(zone => {
      const runs = baseline(zone)
      const hours = (metric: Metric) => meanReport(runs.map(run => sampleOf(run, zone.id, metric)))
      return [zone.id.padEnd(14), '等級段 ' + hours('levelSegment'), '裝備 ' + hours('targetGear'), '死亡 ' + meanOf(runs.map(run => run.deaths)).toFixed(1), '回據點 ' + meanOf(runs.map(run => run.townTrips)).toFixed(1)].join('  ')
    })
    console.log('平衡報表 ' + classDef.name + '（' + classId + '，每格 ' + seeds.length + ' 種子）\n' + rows.join('\n'))
  })

  describe('平衡回歸（格子模式）：' + classDef.name + ' × 練功區，每格 ' + seeds.length + ' 個種子', () => {
    for (const zone of trainingZones) {
      for (const metric of ['levelSegment', 'targetGear'] as const) {
        it(zone.name + '（' + zone.levels.from + ' 到 ' + zone.levels.to + ' 級）：' + metricName[metric] + '約 1 到 1.5 小時、單一種子不超過上限', () => {
          expectWindow(baseline(zone).map(run => sampleOf(run, zone.id, metric)), classDef.name + ' ' + zone.name + ' ' + metricName[metric])
        }, CELL_TIMEOUT_MS)
      }
    }

    it('同一個種子重跑結果相同（每個格子一個獨立的遊戲與亂數流）', () => {
      const [zone] = trainingZones
      const first = baseline(zone ?? trainingZones[0])[0]
      const again = runCell(zone ?? trainingZones[0], seeds[0] ?? 1)
      expect(again.zones).toEqual(first?.zones)
    }, CELL_TIMEOUT_MS)

    // 同一批執燈者基準收入同時計算近戰與遠程契約，不另跑一份模擬。
    if (strategy.hire) {
      for (const { entryId, entry, zones } of contracts) {
        it('傭兵契約「' + entryId + '」的價格佔契約時限內該階適用練功區金幣收入的一成多（10% 到 20%）', () => {
          expect(zones.length, entryId + ' 適用練功區').toBeGreaterThan(0)
          const incomes = zones.flatMap(zone => baseline(zone).map(run => run.zoneIncome[zone.id] ?? { gold: 0, ms: 1 }))
          const goldPerMinute = incomes.reduce((sum, income) => sum + income.gold, 0) / (incomes.reduce((sum, income) => sum + income.ms, 0) / 60_000)
          const share = entry.price / (goldPerMinute * (entry.durationMs / 60_000))
          expect(share, entryId + ' 價格佔收入比').toBeGreaterThanOrEqual(balanceTargets.hirePriceShare.min)
          expect(share, entryId + ' 價格佔收入比').toBeLessThanOrEqual(balanceTargets.hirePriceShare.max)
        }, CELL_TIMEOUT_MS)
      }
    }

    const lowerBound = balanceLowerBounds[classId]
    if (lowerBound) {
      for (const zone of trainingZones) {
        it(zone.name + '：下界策略（不雇傭兵、靠起手技能與燈靈）也練完這一區的等級段、沒有卡住', () => {
          const run = runCell(zone, 1, { lowerBound: true })
          const { time } = sampleOf(run, zone.id, 'levelSegment')
          expect(time, classDef.name + ' ' + zone.name + ' 下界' + stallNote(time, run.stalled)).toBeLessThanOrEqual(seedCapMs)
        }, CELL_TIMEOUT_MS)
      }
    }

    if (mode === 'full') {
      const { max, floorExempt } = balanceTargets.assistReduction
      for (const zone of trainingZones) {
        const available = contracts.filter(contract => contract.zones.includes(zone))
        const min = floorExempt.includes(classId) ? null : available.length > 0 ? balanceTargets.assistReduction.min : 0
        it(zone.name + '：上界組（變身卷軸加傭兵）練過等級段相對基準平均縮短' + (min === null ? '不超過 ' : ' ' + min * 100 + '% 到 ') + max * 100 + '%', () => {
          const stance = strategy.hire?.stance ?? 'melee'
          const eligible = available.filter(contract => contract.entry.stance === stance).map(contract => contract.entryId)
          const reductions = seedsOf(seedCounts.assist).map((seed, index) => {
            const { time: base } = sampleOf(baseline(zone)[index] ?? runCell(zone, seed), zone.id, 'levelSegment')
            // 上界組到達目標等級就停，避免把之後刷裝備才使用的卷軸或契約算進來。
            const run = runCell(zone, seed, { assist: true })
            expect(run.scrollsUsed, '練等期間使用變身卷軸').toBeGreaterThan(0)
            if (available.length > 0) expect(run.hires.some(hire => eligible.includes(hire.entryId)), '練等期間雇用本區傭兵：' + eligible.join('、')).toBe(true)
            const { time: assisted } = sampleOf(run, zone.id, 'levelSegment')
            expect(assisted, '種子 ' + seed + ' 上界組練完等級段' + stallNote(assisted, run.stalled)).toBeLessThanOrEqual(seedCapMs)
            return 1 - assisted / base
          })
          if (min !== null) expect(meanOf(reductions), '平均縮短幅度').toBeGreaterThanOrEqual(min)
          expect(meanOf(reductions), '平均縮短幅度').toBeLessThanOrEqual(max)
        }, CELL_TIMEOUT_MS)
      }
    }
  })
}

/** 整程模式：一個職業一個固定種子，1 級起、自由選區；驗整條路線走得通、每區不超過單一種子上限、總時間落在各區窗口加總內、策略沒條件的出手項都出過手、吃箭矢的職業會回城補給。 */
export function defineChainSuite(classId: string) {
  for (const zoneLimit of chainZoneCounts) defineChainTo(classId, zoneLimit)
}

function defineChainTo(classId: string, zoneLimit: number) {
  const classDef = classes[classId]
  const strategy = balanceStrategies[classId]
  if (!classDef || !strategy) throw new Error('職業資料或策略表沒有這個職業：' + classId)
  const zones = trainingZones.slice(0, zoneLimit)
  const totalMax = targetWindow.maxMs * zoneLimit
  const run = lazy(() => runBalanceBot({ classId, rates: rateRules.defaults, seed: 1, zoneLimit, limitMs: totalMax * seedCapFactor }))

  describe('平衡回歸（整程模式）：' + classDef.name + ' 從 1 級走完前 ' + zoneLimit + ' 區', () => {
    for (const zone of zones) {
      it(zone.name + '：兩項都在單一種子上限內', () => {
        for (const metric of ['levelSegment', 'targetGear'] as const) expectWindow([sampleOf(run(), zone.id, metric)], classDef.name + ' ' + zone.name + ' ' + metricName[metric], { mean: false })
      }, CELL_TIMEOUT_MS)
    }

    for (const count of chainZoneCounts.filter(end => end <= zoneLimit)) {
      const level = trainingZones[count - 1].levels.to
      const min = targetWindow.minMs * count
      const max = targetWindow.maxMs * count
      it('練到 ' + level + ' 級的總時間落在各區窗口加總內（' + min / HOUR + ' 到 ' + max / HOUR + ' 小時）', () => {
        const total = run().reachedMs[level] ?? Number.POSITIVE_INFINITY
        expect(total, '總時間').toBeGreaterThan(min)
        expect(total, '總時間' + stallNote(total, run().stalled)).toBeLessThan(max)
      }, CELL_TIMEOUT_MS)
    }

    it('策略裡沒有條件限制的出手項都出過手；吃箭矢的職業會回城補給', () => {
      for (const rule of strategy.skillRules) {
        const unconditional = rule.targetMaxHpAtLeast === undefined && rule.hpBelow === undefined && rule.comboAtLeast === undefined && rule.needsCompanion === undefined && rule.unlessCompanion === undefined
        if (unconditional) expect(run().skillsUsed[rule.skillId], rule.skillId).toBeGreaterThan(0)
      }
      if (strategy.ammo) expect(run().townTrips).toBeGreaterThan(0)
    }, CELL_TIMEOUT_MS)
  }, CELL_TIMEOUT_MS)
}
